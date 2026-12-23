import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { clientKey, rateLimit } from "@/lib/rate-limit";

describe("clientKey", () => {
  it("prefers the Netlify client IP over a shared fallback", () => {
    const request = new Request("https://hearthstudyroom.com/api/auth/login", {
      headers: {
        "x-nf-client-connection-ip": "203.0.113.10",
        "x-forwarded-for": "198.51.100.2, 10.0.0.1",
      },
    });
    expect(clientKey(request, "login")).toBe("login:203.0.113.10");
  });

  it("uses the first forwarded address when Netlify does not send one", () => {
    const request = new Request("https://hearthstudyroom.com/api/auth/login", {
      headers: { "x-forwarded-for": "198.51.100.2, 10.0.0.1" },
    });
    expect(clientKey(request, "login")).toBe("login:198.51.100.2");
  });
});

describe("rateLimit", () => {
  it("counts attempts in the durable store", async () => {
    const key = `test:${Date.now()}`;
    expect((await rateLimit(key, 2, 60_000)).ok).toBe(true);
    expect((await rateLimit(key, 2, 60_000)).ok).toBe(true);
    expect((await rateLimit(key, 2, 60_000)).ok).toBe(false);
  });
});
