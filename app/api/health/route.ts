import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const aiConfigured = Boolean(process.env.GEMINI_API_KEY);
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
  const productionReady = process.env.NODE_ENV !== "production" || (aiConfigured && rateLimitConfigured && securityConfigured);

  return NextResponse.json(
    {
      status: productionReady ? "ok" : "degraded",
      checks: {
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
