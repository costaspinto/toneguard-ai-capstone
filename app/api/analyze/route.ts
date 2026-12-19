import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  analyzeMessage,
  AiConfigurationError,
  AiOutputError,
  AiProviderError,
  AiTimeoutError,
} from "@/lib/ai";
import { isAllowedOrigin, jsonError } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { analysisRequestSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const maxDuration = 90;

const MAX_BODY_BYTES = 32_000;

async function readBodyWithLimit(
  request: NextRequest,
  maxBytes: number,
): Promise<{ text: string; tooLarge: boolean }> {
  const reader = request.body?.getReader();
  if (!reader) return { text: "", tooLarge: false };

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { text: "", tooLarge: true };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return {
    text: new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    tooLarge: false,
  };
}

export async function POST(request: NextRequest) {
  const requestId = randomUUID();
  const startedAt = Date.now();

  if (!isAllowedOrigin(request.headers.get("origin"))) {
    return jsonError(403, "ORIGIN_NOT_ALLOWED", "This request origin is not allowed.", requestId);
  }

  const contentType = request.headers.get("content-type") || "";
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    return jsonError(415, "UNSUPPORTED_MEDIA_TYPE", "Send the request as application/json.", requestId);
  }

  const declaredLength = Number.parseInt(request.headers.get("content-length") || "0", 10);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return jsonError(413, "PAYLOAD_TOO_LARGE", "The request is too large. Shorten the message and try again.", requestId);
  }

  let rawBody: string;
  try {
    const bodyResult = await readBodyWithLimit(request, MAX_BODY_BYTES);
    if (bodyResult.tooLarge) {
      return jsonError(413, "PAYLOAD_TOO_LARGE", "The request is too large. Shorten the message and try again.", requestId);
    }
    rawBody = bodyResult.text;
  } catch {
    return jsonError(400, "INVALID_BODY", "The request body could not be read as valid UTF-8.", requestId);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonError(400, "INVALID_JSON", "The request body must contain valid JSON.", requestId);
  }

  const validation = analysisRequestSchema.safeParse(body);
  if (!validation.success) {
    const firstIssue = validation.error.issues[0];
    return jsonError(
      400,
      "VALIDATION_ERROR",
      firstIssue?.message || "Check the message details and try again.",
      requestId,
    );
  }

  const forwardedFor = request.headers.get("x-vercel-forwarded-for") || request.headers.get("x-forwarded-for");
  const clientIp = request.headers.get("x-real-ip") || forwardedFor?.split(",")[0]?.trim() || "unknown";

  try {
    const limit = await enforceRateLimit(clientIp);
    if (!limit.success) {
      const retryAfter = Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000));
      return jsonError(
        429,
        "RATE_LIMITED",
        "You've reached the short-term review limit. Please try again shortly.",
        requestId,
        {
          "Retry-After": String(retryAfter),
          "X-RateLimit-Limit": String(limit.limit),
          "X-RateLimit-Remaining": "0",
        },
      );
    }

    const result = await analyzeMessage(validation.data);
    return NextResponse.json(
      { data: result, requestId },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
          "X-Request-ID": requestId,
          "X-RateLimit-Limit": String(limit.limit),
          "X-RateLimit-Remaining": String(limit.remaining),
          "Server-Timing": `app;dur=${Date.now() - startedAt}`,
        },
      },
    );
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    if (error instanceof AiConfigurationError) {
      console.error(JSON.stringify({ level: "error", event: "ai_not_configured", requestId, durationMs }));
      return jsonError(
        503,
        "AI_NOT_CONFIGURED",
        "AI analysis is not configured yet. Add the API key for the selected provider to the server environment.",
        requestId,
      );
    }

    if (error instanceof AiTimeoutError) {
      console.warn(JSON.stringify({ level: "warn", event: "ai_timeout", requestId, durationMs }));
      return jsonError(504, "AI_TIMEOUT", "The review took too long. Try again with a shorter message.", requestId);
    }

    if (error instanceof AiOutputError) {
      console.warn(JSON.stringify({ level: "warn", event: "ai_invalid_output", requestId, durationMs }));
      return jsonError(502, "AI_INVALID_OUTPUT", "The AI returned an unusable result. Please try again.", requestId);
    }

    if (error instanceof AiProviderError) {
      // Log only safe provider metadata. Never log SDK messages, prompt text, or secrets.
      console.error(
        JSON.stringify({
          level: "error",
          event: "ai_provider_error",
          requestId,
          durationMs,
          providerStatus: error.providerStatus ?? null,
          providerCode: error.providerCode ?? null,
          providerErrorName: error.providerErrorName ?? null,
        }),
      );
      return jsonError(502, "AI_PROVIDER_ERROR", "The AI service is temporarily unavailable. Please try again.", requestId);
    }

    console.error(JSON.stringify({ level: "error", event: "analysis_request_failed", requestId, durationMs }));
    return jsonError(503, "SERVICE_UNAVAILABLE", "The review service is temporarily unavailable. Please try again.", requestId);
  }
}

export async function GET() {
  return NextResponse.json(
    { error: { code: "METHOD_NOT_ALLOWED", message: "Use POST to analyze a message." } },
    { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } },
  );
}

