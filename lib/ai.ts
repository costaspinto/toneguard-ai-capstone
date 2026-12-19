import "server-only";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import {
  analysisResultSchema,
  geminiResponseJsonSchema,
  type AnalysisRequest,
  type AnalysisResult,
} from "@/lib/schemas";
import { buildAnalysisPrompt, TONEGUARD_SYSTEM_INSTRUCTION } from "@/lib/prompt";

export class AiConfigurationError extends Error {
  constructor() {
    super("AI provider is not configured.");
    this.name = "AiConfigurationError";
  }
}

export class AiTimeoutError extends Error {
  constructor() {
    super("AI request exceeded the configured timeout.");
    this.name = "AiTimeoutError";
  }
}

/** Safe provider metadata for server logs. Never put prompts, responses, or keys here. */
export class AiProviderError extends Error {
  readonly providerStatus?: number;
  readonly providerCode?: string;
  readonly providerErrorName?: string;

  constructor(details: {
    providerStatus?: number;
    providerCode?: string;
    providerErrorName?: string;
  } = {}) {
    super("AI provider request failed.");
    this.name = "AiProviderError";
    this.providerStatus = details.providerStatus;
    this.providerCode = details.providerCode;
    this.providerErrorName = details.providerErrorName;
  }
}

export class AiOutputError extends Error {
  constructor() {
    super("AI provider returned output that did not match the required structure.");
    this.name = "AiOutputError";
  }
}

let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new AiConfigurationError();
  client ??= new GoogleGenAI({
    apiKey,
    // Preserve the existing Gemini Developer API endpoint when upgrading SDK major versions.
    apiVersion: "v1beta",
    httpOptions: {
      retryOptions: {
        // Total attempts includes the original request: 2 means one retry.
        // SDK 3.11.1 applies the timeout separately to each attempt.
        attempts: 2,
        initialDelay: 1,
        maxDelay: 2,
        expBase: 2,
        jitter: 1,
      },
    },
  });
  return client;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Extract only status/code/name from SDK errors. The SDK message can contain
 * raw provider payloads, so it is deliberately never logged or returned.
 */
function getSafeProviderDetails(error: unknown): {
  providerStatus?: number;
  providerCode?: string;
  providerErrorName?: string;
} {
  if (!isRecord(error)) return {};

  const providerStatus =
    typeof error.status === "number"
      ? error.status
      : typeof error.statusCode === "number"
        ? error.statusCode
        : undefined;

  let providerCode =
    typeof error.code === "string" ? error.code : undefined;

  // @google/genai ApiError.message contains a JSON error body. Parse only
  // stable diagnostic fields; never log the free-form provider message.
  if (typeof error.message === "string") {
    const jsonStart = error.message.indexOf("{");
    if (jsonStart >= 0) {
      try {
        const parsed: unknown = JSON.parse(error.message.slice(jsonStart));
        if (isRecord(parsed) && isRecord(parsed.error)) {
          const providerError = parsed.error;
          if (!providerCode && typeof providerError.status === "string") {
            providerCode = providerError.status;
          }
          if (!providerCode && typeof providerError.code === "string") {
            providerCode = providerError.code;
          }
        }
      } catch {
        // Keep the safe fields already extracted from the SDK error.
      }
    }
  }

  return {
    providerStatus,
    providerCode,
    providerErrorName: typeof error.name === "string" ? error.name : undefined,
  };
}

function isTimeoutFailure(error: unknown): boolean {
  if (!isRecord(error)) return false;
  const name = typeof error.name === "string" ? error.name.toLowerCase() : "";
  const message = typeof error.message === "string" ? error.message.toLowerCase() : "";
  return name.includes("timeout") || name === "aborterror" || /timed? ?out|timeout|aborted/.test(message);
}

function getTimeoutMs(): number {
  // 30 seconds per attempt x 2 attempts + a short backoff fits within the
  // 75-second browser deadline and 90-second Vercel function limit.
  const configured = Number.parseInt(process.env.AI_REQUEST_TIMEOUT_MS || "30000", 10);
  return Number.isFinite(configured)
    ? Math.min(Math.max(configured, 5000), 30000)
    : 30000;
}

export async function analyzeMessage(input: AnalysisRequest): Promise<AnalysisResult> {
  const ai = getClient();
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const timeoutMs = getTimeoutMs();

  try {
    const response = await ai.models.generateContent({
      model,
      contents: buildAnalysisPrompt(input),
      config: {
        systemInstruction: TONEGUARD_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseJsonSchema: geminiResponseJsonSchema,
        // Gemini 3.8 Flash ignores temperature and uses thinkingLevel instead.
        // LOW is appropriate for a latency-sensitive message-review workflow.
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        maxOutputTokens: 2048,
        httpOptions: { timeout: timeoutMs },
      },
    });

    const rawText = response.text;
    if (!rawText || rawText.length > 18000) throw new AiOutputError();

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new AiOutputError();
    }

    const validated = analysisResultSchema.safeParse(parsed);
    if (!validated.success) throw new AiOutputError();
    return validated.data;
  } catch (error) {
    if (
      error instanceof AiConfigurationError ||
      error instanceof AiTimeoutError ||
      error instanceof AiOutputError ||
      error instanceof AiProviderError
    ) {
      throw error;
    }

    if (isTimeoutFailure(error)) {
      throw new AiTimeoutError();
    }

    throw new AiProviderError(getSafeProviderDetails(error));
  }
}


