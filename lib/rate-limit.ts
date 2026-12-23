import { productionStoreReady, supabaseAdminConfigured, supabaseConfigured } from "@/lib/env";
import { sql } from "@/lib/db";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export async function rateLimit(key: string, limit: number, windowMs: number) {
  const resetAt = new Date(Date.now() + windowMs).toISOString();
  const count = await bump(key, resetAt);
  if (count > limit) return { ok: false, remaining: 0 };
  return { ok: true, remaining: Math.max(0, limit - count) };
}

export function clientKey(request: Request, action: string) {
  return `${action}:${clientAddress(request)}`;
}

function clientAddress(request: Request) {
  const netlify = request.headers.get("x-nf-client-connection-ip")?.trim();
  if (netlify) return netlify;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return "unknown";
}

async function bump(key: string, resetAt: string) {
  if (!productionStoreReady()) throw new Error("production_store_unconfigured");
  if (supabaseConfigured()) {
    if (!supabaseAdminConfigured()) throw new Error("supabase_admin_unconfigured");
    const db = createSupabaseAdmin();
    const saved = await db.rpc("bump_rate_limit", { p_key: key, p_reset_at: resetAt });
    if (saved.error) throw new Error(saved.error.message);
    return Number(saved.data ?? 1);
  }
  const rows = await sql<{ bump_rate_limit: number }>(
    `select bump_rate_limit($1, $2::timestamptz) as bump_rate_limit`,
    [key, resetAt],
  );
  return Number(rows[0]?.bump_rate_limit ?? 1);
}
