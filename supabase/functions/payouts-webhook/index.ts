import { json, preflight } from "../_shared/cors.ts";
import { verifyWebhookSignature } from "../_shared/paystack.ts";
import { serviceClient } from "../_shared/supabase.ts";

/**
 * Paystack transfer events: transfer.success | transfer.failed |
 * transfer.reversed. Public endpoint (verify_jwt = false).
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

  const eventType = String(payload.event ?? "");
  const data = (payload.data ?? {}) as Record<string, unknown>;
  const reference = String(data.reference ?? "");
  const admin = serviceClient();

  await admin.from("webhook_events").insert({
    provider: "paystack",
    event_type: eventType,
    external_id: String(data.id ?? data.transfer_code ?? reference),
    signature_ok: true,
    payload,
    processed: true,
  });

  if (eventType.startsWith("transfer.") && reference) {
    const status =
      eventType === "transfer.success"
        ? "successful"
        : eventType === "transfer.failed" || eventType === "transfer.reversed"
          ? "failed"
          : "queued";

    await admin
      .from("payouts")
      .update({
        status,
        provider_transfer_code: data.transfer_code ? String(data.transfer_code) : null,
        raw: data,
      })
      .eq("reference", reference);
  }

  return json({ ok: true });
});
