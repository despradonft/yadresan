import "server-only";

// Zarinpal payment gateway v4 (https://www.zarinpal.com/docs/paymentGateway/connectToGateway.html).
// Amounts are Rial. ZARINPAL_SANDBOX=1 uses sandbox.zarinpal.com (any 36-char merchant id works there).
const HOST = process.env.ZARINPAL_SANDBOX === "1" ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
const merchant = () => {
  const id = process.env.ZARINPAL_MERCHANT_ID;
  if (!id) throw new Error("ZARINPAL_MERCHANT_ID not set");
  return id;
};

async function post(path: string, body: Record<string, unknown>) {
  const res = await fetch(`${HOST}/pg/v4/payment/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ merchant_id: merchant(), ...body }),
    cache: "no-store",
  });
  return (await res.json().catch(() => ({}))) as { data?: Record<string, unknown> | []; errors?: unknown };
}

/** Returns the authority and the page to send the buyer to. */
export async function requestPayment(p: { amountRial: number; description: string; callbackUrl: string; email?: string }) {
  const r = await post("request.json", {
    amount: p.amountRial, currency: "IRR", description: p.description, callback_url: p.callbackUrl,
    ...(p.email && { metadata: { email: p.email } }),
  });
  const data = (Array.isArray(r.data) ? {} : r.data ?? {}) as { code?: number; authority?: string };
  if (data.code !== 100 || !data.authority) throw new Error(`zarinpal request failed: ${JSON.stringify(r.errors ?? r).slice(0, 300)}`);
  return { authority: data.authority, url: `${HOST}/pg/StartPay/${data.authority}` };
}

/** 100 = verified now, 101 = verified before; both mean paid. */
export async function verifyPayment(p: { authority: string; amountRial: number }) {
  const r = await post("verify.json", { authority: p.authority, amount: p.amountRial });
  const data = (Array.isArray(r.data) ? {} : r.data ?? {}) as { code?: number; ref_id?: number; card_pan?: string };
  const ok = data.code === 100 || data.code === 101;
  return { ok, refId: data.ref_id != null ? String(data.ref_id) : null, cardPan: data.card_pan ?? null, raw: ok ? null : JSON.stringify(r.errors ?? r).slice(0, 300) };
}
