import { emailHtml, emailText } from './email-resend.ts';
import { httpFailure, networkFailure, toBase64, type MessageProvider } from './types.ts';

/** "Name <hi@example.com>" or "hi@example.com" → Brevo's sender object. */
export function brevoSender(from: string): { name?: string; email: string } | null {
  const m = from.trim().match(/^(?:"?([^"<]*?)"?\s*<([^<>\s]+@[^<>\s]+)>|([^<>\s]+@[^<>\s]+))$/);
  if (!m) return null;
  const name = m[1]?.trim();
  return name ? { name, email: m[2] } : { email: m[2] ?? m[3] };
}

/** config: { from: "Name <hi@example.com>" }  secret: Brevo API key (free plan: 300 emails a day). */
export const brevoProvider: MessageProvider = {
  async send(msg, cred) {
    const sender = brevoSender(String(cred.config.from ?? ''));
    if (!sender) return { ok: false, error: 'email: missing or bad "from" address', retryable: false };
    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': cred.secret, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          sender,
          to: [{ email: msg.to }],
          subject: msg.subject ?? 'یادرسان',
          textContent: emailText(msg),
          // the card goes as a plain attachment: inline (cid) images are not part of Brevo's send API
          htmlContent: emailHtml(msg, false),
          replyTo: msg.replyTo ? { email: msg.replyTo } : undefined,
          attachment: msg.image ? [{ name: 'card.png', content: toBase64(msg.image) }] : undefined,
        }),
      });
      if (!res.ok) return httpFailure(res, 'brevo');
      const data = await res.json().catch(() => ({}));
      return { ok: true, id: data.messageId };
    } catch (e) {
      return networkFailure(e, 'brevo');
    }
  },
};
