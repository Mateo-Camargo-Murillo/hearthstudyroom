import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const insertContact = vi.fn();
const rateLimit = vi.fn();
const sameOrigin = vi.fn(() => true);
const productionStoreReady = vi.fn(() => true);
const supabaseConfigured = vi.fn(() => false);
const supabaseAdminConfigured = vi.fn(() => false);
const sendContactNotification = vi.fn();
const resendConfigured = vi.fn(() => false);

vi.mock("@/lib/data", () => ({
  insertContact: (input: unknown) => insertContact(input),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: (...args: unknown[]) => rateLimit(...args),
  clientKey: (_request: Request, action: string) => action,
}));
vi.mock("@/lib/env", () => ({
  sameOrigin: () => sameOrigin(),
  productionStoreReady: () => productionStoreReady(),
  supabaseConfigured: () => supabaseConfigured(),
  supabaseAdminConfigured: () => supabaseAdminConfigured(),
  resendConfigured: () => resendConfigured(),
}));
vi.mock("@/lib/contact-mail", () => ({
  sendContactNotification: (input: unknown) => sendContactNotification(input),
}));

import { POST } from "@/app/api/contact/route";

function post(body: unknown) {
  return POST(new Request("http://127.0.0.1:3457/api/contact", {
    method: "POST",
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" },
    body: JSON.stringify(body),
  }));
}

const note = { name: "Ada", email: "Ada@example.com", message: "The timer stopped early." };

beforeEach(() => {
  insertContact.mockReset().mockResolvedValue(undefined);
  rateLimit.mockReset().mockResolvedValue({ ok: true, remaining: 1 });
  sameOrigin.mockReset().mockReturnValue(true);
  productionStoreReady.mockReset().mockReturnValue(true);
  supabaseConfigured.mockReset().mockReturnValue(false);
  supabaseAdminConfigured.mockReset().mockReturnValue(false);
  sendContactNotification.mockReset().mockResolvedValue(undefined);
  resendConfigured.mockReset().mockReturnValue(false);
  vi.stubEnv("NODE_ENV", "test");
});

afterEach(() => vi.unstubAllEnvs());

describe("contact form", () => {
  it("stores a valid message", async () => {
    const response = await post(note);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(insertContact).toHaveBeenCalledWith({
      name: "Ada",
      email: "ada@example.com",
      message: "The timer stopped early.",
    });
    expect(sendContactNotification).not.toHaveBeenCalled();
  });

  it("emails the saved message when Resend is configured", async () => {
    resendConfigured.mockReturnValue(true);
    const response = await post(note);
    expect(response.status).toBe(200);
    expect(insertContact).toHaveBeenCalledOnce();
    expect(sendContactNotification).toHaveBeenCalledWith({
      name: "Ada",
      email: "ada@example.com",
      message: "The timer stopped early.",
    });
  });

  it("keeps the saved message and reports a notification failure", async () => {
    resendConfigured.mockReturnValue(true);
    sendContactNotification.mockRejectedValue(new Error("resend_401"));
    const response = await post(note);
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: "notify_failed" });
    expect(insertContact).toHaveBeenCalledOnce();
  });

  it("does not store a message caught by the spam field", async () => {
    const response = await post({ ...note, company: "Spam Co" });
    expect(response.status).toBe(200);
    expect(insertContact).not.toHaveBeenCalled();
    expect(sendContactNotification).not.toHaveBeenCalled();
  });

  it("rejects invalid details, cross-site posts, and rate limits", async () => {
    expect((await post({ name: "", email: "nope", message: "" })).status).toBe(400);
    expect(insertContact).not.toHaveBeenCalled();

    sameOrigin.mockReturnValue(false);
    expect((await post(note)).status).toBe(403);

    sameOrigin.mockReturnValue(true);
    rateLimit.mockResolvedValueOnce({ ok: false, remaining: 0 });
    const limited = await post(note);
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ message: "Too many notes. Try again later." });
    expect(insertContact).not.toHaveBeenCalled();
  });

  it("requires Resend in production after the message is saved", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await post(note);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: "notify_failed" });
    expect(insertContact).toHaveBeenCalledOnce();
  });

  it("returns a readable error when the message cannot be stored", async () => {
    insertContact.mockRejectedValue(new Error("contact: down"));
    const response = await post(note);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      message: "The note could not be saved. Try again, or email hearthstudyroom@gmail.com.",
    });
    expect(sendContactNotification).not.toHaveBeenCalled();
  });
});
