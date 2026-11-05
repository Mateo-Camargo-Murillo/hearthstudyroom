const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: unknown) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 5 || email.length > 160 || !emailPattern.test(email)) return null;
  return email;
}

export function readPassword(value: unknown) {
  if (typeof value !== "string") return null;
  if (value.length < 8 || value.length > 72) return null;
  return value;
}

export function readDisplayName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 40) return null;
  return name;
}

export function readTitle(value: unknown) {
  if (typeof value !== "string") return null;
  const title = value.trim().replace(/\s+/g, " ");
  if (title.length < 1 || title.length > 140) return null;
  return title;
}

export function readMessage(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const message = value.trim();
  if (message.length < 1 || message.length > max) return null;
  return message;
}
