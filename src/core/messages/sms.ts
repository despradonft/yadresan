/**
 * SMS parts a text needs (the unit of SMS credit). Any non-GSM character (Persian, emoji) switches the
 * whole message to UCS-2: 70 chars in one part, 67 per part when split. GSM-7: 160 / 153.
 * shortcut: counts UTF-16 units and treats GSM extension chars (€, [, ]...) as one char; good enough for billing estimates.
 */
export function smsParts(text: string): number {
  if (!text) return 0;
  const ucs2 = /[^\x00-\x7F£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¤¡ÄÖÑÜ§¿äöñüà]/.test(text);
  const [single, multi] = ucs2 ? [70, 67] : [160, 153];
  return text.length <= single ? 1 : Math.ceil(text.length / multi);
}
