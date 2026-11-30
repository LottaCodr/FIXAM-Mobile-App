# Paystack for FixAm

FixAm uses **Paystack hosted checkout** (not a card form inside the app). The
customer is redirected to Paystack, pays with card / bank transfer / USSD / QR,
and Paystack sends them back to the app deep link. This keeps the app out of
PCI scope and covers every method Nigerian customers expect (Visa,
Mastercard, Verve).

Official references:

- [Initialize transaction](https://paystack.com/docs/api/transaction/#initialize)
  — `POST https://api.paystack.co/transaction/initialize`
- [Verify transaction](https://paystack.com/docs/api/transaction/#verify)
  — `GET /transaction/verify/:reference` **and** check amount + currency + reference
- [Webhooks](https://paystack.com/docs/payments/webhooks/)
  — header `x-paystack-signature` = **HMAC-SHA512** of the raw body, keyed with
  the **secret key** (there is no separate webhook hash)
- [Transfers](https://paystack.com/docs/api/transfer/) — artisan payouts
- [Transfer recipient](https://paystack.com/docs/api/transfer-recipient/) — `POST /transferrecipient`
- [Bank resolve](https://paystack.com/docs/api/miscellaneous/#resolve-account-number)
  — `GET /bank/resolve?account_number=…&bank_code=…`

## Amounts

Paystack takes **kobo** (minor units). FixAm stores naira in Postgres and the
Edge Functions convert at the boundary:

- `nairaToKobo(amount)` before `POST /transaction/initialize` and `POST /transfer`
- `koboToNaira(tx.amount)` when writing back to `payments.amount`

Verification never trusts the client: the Edge Function compares the Paystack
amount against `payments.amount` and requires the same currency.

## Flow

1. `payments-initialize` — auth checked, job ownership checked, a `payments`
   row is created (`provider = 'paystack'`, `tx_ref = FIXAM-<public_ref>-<ts>`)
   and Paystack returns `authorization_url`, `access_code`, `reference`.
2. App opens the URL with `WebBrowser.openAuthSessionAsync(url, 'fixam://payment/callback')`.
3. Paystack redirects to `fixam://payment/callback?trxref=…&reference=…`.
4. `payments-verify` re-verifies with Paystack, settles the payment, flips
   `jobs.payment_status` and inserts the customer notification.
5. `payments-webhook` (public, `verify_jwt = false`) does the same
   out-of-band for `charge.success` / `charge.failed`, idempotently through
   `webhook_events (provider, external_id)`.

Payouts: `payouts-create` creates a NUBAN transfer recipient, initiates the
transfer, stores `recipient_code` / `provider_transfer_code`, and
`payouts-webhook` settles `transfer.success` / `transfer.failed` /
`transfer.reversed`.

## Test cards (test mode)

| Brand | Number | CVV | PIN | OTP | Expiry |
| --- | --- | --- | --- | --- | --- |
| Visa (success) | 4084084084084081 | 408 | 0000 | 123456 | any future |
| Visa (declined) | 4084080000005408 | 408 | 0000 | 123456 | any future |
| Verve (success) | 5060666666666666666 | 123 | 0000 | 123456 | any future |

Paystack test mode also shows a "success / failed / abandoned" simulator on the
card page. Bank transfer in test mode completes through the checkout UI.

## Environment

| Key | Where |
| --- | --- |
| `PAYSTACK_SECRET_KEY` | Edge Function secret only (`supabase secrets set`) |
| `EXPO_PUBLIC_PAYSTACK_PUBLIC_KEY` | App env, only for inline checkout |
| `EXPO_PUBLIC_PAYMENT_REDIRECT` | App + functions: callback deep link |
| `PAYSTACK_MODE` | `test` or `live`, documented for operators |

Never put `PAYSTACK_SECRET_KEY` in an `EXPO_PUBLIC_*` variable.

## Webhook setup

Paystack Dashboard → **Settings → API Keys & Webhooks** → Webhook URL:

```
https://voixaupwvfvsjrlzanpe.supabase.co/functions/v1/payments-webhook
```

Payouts listen on:

```
https://voixaupwvfvsjrlzanpe.supabase.co/functions/v1/payouts-webhook
```

Both verify `x-paystack-signature` before touching the database.

## Going live

1. Complete Paystack business KYC (CAC, directors, settlement account).
2. Replace `sk_test_…` with the live secret key in Supabase secrets and
   `pk_test_…` with the live public key in EAS env.
3. Point both webhook URLs at the deployed functions.
4. Re-test one card, one bank transfer, and one small real payout.
