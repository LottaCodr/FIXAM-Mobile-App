import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { koboToNaira, paymentSuccessful, type PaystackTransaction } from "./paystack.ts";

export type PaymentRow = {
  id: string;
  job_id: string | null;
  user_id: string;
  amount: number | string;
  currency: string | null;
  tx_ref: string;
};

export type SettledStatus = "successful" | "failed" | "cancelled" | "pending";

/**
 * Decide what a Paystack verification actually means for one of our payments.
 * We never trust the client: amount and currency must both match what we asked
 * for, otherwise the payment is a failure even if Paystack says "success".
 */
export function resolveStatus(payment: PaymentRow, tx: PaystackTransaction): SettledStatus {
  const paid = koboToNaira(tx.amount ?? 0);
  const expected = Number(payment.amount);
  const amountOk = paid + 0.01 >= expected;
  const currencyOk = (tx.currency || "NGN") === (payment.currency || "NGN");
  const raw = (tx.status || "").toLowerCase();

  if (paymentSuccessful(tx) && amountOk && currencyOk) return "successful";
  if (raw === "abandoned" || raw === "cancelled" || raw === "canceled" || raw === "reversed") {
    return "cancelled";
  }
  if (raw === "ongoing" || raw === "pending" || raw === "processing" || raw === "queued") {
    return "pending";
  }
  return "failed";
}

/**
 * Write the settled payment back to Postgres: the payments row, the job's
 * payment_status, and a customer notification on success. Idempotent — safe to
 * call from both payments-verify and the webhook.
 */
export async function settlePayment(
  admin: SupabaseClient,
  payment: PaymentRow,
  tx: PaystackTransaction,
): Promise<{ status: SettledStatus; alreadySuccessful: boolean }> {
  const status = resolveStatus(payment, tx);
  const now = new Date().toISOString();

  const { data: existing } = await admin
    .from("payments")
    .select("status")
    .eq("id", payment.id)
    .maybeSingle();
  const alreadySuccessful = existing?.status === "successful";

  const patch: Record<string, unknown> = {
    status,
    provider: "paystack",
    provider_tx_id: tx.id != null ? String(tx.id) : null,
    provider_ref: tx.reference ?? null,
    fee: koboToNaira(tx.fees ?? 0),
    payment_method: tx.channel ?? null,
    raw: tx,
    verified_at: now,
  };

  // Never downgrade a confirmed payment (a late "failed" webhook must not undo
  // a charge that already settled).
  if (alreadySuccessful && status !== "successful") {
    delete patch.status;
  }

  await admin.from("payments").update(patch).eq("id", payment.id);

  const finalStatus = alreadySuccessful ? "successful" : (patch.status as SettledStatus | undefined) ?? status;

  if (payment.job_id) {
    await admin
      .from("jobs")
      .update({ payment_status: finalStatus === "pending" ? "pending" : finalStatus })
      .eq("id", payment.job_id);
  }

  if (finalStatus === "successful" && !alreadySuccessful) {
    await admin.from("notifications").insert({
      user_id: payment.user_id,
      title: "Payment received",
      body: `₦${Number(payment.amount).toLocaleString("en-NG")} for your job is confirmed.`,
      type: "payment",
      href: payment.job_id ? `/job/${payment.job_id}` : "/settings",
    });
  }

  return { status: finalStatus, alreadySuccessful };
}
