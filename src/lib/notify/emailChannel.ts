import { renderEmail } from "./templates";
import type { NotificationChannel, SendInput, SendResult } from "./types";

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export function createEmailChannel(env: NodeJS.ProcessEnv = process.env): NotificationChannel {
  return {
    name: "email",
    async send(input: SendInput): Promise<SendResult> {
      const apiKey = env.BREVO_API_KEY;
      const senderEmail = env.EMAIL_FROM;
      if (!apiKey || !senderEmail) {
        return { ok: false, error: "BREVO_API_KEY or EMAIL_FROM is not set" };
      }

      try {
        const mail = renderEmail(input.template, input.data);
        const res = await fetch(BREVO_URL, {
          method: "POST",
          headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            sender: { name: env.EMAIL_FROM_NAME || "Takda", email: senderEmail },
            to: [{ email: input.to }],
            subject: mail.subject,
            htmlContent: mail.html,
            textContent: mail.text,
            ...(input.attachments?.length
              ? { attachment: input.attachments.map((a) => ({ name: a.filename, content: a.content })) }
              : {}),
          }),
          signal: AbortSignal.timeout(8000),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          return { ok: false, error: `Brevo ${res.status}: ${json?.message ?? "request failed"}` };
        }
        return { ok: true, providerId: json?.messageId };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
  };
}
