# FixAm

Lagos-first home services: book verified artisans, pay with Flutterwave, track the job.

## Run the app (mock mode)

```bash
npm install
npx expo start
```

No keys needed. Demo OTP is `123456`. Social login and live charges stay disabled until you add Supabase.

## Run with a real backend

The Supabase backend is **live** on the shared Glimms project (`voixaupwvfvsjrlzanpe`) —
schema, RLS, storage, realtime and the catalog seed are already applied. Read
[docs/SUPABASE_LAUNCH.md](docs/SUPABASE_LAUNCH.md) for what exists and what is still
required before real money moves.

1. Read [docs/SUPABASE_LAUNCH.md](docs/SUPABASE_LAUNCH.md) — deployed schema, security model, launch runbook.
2. Read [docs/GAP_ANALYSIS.md](docs/GAP_ANALYSIS.md) — everything still missing.
3. Follow [docs/BACKEND.md](docs/BACKEND.md) — Edge Functions and Flutterwave wiring.
4. Follow [docs/FLUTTERWAVE.md](docs/FLUTTERWAVE.md) — checkout, webhooks, payouts, test cards.
5. Copy `.env.example` → `.env` (the URL and public key are already filled in for EAS).

```bash
supabase db push
supabase secrets set FLW_SECRET_KEY=... FLW_SECRET_HASH=...
supabase functions deploy
npx expo start
```

## Ship to the stores

See [docs/STORE.md](docs/STORE.md). Identifiers: `ng.fixam.app`. Profiles: `development`, `preview`, `production`.

```bash
eas login
eas init
npx eas-cli build --profile production --platform all
npx eas-cli submit --profile production --latest
```

## Stack

Expo SDK 57 · React Native 0.86 · Expo Router · Zustand · Supabase · Flutterwave v3 · EAS Build / Submit / Update

Social login: Google, Apple, Facebook via Supabase Auth. Phone OTP via Supabase + Termii (NG).
