// Supabase Auth "Send SMS" hook: delivers the sign-in one-time code through an Iranian SMS panel
// (Supabase's built-in SMS providers do not reach Iranian numbers reliably).
// Prefers Kavenegar's verify/lookup (OTP template: fast lane, not blocked as advertising);
// without OTP_SMS_TEMPLATE it sends a plain text through the platform panel.
import { Webhook } from 'npm:standardwebhooks@1.0.0';
import { smsProviders, toIranLocal } from '../_shared/providers/sms.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const fail = (http_code: number, message: string) =>
  new Response(JSON.stringify({ error: { http_code, message } }), { status: http_code, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const body = await req.text();
  let data: { user?: { phone?: string }; sms?: { otp?: string } };
  try {
    data = new Webhook(env('SEND_SMS_HOOK_SECRET').replace(/^v1,whsec_/, '')).verify(body, Object.fromEntries(req.headers)) as typeof data;
  } catch {
    return fail(401, 'invalid signature');
  }
  const phone = data.user?.phone, otp = data.sms?.otp;
  if (!phone || !otp || !/^\d{4,10}$/.test(otp)) return fail(400, 'missing phone or code');

  const key = env('PLATFORM_SMS_API_KEY');
  if (!key) return fail(500, 'PLATFORM_SMS_API_KEY not set');
  const template = env('OTP_SMS_TEMPLATE');

  try {
    if (template) {
      const params = new URLSearchParams({ receptor: toIranLocal(phone), token: otp, template });
      const res = await fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(key)}/verify/lookup.json`, { method: 'POST', body: params });
      const json = await res.json().catch(() => null);
      if (json?.return?.status !== 200) return fail(502, `kavenegar: ${json?.return?.message ?? res.status}`);
    } else {
      const provider = smsProviders[env('PLATFORM_SMS_PROVIDER') || 'kavenegar'];
      const r = await provider.send(
        { to: phone, text: `کد ورود یادرسان: ${otp}\nاین کد را به کسی ندهید.` },
        { secret: key, config: { sender: env('PLATFORM_SMS_SENDER') || undefined } },
      );
      if (!r.ok) return fail(502, r.error);
    }
  } catch (e) {
    return fail(502, String(e));
  }
  return new Response('{}', { headers: { 'Content-Type': 'application/json' } });
});
