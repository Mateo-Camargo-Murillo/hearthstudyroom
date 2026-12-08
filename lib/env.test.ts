import { afterEach, describe, expect, it } from "vitest";
import { publicOrigin, sameOrigin } from "@/lib/env";

const originalAppUrl = process.env.APP_URL;

afterEach(() => {
  if (originalAppUrl === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = originalAppUrl;
});

function request(headers: Record<string, string>) {
  return new Request("https://example.test/api/stripe/portal", {
    method: "POST",
    headers,
  });
}

describe("sameOrigin", () => {
  it("allows same-origin Sec-Fetch-Site even when Origin disagrees with the proxy Host", () => {
    expect(
      sameOrigin(
        request({
          origin: "https://hearth-38d4.apps.grok.bot",
          "x-forwarded-host": "upstream.internal:443",
          host: "upstream.internal:443",
          "sec-fetch-site": "same-origin",
        }),
      ),
    ).toBe(true);
  });

  it("refuses cross-site Sec-Fetch-Site", () => {
    expect(
      sameOrigin(
        request({
          origin: "https://evil.example",
          "x-forwarded-host": "upstream.internal:443",
          "sec-fetch-site": "cross-site",
        }),
      ),
    ).toBe(false);
  });

  it("allows sec-fetch-site none", () => {
    expect(sameOrigin(request({ "sec-fetch-site": "none" }))).toBe(true);
  });

  it("when Sec-Fetch-Site is missing, requires Origin to match APP_URL", () => {
    process.env.APP_URL = "https://hearth-38d4.apps.grok.bot";
    expect(
      sameOrigin(
        request({
          origin: "https://hearth-38d4.apps.grok.bot",
          "x-forwarded-host": "upstream.internal:443",
        }),
      ),
    ).toBe(true);
    expect(
      sameOrigin(
        request({
          origin: "https://evil.example",
          "x-forwarded-host": "upstream.internal:443",
        }),
      ),
    ).toBe(false);
  });

  it("refuses a missing Origin when Sec-Fetch-Site is also missing", () => {
    expect(sameOrigin(request({ "x-forwarded-host": "upstream.internal:443" }))).toBe(false);
  });
});

describe("publicOrigin", () => {
  it("prefers APP_URL over proxy host headers", () => {
    process.env.APP_URL = "https://hearth-38d4.apps.grok.bot/";
    expect(
      publicOrigin(
        request({
          origin: "https://hearth-38d4.apps.grok.bot",
          "x-forwarded-host": "upstream.internal:443",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe("https://hearth-38d4.apps.grok.bot");
  });

  it("falls back to the browser Origin when APP_URL is unset", () => {
    delete process.env.APP_URL;
    expect(
      publicOrigin(
        request({
          origin: "https://hearth-38d4.apps.grok.bot",
          "x-forwarded-host": "upstream.internal:443",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe("https://hearth-38d4.apps.grok.bot");
  });
});
