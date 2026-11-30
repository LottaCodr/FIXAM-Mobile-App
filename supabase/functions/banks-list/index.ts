import { json, preflight } from "../_shared/cors.ts";
import { fail } from "../_shared/http.ts";
import { listBanks } from "../_shared/paystack.ts";
import { requireUser } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const done = preflight(req);
  if (done) return done;
  try {
    await requireUser(req);
    const url = new URL(req.url);
    const countryParam = (url.searchParams.get("country") ?? "NG").toUpperCase();
    const country =
      countryParam === "NG" || countryParam === "NIGERIA" ? "nigeria" : countryParam.toLowerCase();
    const currency = url.searchParams.get("currency") ?? "NGN";

    const result = await listBanks(country, currency);
    const banks = (result.data ?? []).map((bank) => ({
      id: bank.id,
      code: bank.code,
      name: bank.name,
    }));

    return json({ ok: true, provider: "paystack", banks });
  } catch (error) {
    return fail(error);
  }
});
