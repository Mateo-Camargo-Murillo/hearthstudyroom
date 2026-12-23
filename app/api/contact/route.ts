import { insertContact } from "@/lib/data";
import { productionStoreReady, sameOrigin, supabaseAdminConfigured, supabaseConfigured } from "@/lib/env";
import { asRecord, bad, json, readJson } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { normalizeEmail, readDisplayName, readMessage } from "@/lib/validators";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  if (!productionStoreReady()) return bad("unconfigured", "The contact form needs the production database.", 503);
  if (!(await rateLimit(clientKey(request, "contact"), 20, 60 * 60 * 1000)).ok) {
    return bad("rate_limited", "Too many notes. Try again later.", 429);
  }
  if (supabaseConfigured() && !supabaseAdminConfigured()) {
    return bad("unconfigured", "The contact form needs the Supabase secret key before it can store messages.", 503);
  }
  const body = asRecord(await readJson(request, 8_000));
  const name = readDisplayName(body?.name);
  const email = normalizeEmail(body?.email);
  const message = readMessage(body?.message, 2000);
  if (!name || !email || !message) {
    return bad("invalid", "Add your name, email, and a message under 2,000 characters.", 400);
  }
  await insertContact({ name, email, message });
  return json({ ok: true });
}
