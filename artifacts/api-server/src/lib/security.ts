const SENSITIVE_KEYS = new Set([
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "apiKey",
  "api_key",
  "clerkSecretKey",
  "databaseUrl",
  "content",
  "rawText",
  "documentText",
]);

export function redactLogPayload<T extends Record<string, any>>(payload: T): Record<string, any> {
  const output: Record<string, any> = {};
  for (const [key, value] of Object.entries(payload || {})) {
    if (SENSITIVE_KEYS.has(key)) {
      output[key] = "[REDACTED]";
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      output[key] = redactLogPayload(value);
    } else {
      output[key] = value;
    }
  }
  return output;
}

/**
 * Lightweight in-memory sliding-window AI quota guard to protect free-tier rate limits
 * and prevent runaway AI costs without requiring Redis or paid DynamoDB tables.
 */
export class UserAiQuotaGuard {
  private windows = new Map<string, number[]>();
  private maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests = 30, windowMs = 60 * 60 * 1000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  public configure(maxRequests: number): void {
    if (Number.isFinite(maxRequests) && maxRequests > 0) {
      this.maxRequests = Math.floor(maxRequests);
    }
  }

  public checkAndConsume(userKey: string, nowMs = Date.now()): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds?: number;
  } {
    const cutoff = nowMs - this.windowMs;
    const timestamps = (this.windows.get(userKey) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.windows.set(userKey, timestamps);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    timestamps.push(nowMs);
    this.windows.set(userKey, timestamps);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
    };
  }
}

export const userAiQuotaGuard = new UserAiQuotaGuard(30, 60 * 60 * 1000);
