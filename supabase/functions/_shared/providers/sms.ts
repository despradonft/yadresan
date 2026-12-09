import { httpFailure, networkFailure, type MessageProvider } from './types.ts';

/** Iranian gateways expect 09xxxxxxxxx; accept +98 / 0098 / 98 forms too. */
export function toIranLocal(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.startsWith('0098')) return `0${d.slice(4)}`;
  if (d.startsWith('98') && d.length === 12) return `0${d.slice(2)}`;
  return d;
}

/** Kavenegar. config: { sender?: "1000..." }  secret: API key */
const kavenegar: MessageProvider = {
  async send(msg, cred) {
    const params = new URLSearchParams({ receptor: toIranLocal(msg.to), message: msg.text });
    if (cred.config.sender) params.set('sender', String(cred.config.sender));
    try {
      const res = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(cred.secret)}/sms/send.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params,
      });
      if (!res.ok) return httpFailure(res, 'kavenegar');
      const data = await res.json();
      if (data?.return?.status !== 200) return { ok: false, error: `kavenegar: ${data?.return?.message}`, retryable: false };
      return { ok: true, id: String(data.entries?.[0]?.messageid ?? '') };
    } catch (e) {
      return networkFailure(e, 'kavenegar');
    }
  },
};

/** Melipayamak REST. config: { username, sender }  secret: password / API key */
const melipayamak: MessageProvider = {
  async send(msg, cred) {
    const params = new URLSearchParams({
      username: String(cred.config.username ?? ''),
      password: cred.secret,
      to: toIranLocal(msg.to),
      from: String(cred.config.sender ?? ''),
      text: msg.text,
      isflash: 'false',
    });
    try {
      const res = await fetch('https://rest.payamak-panel.com/api/SendSMS/SendSMS', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params,
      });
      if (!res.ok) return httpFailure(res, 'melipayamak');
      const data = await res.json();
      if (data?.RetStatus !== 1) return { ok: false, error: `melipayamak: ${data?.StrRetStatus}`, retryable: false };
      return { ok: true, id: String(data.Value ?? '') };
    } catch (e) {
      return networkFailure(e, 'melipayamak');
    }
  },
};

export const smsProviders: Record<string, MessageProvider> = { kavenegar, melipayamak };
