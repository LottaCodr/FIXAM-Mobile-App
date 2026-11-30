import { json, preflight } from "../_shared/cors.ts";
import { fail, readJson } from "../_shared/http.ts";
import { initializeTransaction, nairaToKobo } from "../_shared/paystack.ts";
import { requireUser } from "../_shared/supabase.ts";

type Body = {
  jobId: string;
  redirectUrl?: string;
};

Deno.serve(async (req) => {
  const done = preflight(req);
  if (done) return done;
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { user, admin } = await requireUser(req);
    const body = await readJson<Body>(req);
    if (!body.jobId) return json({ error: "jobId is required" }, 422);

    const { data: job, error: jobErr } = await admin
      .from("jobs")
      .select("id, public_ref, customer_id, amount, parts_amount, payment_status, service")
      .eq("id", body.jobId)
      .single();
    if (jobErr || !job) return json({ error: "Job not found" }, 404);
    if (job.customer_id !== user.id) return json({ error: "Forbidden" }, 403);
    if (job.payment_status === "successful") {
      return json({ ok: true, alreadyPaid: true, jobId: job.id });
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("full_name, email, phone")
      .eq("id", user.id)
      .single();

    const amount = Number(job.amount) + Number(job.parts_amount ?? 0);
    if (!(amount > 0)) return json({ error: "Job has no payable amount" }, 422);

    const txRef = `FIXAM-${job.public_ref}-${Date.now()}`;
    const callbackUrl =
      body.redirectUrl ||
      Deno.env.get("PAYMENT_CALLBACK_URL") ||
      Deno.env.get("EXPO_PUBLIC_PAYMENT_REDIRECT") ||
      "fixam://payment/callback";

    const { data: payment, error: payErr } = await admin
      .from("payments")
      .insert({
        user_id: user.id,
        job_id: job.id,
        provider: "paystack",
        kind: "charge",
        tx_ref: txRef,
        amount,
        currency: "NGN",
        status: "initialized",
      })
      .select("id, tx_ref")
      .single();
    if (payErr || !payment) throw payErr ?? new Error("Could not create payment");

    const email = profile?.email || user.email || "";
    if (!email) return json({ error: "Add an email to your profile before paying" }, 422);

    let init;
    try {
      init = await initializeTransaction({
        email,
        amountKobo: nairaToKobo(amount),
        reference: txRef,
        callbackUrl,
        metadata: {
          job_id: job.id,
          payment_id: payment.id,
          user_id: user.id,
          public_ref: job.public_ref,
          customer_name: profile?.full_name ?? null,
          phone: profile?.phone ?? user.phone ?? null,
        },
      });
    } catch (error) {
      await admin
        .from("payments")
        .update({ status: "failed", raw: { error: (error as Error).message } })
        .eq("id", payment.id);
      throw error;
    }

    const data = init.data;
    if (!data?.authorization_url) {
      throw Object.assign(new Error("Paystack did not return a checkout URL"), { status: 502 });
    }

    await admin
      .from("payments")
      .update({
        checkout_url: data.authorization_url,
        access_code: data.access_code,
        status: "pending",
      })
      .eq("id", payment.id);

    await admin.from("jobs").update({ payment_status: "pending" }).eq("id", job.id);

    return json({
      ok: true,
      paymentId: payment.id,
      txRef,
      reference: data.reference ?? txRef,
      accessCode: data.access_code,
      checkoutUrl: data.authorization_url,
      amount,
      currency: "NGN",
      provider: "paystack",
    });
  } catch (error) {
    return fail(error);
  }
});
