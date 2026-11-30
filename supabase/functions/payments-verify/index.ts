import { json, preflight } from "../_shared/cors.ts";
import { fail, readJson } from "../_shared/http.ts";
import { settlePayment, type PaymentRow } from "../_shared/payment-sync.ts";
import { verifyTransaction } from "../_shared/paystack.ts";
import { requireUser } from "../_shared/supabase.ts";

type Body = {
  /** Paystack reference (what we call txRef). */
  reference?: string;
  txRef?: string;
  /** Accepted for older clients: we treat it as a reference. */
  transactionId?: string;
};

Deno.serve(async (req) => {
  const done = preflight(req);
  if (done) return done;
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { user, admin } = await requireUser(req);
    const body = await readJson<Body>(req);
    const reference = body.reference || body.txRef || body.transactionId;
    if (!reference) return json({ error: "reference is required" }, 422);

    const verified = await verifyTransaction(reference);
    const tx = verified.data;
    if (!tx) return json({ ok: false, error: "Empty Paystack response" }, 502);

    const { data: payment } = await admin
      .from("payments")
      .select("id, job_id, user_id, amount, currency, tx_ref")
      .eq("tx_ref", tx.reference)
      .maybeSingle();
    if (!payment) return json({ error: "Unknown reference" }, 404);
    if (payment.user_id !== user.id) return json({ error: "Forbidden" }, 403);

    const { status } = await settlePayment(admin, payment as PaymentRow, tx);

    return json({
      ok: status === "successful",
      status,
      txRef: tx.reference,
      reference: tx.reference,
      amount: tx.amount / 100,
      currency: tx.currency,
      paymentMethod: tx.channel ?? null,
      provider: "paystack",
    });
  } catch (error) {
    return fail(error);
  }
});
