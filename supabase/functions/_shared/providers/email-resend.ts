import { httpFailure, networkFailure, toBase64, type MessageProvider, type OutboundMessage } from './types.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lines = (s: string) => esc(s).replace(/\r?\n/g, '<br>');

const LABELS = {
  fa: {
    quote: 'متن پیشنهادی برای تبریک', hint: 'متن را کپی کنید و همراه کارت برای خودش بفرستید.', card: 'کارت تبریک آماده', gifts: 'ایده‌های کادو که یادداشت کرده‌اید',
    why: 'این ایمیل را فرستادیم چون این یادآوری را در یادرسان تنظیم کرده‌اید.', manage: 'تنظیم اعلان‌ها', tagline: 'یادرسان؛ هیچ روز مهمی از یادت نمی‌رود',
  },
  en: {
    quote: 'Suggested greeting', hint: 'Copy the text and send it with the card yourself.', card: 'Your ready-made card', gifts: 'Your gift ideas',
    why: 'You get this email because you set up this reminder in Yadresan.', manage: 'Notification settings', tagline: 'Yadresan: never miss a day that matters',
  },
};
// Tables and inline styles only: Gmail, Outlook and phone mail apps drop flexbox and most <style> rules.
// The @font-face below is a bonus for Apple Mail and iOS; everyone else gets Tahoma, which reads Persian well.
const FONT = "Vazirmatn,Tahoma,'Segoe UI',Arial,sans-serif";
const ROSE = '#ce2854', ROSE_DARK = '#a81d43', INK = '#18181b', TEXT = '#3f3f46', MUTED = '#71717a', LINE = '#e4e4e7';

