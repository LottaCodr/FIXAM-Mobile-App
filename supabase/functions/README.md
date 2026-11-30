# FixAm Edge Functions

Eleven Deno functions, all deployed on `voixaupwvfvsjrlzanpe` (Glimms):

| Function | `verify_jwt` | Purpose |
| --- | --- | --- |
| `jobs-create` | yes | Customer books a job; computes platform fee + payout from `platform_settings` |
| `jobs-transition` | yes | Server-side job state machine (`requested → accepted → … → completed`) |
| `payments-initialize` | yes | Creates a `payments` row and a Paystack hosted checkout |
| `payments-verify` | yes | Re-verifies a Paystack reference, settles the payment |
| `payments-webhook` | no | Paystack `charge.*` events (HMAC-SHA512 signature) |
| `payouts-create` | yes | Paystack transfer recipient + transfer for a completed job |
| `payouts-webhook` | no | Paystack `transfer.*` events |
| `banks-list` | yes | Nigerian bank list (Paystack `/bank`) |
| `banks-resolve` | yes | NUBAN name enquiry (Paystack `/bank/resolve`) |
| `account-delete` | yes | Apple/Google account deletion (soft-delete + auth user removal) |
| `referrals-redeem` | yes | Applies a referral code |

## Layout

`_shared/` holds the reusable pieces: `cors.ts`, `http.ts`, `supabase.ts`
(clients + `requireUser`), `paystack.ts` (REST client, HMAC webhook check) and
`payment-sync.ts` (settling a Paystack transaction into `payments`/`jobs`).

Functions import it as `../_shared/<module>.ts`.

## Deploying

The Supabase CLI bundles `_shared` automatically:

```bash
supabase link --project-ref voixaupwvfvsjrlzanpe
supabase secrets set PAYSTACK_SECRET_KEY=sk_test_… PAYSTACK_MODE=test \
  PAYMENT_CALLBACK_URL=fixam://payment/callback
supabase functions deploy
```

If you deploy through a dashboard/API path that accepts **one file per
function**, flatten first — the uploaded file cannot reach `../_shared`:

```bash
node scripts/bundle-functions.mjs      # writes supabase/.deploy/<slug>/index.ts
```

Each generated `index.ts` is self-contained (same behaviour, shared modules
inlined) and is what the deployment currently on the project runs.

## Conventions

- Never trust the client: every money function re-checks ownership, amount and
  currency server-side.
- Amounts are naira in Postgres, kobo at the Paystack boundary.
- Webhooks are idempotent via `webhook_events (provider, external_id)` and always
  re-verify the charge with Paystack before writing.
- `service_role` is used only inside the functions; the app never sees it.
