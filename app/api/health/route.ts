import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const aiProvider = (process.env.AI_PROVIDER || "openrouter").trim().toLowerCase();
  const supportedAiProvider = aiProvider === "openrouter" || aiProvider === "gemini";
  const aiConfigured = aiProvider === "openrouter"
    ? Boolean(process.env.OPENROUTER_API_KEY)
    : aiProvider === "gemini"
      ? Boolean(process.env.GEMINI_API_KEY)
      : false;
  const rateLimitConfigured = Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
  );

  let appUrlValid = false;
  try {
    const parsedAppUrl = process.env.APP_URL ? new URL(process.env.APP_URL) : null;
    appUrlValid = Boolean(
      parsedAppUrl &&
      (process.env.NODE_ENV === "production"
        ? parsedAppUrl.protocol === "https:" && parsedAppUrl.hostname !== "localhost"
        : parsedAppUrl.protocol === "https:" || (parsedAppUrl.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsedAppUrl.hostname))),
    );
  } catch {
    appUrlValid = false;
  }

  const securityConfigured = Boolean(process.env.RATE_LIMIT_SALT && appUrlValid);
  const productionReady = process.env.NODE_ENV !== "production" || (
    supportedAiProvider && aiConfigured && rateLimitConfigured && securityConfigured
  );

  return NextResponse.json(
    {
      status: productionReady ? "ok" : "degraded",
      aiProvider,
      checks: {
        aiProviderSupported: supportedAiProvider,
        aiConfigured,
        distributedRateLimitConfigured: rateLimitConfigured,
        productionSecurityConfigured: securityConfigured,
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: productionReady ? 200 : 503,
      headers: { "Cache-Control": "no-store, max-age=0" },
    },
  );
}