/** Shared body of reminder emails. inlineCard: the card is an attachment with content id "card" shown in the body. */
export function emailHtml(msg: OutboundMessage, inlineCard: boolean): string {
  const lang = msg.lang ?? 'fa', L = LABELS[lang], rtl = lang === 'fa';
  const dir = rtl ? 'rtl' : 'ltr', start = rtl ? 'right' : 'left', end = rtl ? 'left' : 'right';
  const app = msg.appUrl?.replace(/\/$/, '');
  const links = (msg.buttons ?? []).filter((b) => b.url);
  const title = msg.subject ?? 'یادرسان';
  const hero = msg.hero;
  // «فردا · پنجشنبه ۱۹ آذر · ۲۸ ساله می‌شود»: the first part is the badge, the rest a quiet line under it
  const [badge, ...more] = hero?.meta?.split(' · ') ?? [];
  const logo = app
    ? `<img src="${esc(app)}/brand/logo.png" width="97" height="32" alt="یادرسان" style="display:block;border:0;height:32px;width:97px;font:900 20px ${FONT};color:${ROSE}">`
    : `<span style="font:900 22px/1.4 ${FONT}"><span style="color:${ROSE}">یاد</span><span style="color:${INK}">رسان</span></span>`;
  const art = hero?.art && app
    ? `<td class="hero-art" width="80" valign="middle" style="padding-${start}:16px"><img src="${esc(app)}/email/${hero.art}.png" width="80" height="80" alt="" style="display:block;border:0;width:80px;height:80px"></td>` : '';
  const head = hero
    ? `<tr><td class="px" style="background:${ROSE};padding:28px 28px 26px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle" dir="${dir}" style="text-align:${start}">
<div style="font:600 13px/1.6 ${FONT};color:#fbd5df">${esc(hero.kicker)}</div>
<div class="hero-name" style="font:800 27px/1.5 ${FONT};color:#ffffff;margin:2px 0 10px">${esc(hero.name)}</div>${badge ? `
<span style="display:inline-block;background:${ROSE_DARK};color:#ffffff;border-radius:999px;padding:4px 14px;font:700 13px/1.7 ${FONT}">${esc(badge)}</span>` : ''}${more.length ? `
<div style="font:500 14px/1.8 ${FONT};color:#fbd5df;margin:8px 0 0">${esc(more.join(' · '))}</div>` : ''}
</td>${art}</tr></table></td></tr>`
    : `<tr><td dir="${dir}" style="padding:28px 28px 0;text-align:${start}"><h1 style="margin:0;font:800 21px/1.6 ${FONT};color:${INK}">${esc(title)}</h1></td></tr>`;
  const section = (label: string) => `<div style="font:700 13px/1.6 ${FONT};color:${ROSE};margin:0 0 8px">${label}</div>`;
  const gifts = msg.gifts ? `
<tr><td class="px" dir="${dir}" style="padding:24px 28px 0;text-align:${start}">${section(L.gifts)}
<div style="font:16px/2 ${FONT};color:${INK}">${lines(msg.gifts)}</div></td></tr>` : '';
  const quote = msg.quote ? `
<tr><td dir="${dir}" class="px" style="padding:26px 28px 0;text-align:${start}">${section(L.quote)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#fafafa;border:1px solid ${LINE};border-radius:12px;padding:18px 20px;-webkit-user-select:all;user-select:all;font:17px/2.05 ${FONT};color:${INK}">${lines(msg.quote)}</td></tr></table>
<div style="margin:8px 0 0;font:13px/1.8 ${FONT};color:${MUTED}">${L.hint}</div></td></tr>` : '';
  const card = msg.image && inlineCard ? `
<tr><td dir="${dir}" class="px" style="padding:26px 28px 0;text-align:${start}">${section(L.card)}
<img src="cid:card" alt="${esc(L.card)}" width="504" style="display:block;width:100%;max-width:504px;height:auto;border:1px solid ${LINE};border-radius:12px"></td></tr>` : '';
  const [main, ...rest] = links;
  const preview = [hero && `${hero.name}، ${hero.meta ?? ''}`, msg.text.split('\n')[0] || msg.quote?.split('\n')[0]].filter(Boolean).join(' — ');
  const buttons = main ? `
<tr><td class="px" style="padding:28px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${ROSE}" style="border-radius:10px">
<a href="${esc(main.url!)}" style="display:block;padding:14px 20px;font:700 16px/1.4 ${FONT};color:#ffffff;text-decoration:none;border-radius:10px">${esc(main.text)}</a></td></tr></table>${rest.map((b) => `
<div style="text-align:center;margin:14px 0 0"><a href="${esc(b.url!)}" style="font:600 15px/1.6 ${FONT};color:${ROSE};text-decoration:none">${esc(b.text)}</a></div>`).join('')}</td></tr>` : '';
  return `<!doctype html>
<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(title)}</title>${app ? `
<style>@font-face{font-family:Vazirmatn;src:url(${esc(app)}/fonts/Vazirmatn-Variable.woff2) format('woff2');font-weight:100 900}</style>` : ''}
<style>@media (max-width:480px){.px{padding-left:20px!important;padding-right:20px!important}.hero-name{font-size:23px!important}.hero-art{display:none!important}}</style></head>
<body style="margin:0;padding:0;background:#f4f4f5;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preview)}${'&zwnj;&nbsp;'.repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4f5"><tr><td align="center" style="padding:24px 12px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td dir="${dir}" align="${start}" style="padding:4px 4px 18px">${logo}</td></tr>
<tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:16px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${head}
${msg.text ? `
<tr><td class="px" dir="${dir}" style="padding:24px 28px 0;text-align:${start};font:16px/2 ${FONT};color:${TEXT}">${lines(msg.text)}</td></tr>` : ''}${gifts}${quote}${card}${buttons}
<tr><td style="padding:0 0 28px;font-size:0;line-height:0">&nbsp;</td></tr>
</table></td></tr>
<tr><td dir="${dir}" style="padding:22px 16px 0;text-align:center;font:12px/2 ${FONT};color:${MUTED}">
<div style="font:700 13px/1.8 ${FONT};color:${TEXT}">${L.tagline}</div>
${L.why}${app ? `<br><a href="${esc(app)}/settings#push" style="color:${MUTED};text-decoration:underline">${L.manage}</a> · <a href="${esc(app)}" style="color:${MUTED};text-decoration:none">${esc(app.replace(/^https?:\/\//, ''))}</a>` : ''}
</td></tr>
</table></td></tr></table>
</body></html>`;
}

/** Plain-text body: the message, the greeting and each link written out. */
export function emailText(msg: OutboundMessage): string {
  const L = LABELS[msg.lang ?? 'fa'];
  const app = msg.appUrl?.replace(/\/$/, '');
  return [msg.hero && `${msg.hero.kicker}: ${msg.hero.name}${msg.hero.meta ? ` (${msg.hero.meta})` : ''}`, msg.text, msg.gifts && `${L.gifts}:\n${msg.gifts}`, msg.quote && `${L.quote}:\n${msg.quote}\n\n${L.hint}`,
    ...(msg.buttons ?? []).filter((b) => b.url).map((b) => `${b.text}: ${b.url}`), app && `${L.manage}: ${app}/settings#push`]
    .filter(Boolean).join('\n\n');
}


/** config: { from: "Name <hi@example.com>" }  secret: Resend API key */
export const resendProvider: MessageProvider = {
  async send(msg, cred) {
    const from = String(cred.config.from ?? '');
    if (!from) return { ok: false, error: 'email: missing "from" address', retryable: false };
    const html = emailHtml(msg, true);
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cred.secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [msg.to],
          subject: msg.subject ?? 'یادرسان',
          text: emailText(msg),
          html,
          reply_to: msg.replyTo,
          attachments: msg.image
            ? [{ filename: 'card.png', content: toBase64(msg.image), content_id: 'card' }]
            : undefined,
        }),
      });
      if (!res.ok) return httpFailure(res, 'resend');
      const data = await res.json();
      return { ok: true, id: data.id };
    } catch (e) {
      return networkFailure(e, 'resend');
    }
  },
};
