import crypto from "crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "ft_family_session";
const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

export function isPinProtectionEnabled(): boolean {
  return Boolean(process.env.FAMILY_PIN?.trim());
}

function getAuthSecret(): string {
  return process.env.AUTH_SECRET || process.env.FAMILY_PIN || "dev-family-talk-secret";
}

function getExpectedPin(): string {
  return (process.env.FAMILY_PIN || "").trim();
}

export function verifyPin(inputPin: string): boolean {
  if (!isPinProtectionEnabled()) return true;
  const expected = Buffer.from(getExpectedPin(), "utf8");
  const actual = Buffer.from(inputPin.trim(), "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function createSessionToken(): string {
  const issuedAt = Date.now().toString();
  const payload = `family:${issuedAt}`;
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!isPinProtectionEnabled()) return true;
  if (!token) return false;
  const dotIdx = token.lastIndexOf(".");
  if (dotIdx === -1) return false;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;

  const [, issuedAtStr] = payload.split(":");
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt)) return false;
  return Date.now() - issuedAt < COOKIE_MAX_AGE_SEC * 1000;
}

export async function isAuthenticated(): Promise<boolean> {
  if (!isPinProtectionEnabled()) return true;
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function getAvailableProviders() {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
  };
}

/**
 * Resolves user-supplied BYOK header first, then falls back to server env var.
 */
export function resolveGeminiKey(req: Request): string {
  const headerKey = req.headers.get("x-gemini-api-key")?.trim();
  if (headerKey) return headerKey;
  return process.env.GEMINI_API_KEY?.trim() || "";
}

export function resolveOpenAIKey(req: Request): string {
  const headerKey = req.headers.get("x-openai-api-key")?.trim();
  if (headerKey) return headerKey;
  return process.env.OPENAI_API_KEY?.trim() || "";
}

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge: COOKIE_MAX_AGE_SEC,
};

// Lightweight in-memory daily guard rail to prevent runaway API spend
const dailyCounter = new Map<string, number>();

export function consumeDailySessionQuota(): { allowed: boolean; remaining: number; limit: number } {
  const limit = Math.max(10, Number(process.env.DAILY_SESSION_LIMIT || 150));
  const todayKey = new Date().toISOString().slice(0, 10);
  const current = dailyCounter.get(todayKey) || 0;
  if (current >= limit) {
    return { allowed: false, remaining: 0, limit };
  }
  const next = current + 1;
  dailyCounter.set(todayKey, next);
  for (const key of dailyCounter.keys()) {
    if (key !== todayKey) dailyCounter.delete(key);
  }
  return { allowed: true, remaining: Math.max(0, limit - next), limit };
}
