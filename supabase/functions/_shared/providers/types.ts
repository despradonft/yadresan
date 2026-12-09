export type OutboundMessage = {
  to: string;
  text: string;
  subject?: string;
  /** PNG greeting card, sent as photo / attachment where the channel supports it. */
  image?: Uint8Array;
  /** Inline buttons (Telegram) or links appended to the text elsewhere. */
  buttons?: { text: string; url?: string; callback?: string }[];
  replyTo?: string;
  /** Email only: the ready-to-send greeting, shown in its own box. */
  quote?: string;
  /** Email only: the user's gift notes for this person, shown as their own section. */
  gifts?: string;
  /** Email only: language of the surrounding labels (default fa). */
  lang?: 'fa' | 'en';
  /** Email only: the site, for the logo, pictures and the footer link where the user turns these emails off. */
  appUrl?: string;
  /** Email only: the coloured header, e.g. kicker «یادآوری تولد», name «سارا محمدی», meta «فردا · پنج‌شنبه ۲۰ آذر», art «cake» (public/email/cake.png). */
  hero?: { kicker: string; name: string; meta?: string; art?: 'cake' | 'gift' | 'balloon' };
};

export type Credentials = { secret: string; config: Record<string, unknown> };

export type SendResult =
  | { ok: true; id?: string }
  | { ok: false; error: string; retryable: boolean };

export interface MessageProvider {
  send(msg: OutboundMessage, cred: Credentials): Promise<SendResult>;
}

/** Maps an HTTP failure to a SendResult: 429/5xx are worth retrying, other 4xx are not. */
export async function httpFailure(res: Response, label: string): Promise<SendResult> {
  const body = (await res.text().catch(() => '')).slice(0, 500);
  return { ok: false, error: `${label} ${res.status}: ${body}`, retryable: res.status === 429 || res.status >= 500 };
}

export const networkFailure = (e: unknown, label: string): SendResult => ({
  ok: false,
  error: `${label}: ${e instanceof Error ? e.message : String(e)}`,
  retryable: true,
});

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
