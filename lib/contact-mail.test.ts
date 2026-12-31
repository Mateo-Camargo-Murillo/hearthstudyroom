import { afterEach, describe, expect, it, vi } from "vitest";
import { sendContactNotification } from "@/lib/contact-mail";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("contact notification", () => {
  it("sends the submitted message to the Hearth inbox through Resend", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("CONTACT_FROM_EMAIL", "");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "email_1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendContactNotification({
      name: "Ada",
      email: "ada@example.com",
      message: "The timer stopped early.",
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer re_test_key",
      "User-Agent": "hearth-contact/1.0",
    });
    expect(JSON.parse(String(init.body))).toMatchObject({
      from: "Hearth <beth.t@example.com>",
      to: ["hearthstudyroom@gmail.com"],
      reply_to: "ada@example.com",
      subject: "Hearth contact from Ada",
    });
    expect(String(JSON.parse(String(init.body)).text)).toContain("The timer stopped early.");
  });

  it("fails when Resend rejects the message", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("no", { status: 401 })));
    await expect(sendContactNotification({
      name: "Ada",
      email: "ada@example.com",
      message: "Hello",
    })).rejects.toThrow("resend_401");
  });
});
