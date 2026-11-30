import { json, preflight } from "../_shared/cors.ts";
import { settlePayment, type PaymentRow } from "../_shared/payment-sync.ts";
import { verifyTransaction, verifyWebhookSignature } from "../_shared/paystack.ts";
import { serviceClient } from "../_shared/supabase.ts";

/**
 * Public endpoint (verify_jwt = false). Point Paystack at:
 *   https://<project>.supabase.co/functions/v1/payments-webhook
 * Paystack signs the raw body with HMAC-SHA512 using the secret key; we also
 * re-verify every charge with GET /transaction/verify before trusting it.
 */
Deno.serve(async (req) => {
  const done = preflight(req);
  if (done) return done;
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const raw = await req.text();
  if (!(await verifyWebhookSignature(req, raw))) {
    return json({ error: "Invalid signature" }, 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const admin = serviceClient();
  const eventType = String(payload.event ?? "unknown");
  const data = (payload.data ?? {}) as Record<string, unknown>;
  const reference = String(data.reference ?? "");
  const externalId = data.id != null ? String(data.id) : reference || crypto.randomUUID();

  const { data: existing } = await admin
    .from("webhook_events")
    .select("id, processed")
    .eq("provider", "paystack")
    .eq("external_id", externalId)
    .maybeSingle();
  if (existing?.processed) return json({ ok: true, duplicate: true });

  const { data: row } = await admin
    .from("webhook_events")
    .insert({
      provider: "paystack",
      event_type: eventType,
      external_id: externalId,
      signature_ok: true,
      payload,
      processed: false,
    })
    .select("id")
    .single();

  try {
    if (eventType === "charge.success" || eventType === "charge.failed") {
      // Always re-verify server-side; the webhook body is a hint, not proof.
      const verified = reference ? await verifyTransaction(reference) : null;
      const tx = verified?.data;
      if (tx) {
        const { data: payment } = await admin
          .from("payments")
          .select("id, job_id, user_id, amount, currency, tx_ref")
          .eq("tx_ref", tx.reference)
          .maybeSingle();
        if (payment) {
          await settlePayment(admin, payment as PaymentRow, tx);
        }
      }
    }

    if (row?.id) {
      await admin.from("webhook_events").update({ processed: true }).eq("id", row.id);
    }
    return json({ ok: true });
  } catch (error) {
    if (row?.id) {
      await admin
        .from("webhook_events")
        .update({ error: (error as Error).message })
        .eq("id", row.id);
    }
    // 200 so Paystack does not retry an event we already stored.
    return json({ ok: false, stored: true });
  }
});
