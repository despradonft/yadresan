import webpush from 'npm:web-push@3.6.7';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { SendResult } from './types.ts';

let configured = false;
function configure(): boolean {
  if (configured) return true;
  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return false;
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', pub, priv);
  configured = true;
  return true;
}

export type PushPayload = { title: string; body: string; url?: string; tag?: string; actions?: { action: string; title: string; url: string }[] };

/** Sends to every subscription of the user. Expired subscriptions (404/410) are deleted. */
export async function pushToUser(admin: SupabaseClient, userId: string, payload: PushPayload): Promise<SendResult> {
  if (!configure()) return { ok: false, error: 'web_push: VAPID keys not configured', retryable: false };
  const { data: subs, error } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId);
  if (error) return { ok: false, error: error.message, retryable: true };
  if (!subs?.length) return { ok: false, error: 'web_push: no subscriptions', retryable: false };

  let sent = 0;
  let lastError = '';
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 24 * 3600, urgency: 'high' },
      );
      sent++;
      await admin.from('push_subscriptions').update({ last_used_at: new Date().toISOString() }).eq('id', s.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id);
      lastError = `web_push ${code ?? ''}: ${(e as Error).message}`;
    }
  }
  return sent > 0 ? { ok: true, id: `${sent}/${subs.length}` } : { ok: false, error: lastError, retryable: false };
}
