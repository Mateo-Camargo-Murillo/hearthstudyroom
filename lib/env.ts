/** Project URL from Settings → API Keys / Connect. */
export function supabaseUrl() {
  return process.env.SUPABASE_URL?.trim() ?? "";
}

/**
 * Low-privilege key for user-scoped clients.
 * Prefer the new publishable key (`sb_publishable_...`).
 * Falls back to the legacy anon JWT while both are still valid.
 */
export function supabasePublishableKey() {
  return process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.SUPABASE_ANON_KEY?.trim() || "";
}

/**
 * Elevated key for server-only admin clients. Bypasses Row Level Security.
 * Prefer the new secret key (`sb_secret_...`).
 * Falls back to the legacy service_role JWT while both are still valid.
 * Never expose this value to the browser.
 */
export function supabaseSecretKey() {
  return process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
}

export function supabaseConfigured() {
  return Boolean(supabaseUrl() && supabasePublishableKey());
}

export function supabaseAdminConfigured() {
  return supabaseConfigured() && Boolean(supabaseSecretKey());
}

export function stripeSecret() {
  return process.env.STRIPE_SECRET_KEY?.trim() ?? "";
}

export function stripeConfigured() {
  return Boolean(
    stripeSecret() &&
      process.env.STRIPE_PRICE_MONTHLY?.trim() &&
      process.env.STRIPE_PRICE_YEARLY?.trim(),
  );
}

export function stripeWebhookConfigured() {
  return Boolean(stripeSecret() && process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

/** Resend API key. Server only. The same Resend account already sends Supabase Auth email. */
export function resendApiKey() {
  return process.env.RESEND_API_KEY?.trim() ?? "";
}

export function resendConfigured() {
  return Boolean(resendApiKey());
}

const DEFAULT_CONTACT_FROM = "Hearth <noreply@hearthstudyroom.com>";

/** Verified sender for contact notifications. Only hearthstudyroom.com is accepted. */
export function contactFromEmail() {
  const configured = process.env.CONTACT_FROM_EMAIL?.trim() ?? "";
  if (!configured) return DEFAULT_CONTACT_FROM;
  const address = configured.match(/<([^>]+)>/)?.[1]?.trim() || configured;
  const domain = address.split("@")[1]?.toLowerCase() ?? "";
  if (domain === "hearthstudyroom.com") return configured;
  return DEFAULT_CONTACT_FROM;
}

export const CONTACT_NOTIFY_EMAIL = "hearthstudyroom@gmail.com";

export function authMode(): "supabase" | "database" {
  return supabaseConfigured() ? "supabase" : "database";
}

export function hostedDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Production never uses the in-memory store.
 * Supabase is the intended launch store. An existing DATABASE_URL still counts
 * as durable so current hosted accounts are not dropped before the migration.
 */
export function productionStoreReady() {
  if (process.env.NODE_ENV !== "production") return true;
  if (supabaseConfigured() && supabaseAdminConfigured()) return true;
  if (supabaseConfigured()) return false;
  return hostedDatabaseConfigured();
}

export function allowMemoryDatabase() {
  return process.env.NODE_ENV !== "production";
}

/** Public site origin for Stripe return URLs, auth redirects, and the sitemap. */
export function publicOrigin(request: Request) {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  // Prefer the browser Origin over Host / X-Forwarded-Host: behind published-app
  // hosting those host headers carry the upstream address, not the public URL.
  const origin = request.headers.get("origin");
  if (origin && origin !== "null") {
    try {
      return new URL(origin).origin;
    } catch {
      /* fall through */
    }
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "127.0.0.1:3457";
  const proto = request.headers.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

/**
 * CSRF gate for cookie-authenticated state changes.
 * Prefer Sec-Fetch-Site: allow same-origin / none, refuse any other value.
 * Do not compare Origin to Host or X-Forwarded-Host — those are the proxy's
 * upstream address on published apps, so that check blocks the app's own pages.
 * When Sec-Fetch-Site is absent, require a non-null Origin that matches APP_URL
 * if configured; otherwise accept a parseable Origin (local/dev).
 */
export function sameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null) {
    return site === "same-origin" || site === "none";
  }

  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const allowed = configuredOrigin();
  if (!allowed) return true;
  return parsed.origin === allowed.origin;
}

function configuredOrigin() {
  const configured = process.env.APP_URL?.trim();
  if (!configured) return null;
  try {
    return new URL(configured);
  } catch {
    return null;
  }
}
