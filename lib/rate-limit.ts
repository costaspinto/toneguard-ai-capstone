import "server-only";
import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export type RateLimitResult = {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
};

let distributedLimiter: Ratelimit | null = null;
const localWindows = new Map<string, { count: number; resetAt: number }>();

function readLimitSettings() {
  const parsedLimit = Number.parseInt(process.env.RATE_LIMIT_REQUESTS || "8", 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 60) : 8;
  const rawWindow = (process.env.RATE_LIMIT_WINDOW || "1 m").trim();
  const match = /^(\d{1,3})\s*(s|m|h|d)$/i.exec(rawWindow);
  const amount = match ? Number.parseInt(match[1] || "1", 10) : 1;
  const unit = (match?.[2] || "m").toLowerCase();
  const multiplier = unit === "s" ? 1000 : unit === "m" ? 60_000 : unit === "h" ? 3_600_000 : 86_400_000;
  const windowMs = Math.min(Math.max(amount * multiplier, 10_000), 86_400_000);
  const windowLabel = (windowMs % 86_400_000 === 0 ? `${windowMs / 86_400_000} d` : windowMs % 3_600_000 === 0 ? `${windowMs / 3_600_000} h` : windowMs % 60_000 === 0 ? `${windowMs / 60_000} m` : `${windowMs / 1000} s`) as `${number} ${"s" | "m" | "h" | "d"}`;
  return { limit, windowMs, windowLabel };
}

function getDistributedLimiter(): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const settings = readLimitSettings();
  distributedLimiter ??= new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(settings.limit, settings.windowLabel),
    analytics: false,
    prefix: "toneguard:analysis",
  });
  return distributedLimiter;
}

function hashIdentifier(identifier: string): string {
  const salt = process.env.RATE_LIMIT_SALT || "toneguard-local-development-only";
  return createHash("sha256").update(`${salt}:${identifier}`).digest("hex");
}

export async function enforceRateLimit(identifier: string): Promise<RateLimitResult> {
  if (process.env.NODE_ENV === "production" && !process.env.RATE_LIMIT_SALT) {
    throw new Error("Rate-limit identifier salt is not configured.");
  }
  const settings = readLimitSettings();
  const key = hashIdentifier(identifier);
  const limiter = getDistributedLimiter();

  if (limiter) {
    const result = await limiter.limit(key);
    return {
      success: result.success,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
    };
  }

  // Never silently fall back to per-instance memory in production/serverless.
  if (process.env.NODE_ENV === "production") {
    throw new Error("Distributed rate limiting is not configured.");
  }

  const now = Date.now();
  const current = localWindows.get(key);
  if (!current || current.resetAt <= now) {
    if (localWindows.size > 1000) {
      for (const [storedKey, value] of localWindows) {
        if (value.resetAt <= now) localWindows.delete(storedKey);
      }
    }
    const next = { count: 1, resetAt: now + settings.windowMs };
    localWindows.set(key, next);
    return { success: true, limit: settings.limit, remaining: settings.limit - 1, reset: next.resetAt };
  }

  current.count += 1;
  return {
    success: current.count <= settings.limit,
    limit: settings.limit,
    remaining: Math.max(0, settings.limit - current.count),
    reset: current.resetAt,
  };
}

export function resetLocalRateLimitsForTests() {
  localWindows.clear();
}
