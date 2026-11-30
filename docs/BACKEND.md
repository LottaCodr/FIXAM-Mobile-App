# FixAm backend (Supabase + Paystack)

## Architecture

```
Expo app
  └─ supabase-js (Auth, PostgREST, Realtime, Storage)
       └─ Edge Functions (Deno)
            └─ Paystack  https://api.paystack.co
                 • POST /transaction/initialize     kobo, hosted checkout
                 • GET  /transaction/verify/:ref    amount + currency check
                 • GET  /bank?country=nigeria
                 • GET  /bank/resolve               name enquiry
                 • POST /transferrecipient → POST /transfer   payouts
                 • POST /refund
```

The **secret key never leaves the Edge Function**. The phone only receives a hosted checkout URL.

Money flow (escrow):

1. Customer creates a job (`jobs-create`).
2. Customer pays (`payments-initialize` → Paystack Standard).
3. Redirect + webhook → `payments-verify` / `payments-webhook` mark `payments.status = successful`.
4. Job is completed.
5. `payouts-create` sends `artisan_payout` (amount − platform fee) to the artisan NUBAN.

Platform fee default: **10%** (`platform_settings.platform_fee_bps = 1000`).

## One-time setup

> **Already provisioned.** FixAm lives in the shared Glimms Supabase project
> (`voixaupwvfvsjrlzanpe`) with all migrations applied. See
> [SUPABASE_LAUNCH.md](SUPABASE_LAUNCH.md). Steps below are for a fresh project.

1. Create a project at [database.new](https://database.new).
2. Install the CLI: `npm i -g supabase`
3. `supabase login` then `supabase link --project-ref <ref>`
4. `supabase db push`
5. Set secrets:

```bash
supabase secrets set \
  PAYSTACK_SECRET_KEY=sk_test_... \
  PAYMENT_CALLBACK_URL=fixam://payment/callback \
  PAYSTACK_MODE=test
```

6. Deploy functions:

```bash
supabase functions deploy
```

7. Paystack Dashboard → Settings → API Keys & Webhooks  
   URLs: `https://<ref>.supabase.co/functions/v1/payments-webhook` and
   `https://<ref>.supabase.co/functions/v1/payouts-webhook`.  
   Paystack has no separate webhook secret: `x-paystack-signature` is an
   HMAC-SHA512 of the raw body keyed with `PAYSTACK_SECRET_KEY`. Keep JSON
   event bodies enabled.

8. Auth → Providers: enable **Phone**, **Google**, **Apple**, **Facebook**.  
   Redirect allow-list:
   - `https://<ref>.supabase.co/auth/v1/callback`
   - `fixam://auth/callback`
   - `http://localhost:8081/auth/callback`

9. Copy `.env.example` → `.env` with `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

10. Phone OTP in Nigeria: hook **Send SMS** to Termii (cheaper than Twilio). Supabase still generates/verifies the code.

Without `.env` the app stays in **mock mode** so Expo web still works.

## Social login

| Provider | App work | Dashboard |
| --- | --- | --- |
| Google | `signInWithOAuth` + AuthSession | Web client ID + secret |
| Apple | same; native ID token preferred on iOS | Services ID + key.p8 |
| Facebook | same | App ID + secret |

Deep link scheme is `fixam` (`app.json`).

## RLS

Clients can read the catalog, their own jobs/payments/chat. Webhooks and payouts use the **service role** inside Edge Functions.
