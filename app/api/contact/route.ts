import { insertContact } from "@/lib/data";
import { sendContactNotification } from "@/lib/contact-mail";
import { productionStoreReady, resendConfigured, sameOrigin, supabaseAdminConfigured, supabaseConfigured } from "@/lib/env";
import { asRecord, bad, json, readJson } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { normalizeEmail, readDisplayName, readMessage } from "@/lib/validators";

const SAVE_FAILED = "The note could not be saved. Try again, or email hearthstudyroom@gmail.com.";
const NOTIFY_FAILED = "Your message was saved, but the email notification could not be sent. Please email hearthstudyroom@gmail.com.";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("forbidden", "This action has to come from Hearth.", 403);
  if (!productionStoreReady()) return bad("unconfigured", "The contact form needs the production database.", 503);
  if (supabaseConfigured() && !supabaseAdminConfigured()) {
    return bad("unconfigured", "The contact form needs the Supabase secret key before it can store messages.", 503);
  }

  try {
    if (!(await rateLimit(clientKey(request, "contact"), 8, 10 * 60 * 1000)).ok) {
      return bad("rate_limited", "Too many notes. Try again later.", 429);
    }
    if (!(await rateLimit(clientKey(request, "contact-hour"), 20, 60 * 60 * 1000)).ok) {
      return bad("rate_limited", "Too many notes. Try again later.", 429);
    }
  } catch {
    return bad("unavailable", SAVE_FAILED, 503);
  }

  const body = asRecord(await readJson(request, 8_000));
  const honeypot = typeof body?.company === "string" ? body.company.trim() : "";
  if (honeypot) return json({ ok: true });

  const name = readDisplayName(body?.name);
  const email = normalizeEmail(body?.email);
  const message = readMessage(body?.message, 2000);
  if (!name || !email || !message) {
    return bad("invalid", "Add your name, email, and a message under 2,000 characters.", 400);
  }

  try {
    if (!(await rateLimit(`contact-email:${email}`, 5, 60 * 60 * 1000)).ok) {
      return bad("rate_limited", "Too many notes from this email. Try again later.", 429);
    }
  } catch {
    return bad("unavailable", SAVE_FAILED, 503);
  }

  try {
    await insertContact({ name, email, message });
  } catch {
    return bad("unavailable", SAVE_FAILED, 503);
  }

  const mustNotify = process.env.NODE_ENV === "production" || resendConfigured();
  if (!mustNotify) return json({ ok: true });

  if (!resendConfigured()) return bad("notify_failed", NOTIFY_FAILED, 503);

  try {
    await sendContactNotification({ name, email, message });
  } catch {
    return bad("notify_failed", NOTIFY_FAILED, 502);
  }

  return json({ ok: true });
}
