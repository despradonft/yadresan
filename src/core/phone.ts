/**
 * Iranian mobile in any common form (۰۹۱۲..., 912..., +98 912..., 0098...) → E.164 "+989xxxxxxxxx".
 * Returns null for anything that is not an Iranian mobile number.
 */
export function normalizeIranMobile(input: string): string | null {
  const latin = input.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  let d = latin.replace(/[\s\-().]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('98')) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  return /^9\d{9}$/.test(d) ? `+98${d}` : null;
}

/** "+989121234567" → "0912 123 4567" for display. */
export const formatIranMobile = (e164: string): string => {
  const d = e164.replace(/\D/g, '').replace(/^98/, '0');
  return d.length === 11 ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : e164;
};
