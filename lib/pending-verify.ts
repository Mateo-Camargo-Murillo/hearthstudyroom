import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { supabaseConfigured, supabaseSecretKey } from "@/lib/env";

/** Simulated email is available only for the in-memory development database. */
export function previewVerificationEnabled() {
  return process.env.NODE_ENV !== "production" && !supabaseConfigured() && !process.env.DATABASE_URL?.trim();
}

const shared = globalThis as typeof globalThis & { hearthPreviewPendingKey?: string };

function signingKey() {
  if (previewVerificationEnabled()) {
    shared.hearthPreviewPendingKey ??= randomBytes(32).toString("base64url");
    return shared.hearthPreviewPendingKey;
  }
  return supabaseSecretKey();
}

export const PENDING_VERIFY_COOKIE = "hearth_pending_verify";
export const PENDING_VERIFY_MAX_AGE = 60 * 60 * 24;
export { RESEND_COOLDOWN_SECONDS } from "@/lib/verify-constants";

export type PendingVerify = {
  userId: string;
  email: string;
  next: string;
  exp: number;
  previewToken?: string;
};

export function safeNextPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/study";
  return value;
}

export function encodePendingVerify(pending: PendingVerify) {
  const key = signingKey();
  if (!key) return null;
  const body = Buffer.from(JSON.stringify(pending)).toString("base64url");
  const signature = createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function decodePendingVerify(token: string | undefined | null): PendingVerify | null {
  const key = signingKey();
  if (!key || !token) return null;
  const split = token.lastIndexOf(".");
  if (split <= 0) return null;
  const body = token.slice(0, split);
  const signature = token.slice(split + 1);
  const expected = createHmac("sha256", key).update(body).digest("base64url");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<PendingVerify>;
    if (typeof parsed.email !== "string" || typeof parsed.exp !== "number") return null;
    if (parsed.exp <= Date.now()) return null;
    return {
      userId: typeof parsed.userId === "string" ? parsed.userId : "",
      email: parsed.email,
      next: safeNextPath(typeof parsed.next === "string" ? parsed.next : "/study"),
      exp: parsed.exp,
      ...(previewVerificationEnabled() && typeof parsed.previewToken === "string" ? { previewToken: parsed.previewToken } : {}),
    };
  } catch {
    return null;
  }
}

export function pendingVerifyCookie(token: string) {
  return {
    name: PENDING_VERIFY_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PENDING_VERIFY_MAX_AGE,
  };
}

export function clearedPendingVerifyCookie() {
  return { ...pendingVerifyCookie(""), maxAge: 0 };
}
