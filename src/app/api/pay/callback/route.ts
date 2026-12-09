import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isDemo } from "@/lib/supabase/demo";
import { verifyPayment } from "@/lib/zarinpal";

/**
 * Zarinpal returns the buyer here with ?Authority=..&Status=OK|NOK. The amount to verify comes from
 * our own payments row (set from the package), so a tampered callback cannot buy a bigger package.
 */
export async function GET(request: NextRequest) {
  const authority = request.nextUrl.searchParams.get("Authority") ?? "";
  const status = request.nextUrl.searchParams.get("Status");
  const back = (result: string) => NextResponse.redirect(new URL(`/settings?pay=${result}#sms`, request.url));
  if (!/^[A-Za-z0-9]{10,100}$/.test(authority)) return back("failed");

  const admin = createAdminClient();
  const { data: payment } = await admin.from("payments").select("amount_rial, status").eq("authority", authority).maybeSingle();
  if (!payment) return back("failed");
  if (payment.status === "paid") return back("ok"); // reload of the return page
  if (status !== "OK") {
    await admin.rpc("fail_payment", { p_authority: authority });
    return back("cancelled");
  }

  const v = isDemo
    ? { ok: true, refId: "DEMO", cardPan: null, raw: null }
    : await verifyPayment({ authority, amountRial: Number(payment.amount_rial) });
  if (!v.ok) {
    // Left pending, not failed: a network error must not lose a paid order. Zarinpal refunds unverified payments itself.
    console.error("zarinpal verify", authority, v.raw);
    return back("failed");
  }
  const { error } = await admin.rpc("complete_payment", { p_authority: authority, p_ref_id: v.refId, p_card_pan: v.cardPan });
  if (error) {
    // Paid at Zarinpal but not credited: keep it visible; verify is idempotent (101), so a retry fixes it.
    console.error("complete_payment", authority, error);
    return back("failed");
  }
  return back("ok");
}
