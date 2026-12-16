import { NextResponse } from "next/server";

export function jsonError(
  status: number,
  code: string,
  message: string,
  requestId: string,
  extraHeaders?: Record<string, string>,
) {
  return NextResponse.json(
    { error: { code, message, requestId } },
    {
      status,
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Request-ID": requestId,
        ...extraHeaders,
      },
    },
  );
}

export function isAllowedOrigin(originHeader: string | null): boolean {
  if (!originHeader) return process.env.NODE_ENV !== "production";

  let origin: string;
  try {
    origin = new URL(originHeader).origin;
  } catch {
    return false;
  }

  const allowed = new Set<string>();
  const configuredAppUrl = process.env.APP_URL;
  if (configuredAppUrl) {
    try {
      const parsed = new URL(configuredAppUrl);
      const validProtocol = process.env.NODE_ENV === "production"
        ? parsed.protocol === "https:" && parsed.hostname !== "localhost"
        : parsed.protocol === "https:" || (parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname));
      if (validProtocol) allowed.add(parsed.origin);
    } catch {
      // Invalid APP_URL is ignored here and should be fixed during deployment validation.
    }
  }

  if (process.env.NODE_ENV !== "production") {
    allowed.add("http://localhost:3000");
    allowed.add("http://127.0.0.1:3000");
  }

  if (process.env.VERCEL_URL) {
    allowed.add(`https://${process.env.VERCEL_URL}`);
  }

  return allowed.has(origin);
}
