import { CONTACT_NOTIFY_EMAIL, contactFromEmail, resendApiKey } from "@/lib/env";

export type ContactNotice = {
  name: string;
  email: string;
  message: string;
};

export async function sendContactNotification(input: ContactNotice) {
  const key = resendApiKey();
  if (!key) throw new Error("resend_unconfigured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "User-Agent": "hearth-contact/1.0",
    },
    body: JSON.stringify({
      from: contactFromEmail(),
      to: [CONTACT_NOTIFY_EMAIL],
      reply_to: input.email,
      subject: `Hearth contact from ${input.name}`,
      text: [
        "A message was sent from the Hearth contact form.",
        "",
        `Name: ${input.name}`,
        `Email: ${input.email}`,
        "",
        input.message,
      ].join("\n"),
    }),
  });

  if (!response.ok) {
    throw new Error(`resend_${response.status}`);
  }
}
