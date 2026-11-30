import { json, preflight } from "../_shared/cors.ts";
import { fail, readJson } from "../_shared/http.ts";
import { createTransferRecipient, initiateTransfer, nairaToKobo } from "../_shared/paystack.ts";
import { requireUser } from "../_shared/supabase.ts";

type Body = { jobId: string };

function transferStatus(raw: string | undefined): "successful" | "queued" | "failed" {
  switch ((raw ?? "").toLowerCase()) {
    case "success":
      return "successful";
    case "failed":
    case "reversed":
      return "failed";
    default:
      // pending | otp | new | processing
      return "queued";
  }
}

Deno.serve(async (req) => {
  const done = preflight(req);
  if (done) return done;
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { user, admin } = await requireUser(req);
    const { jobId } = await readJson<Body>(req);
    if (!jobId) return json({ error: "jobId is required" }, 422);

    const { data: actor } = await admin.from("profiles").select("role").eq("id", user.id).single();
    const { data: job } = await admin
      .from("jobs")
      .select("id, public_ref, status, payment_status, artisan_payout, artisan_id, customer_id")
      .eq("id", jobId)
      .single();
    if (!job) return json({ error: "Job not found" }, 404);

    const isAdmin = actor?.role === "admin";
    const isCustomer = job.customer_id === user.id;
    if (!isAdmin && !isCustomer) return json({ error: "Forbidden" }, 403);
    if (job.status !== "completed") return json({ error: "Job is not completed" }, 409);
    if (job.payment_status !== "successful") return json({ error: "Customer has not paid" }, 409);

    const { data: existing } = await admin
      .from("payouts")
      .select("id, status")
      .eq("job_id", job.id)
      .in("status", ["pending", "queued", "successful"])
      .maybeSingle();
    if (existing) return json({ ok: true, payoutId: existing.id, status: existing.status });

    const { data: artisan } = await admin
      .from("artisans")
      .select("id, name, bank_code, account_number, account_name")
      .eq("id", job.artisan_id)
      .single();
    if (!artisan?.bank_code || !artisan.account_number) {
      return json({ error: "Artisan has no payout bank account" }, 422);
    }

    const amount = Number(job.artisan_payout);
    if (!(amount > 0)) return json({ error: "Nothing to pay out" }, 422);

    const reference = `PAYOUT-${job.public_ref}-${Date.now()}`;
    const { data: payout, error } = await admin
      .from("payouts")
      .insert({
        artisan_id: artisan.id,
        job_id: job.id,
        amount,
        currency: "NGN",
        bank_code: artisan.bank_code,
        account_number: artisan.account_number,
        account_name: artisan.account_name,
        reference,
        status: "queued",
      })
      .select("id")
      .single();
    if (error || !payout) throw error ?? new Error("Could not create payout");

    try {
      const recipient = await createTransferRecipient({
        name: artisan.account_name || artisan.name,
        accountNumber: artisan.account_number,
        bankCode: artisan.bank_code,
      });
      const recipientCode = recipient.data?.recipient_code;
      if (!recipientCode) throw new Error("Paystack did not return a recipient code");

      const transfer = await initiateTransfer({
        recipientCode,
        amountKobo: nairaToKobo(amount),
        reason: `FixAm payout ${job.public_ref} — ${artisan.name}`,
        reference,
      });

      const status = transferStatus(transfer.data?.status);
      await admin
        .from("payouts")
        .update({
          recipient_code: recipientCode,
          provider_transfer_code: transfer.data?.transfer_code ?? null,
          status,
          raw: transfer.data ?? {},
        })
        .eq("id", payout.id);

      return json({
        ok: true,
        payoutId: payout.id,
        status,
        transfer: transfer.data,
        provider: "paystack",
      });
    } catch (transferError) {
      await admin
        .from("payouts")
        .update({ status: "failed", raw: { error: (transferError as Error).message } })
        .eq("id", payout.id);
      throw transferError;
    }
  } catch (error) {
    return fail(error);
  }
});
