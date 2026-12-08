export function supabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_ANON_KEY?.trim());
}

export function supabaseAdminConfigured() {
  return supabaseConfigured() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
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

export function authMode(): "supabase" | "database" {
  return supabaseConfigured() ? "supabase" : "database";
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
