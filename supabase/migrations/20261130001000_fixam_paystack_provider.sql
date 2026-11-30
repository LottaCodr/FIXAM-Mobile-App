-- FixAm: move the money layer from Flutterwave to Paystack.
--
-- Renames the provider-specific columns to neutral names, adds the Paystack
-- handles we need (checkout access code, transfer recipient code) and refreshes
-- the profile/artisan guards so they reference the renamed columns.
-- Amounts stay in NGN major units in Postgres; the Edge Functions convert to
-- kobo (x100) at the Paystack API boundary.

-- ---------------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------------
alter table public.payments rename column flw_tx_id to provider_tx_id;
alter table public.payments rename column flw_ref to provider_ref;
alter table public.payments add column if not exists access_code text;
alter table public.payments alter column provider set default 'paystack';
alter index public.payments_flw_tx_idx rename to payments_provider_tx_idx;

comment on column public.payments.provider_tx_id is
  'Provider transaction id (Paystack transaction id).';
comment on column public.payments.provider_ref is
  'Provider-side reference (Paystack reference mirrors our tx_ref).';
comment on column public.payments.access_code is
  'Paystack access_code for the hosted checkout (server-side only).';

-- ---------------------------------------------------------------------------
-- payouts
-- ---------------------------------------------------------------------------
alter table public.payouts rename column flw_transfer_id to provider_transfer_id;
alter table public.payouts add column if not exists recipient_code text;
alter table public.payouts add column if not exists provider_transfer_code text;

comment on column public.payouts.recipient_code is
  'Paystack transfer recipient code (RCP_...), reusable per artisan bank account.';
comment on column public.payouts.provider_transfer_code is
  'Paystack transfer code (TRF_...) returned by POST /transfer.';

-- ---------------------------------------------------------------------------
-- identities
-- ---------------------------------------------------------------------------
alter table public.profiles rename column flutterwave_customer_id to paystack_customer_code;
alter table public.artisans rename column flutterwave_subaccount_id to paystack_subaccount_code;

-- ---------------------------------------------------------------------------
-- guards (must reference the renamed columns)
-- ---------------------------------------------------------------------------
create or replace function public.fixam_profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if public.fixam_is_privileged() then
    return new;
  end if;

  -- Immutable / server-owned columns.
  new.role                   := old.role;
  new.referral_code          := old.referral_code;
  new.referred_by            := old.referred_by;
  new.paystack_customer_code := old.paystack_customer_code;
  new.created_at             := old.created_at;
  return new;
end;
$fn$;

create or replace function public.fixam_artisans_guard()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if public.fixam_is_privileged() then
    return new;
  end if;

  -- Trust signals and ownership are decided by FixAm, never by the artisan app.
  new.verified                 := old.verified;
  new.verification_status      := old.verification_status;
  new.rating                   := old.rating;
  new.review_count             := old.review_count;
  new.jobs_done                := old.jobs_done;
  new.user_id                  := old.user_id;
  new.paystack_subaccount_code := old.paystack_subaccount_code;
  new.created_at               := old.created_at;

  -- Payout account changes must be name-enquiry resolved server-side.
  if new.bank_code is distinct from old.bank_code
     or new.account_number is distinct from old.account_number then
    new.account_name := old.account_name;
  end if;
  return new;
end;
$fn$;

-- ---------------------------------------------------------------------------
-- historical rows
-- ---------------------------------------------------------------------------
update public.payments set provider = 'paystack' where provider = 'flutterwave';
update public.webhook_events set provider = 'paystack' where provider = 'flutterwave';
