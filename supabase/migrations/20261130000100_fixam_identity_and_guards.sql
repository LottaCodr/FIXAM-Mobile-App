-- ===========================================================================
-- FixAm — 0002 identity provisioning + write guards
--
-- Threat model: the anon key ships in the mobile binary. Anything a client can
-- write must be re-validated in the database, not trusted from the UI or from
-- signup metadata.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.fixam_generate_referral_code()
returns text
language sql
set search_path = ''
as $$
  select 'FX' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
$$;

-- True only for the current JWT holder when their FixAm profile is admin.
-- SECURITY DEFINER so policies can ask this without recursing into profiles RLS.
create or replace function public.fixam_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Service-side / migration context. Guards become no-ops for these, which is how
-- Edge Functions (service_role) and the SQL editor legitimately mutate money.
create or replace function public.fixam_is_privileged()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user::text in ('postgres', 'service_role', 'supabase_admin', 'supabase_auth_admin')
      or coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') = 'service_role'
      or public.fixam_is_admin();
$$;

-- ---------------------------------------------------------------------------
-- Signup: create the FixAm profile + wallet for every new auth user
--
-- Deliberately ignores raw_user_meta_data->>'role'. Signup metadata is client
-- supplied, so trusting it would let anyone register as admin/artisan.
-- ---------------------------------------------------------------------------
create or replace function public.fixam_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta_name text;
  display   text;
  code      text;
  attempt   int := 0;
begin
  if exists (select 1 from public.profiles p where p.id = new.id) then
    return new;
  end if;

  meta_name := nullif(btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  )), '');

  display := coalesce(meta_name, 'FixAm user');

  loop
    attempt := attempt + 1;
    code := public.fixam_generate_referral_code();
    begin
      insert into public.profiles as p (
        id, full_name, first_name, email, phone, avatar_url, referral_code, role
      ) values (
        new.id,
        display,
        split_part(display, ' ', 1),
        nullif(new.email, ''),
        nullif(new.phone, ''),
        new.raw_user_meta_data ->> 'avatar_url',
        code,
        'customer'
      )
      on conflict (id) do nothing;
      exit;
    exception when unique_violation then
      if attempt >= 5 then
        -- Deterministic fallback derived from the user id.
        insert into public.profiles as p (
          id, full_name, first_name, email, phone, avatar_url, referral_code, role
        ) values (
          new.id,
          display,
          split_part(display, ' ', 1),
          nullif(new.email, ''),
          nullif(new.phone, ''),
          new.raw_user_meta_data ->> 'avatar_url',
          'FX' || upper(substr(replace(new.id::text, '-', ''), 1, 6)),
          'customer'
        )
        on conflict (id) do nothing;
        exit;
      end if;
    end;
  end loop;

  insert into public.wallets (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_fixam on auth.users;
create trigger on_auth_user_created_fixam
  after insert on auth.users
  for each row execute function public.fixam_handle_new_user();

-- ---------------------------------------------------------------------------
-- Lazy backfill: a user who existed before this migration (e.g. created in the
-- Glimms app, or a social signup where provisioning failed) still gets a profile
-- the first time the app asks for one.
-- ---------------------------------------------------------------------------
create or replace function public.fixam_ensure_profile()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid     uuid := auth.uid();
  prof    public.profiles;
  u       record;
  display text;
  code    text;
  attempt int := 0;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into prof from public.profiles where id = uid;
  if found then
    return prof;
  end if;

  select au.id, au.email, au.phone, au.raw_user_meta_data
    into u
    from auth.users au
   where au.id = uid;
  if not found then
    raise exception 'auth user not found' using errcode = '23503';
  end if;

  display := coalesce(
    nullif(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), ''),
    'FixAm user'
  );

  loop
    attempt := attempt + 1;
    code := public.fixam_generate_referral_code();
    begin
      insert into public.profiles (id, full_name, first_name, email, phone, avatar_url, referral_code, role)
      values (
        u.id,
        display,
        split_part(display, ' ', 1),
        nullif(u.email, ''),
        nullif(u.phone, ''),
        u.raw_user_meta_data ->> 'avatar_url',
        code,
        'customer'
      )
      on conflict (id) do nothing;
      exit;
    exception when unique_violation then
      if attempt >= 5 then
        insert into public.profiles (id, full_name, first_name, email, phone, avatar_url, referral_code, role)
        values (
          u.id, display, split_part(display, ' ', 1),
          nullif(u.email, ''), nullif(u.phone, ''),
          u.raw_user_meta_data ->> 'avatar_url',
          'FX' || upper(substr(replace(u.id::text, '-', ''), 1, 6)),
          'customer'
        )
        on conflict (id) do nothing;
        exit;
      end if;
    end;
  end loop;

  insert into public.wallets (user_id) values (u.id) on conflict (user_id) do nothing;

  select * into prof from public.profiles where id = uid;
  return prof;
end;
$$;

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------
create or replace function public.fixam_profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.fixam_is_privileged() then
    return new;
  end if;

  -- Immutable / server-owned columns.
  new.role                   := old.role;
  new.referral_code          := old.referral_code;
  new.referred_by            := old.referred_by;
  new.flutterwave_customer_id := old.flutterwave_customer_id;
  new.created_at             := old.created_at;
  return new;
end;
$$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard before update on public.profiles
for each row execute function public.fixam_profiles_guard();

create or replace function public.fixam_artisans_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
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
  new.flutterwave_subaccount_id := old.flutterwave_subaccount_id;
  new.created_at               := old.created_at;

  -- Payout account changes must be name-enquiry resolved server-side.
  if new.bank_code is distinct from old.bank_code
     or new.account_number is distinct from old.account_number then
    new.account_name := old.account_name;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_artisans_guard on public.artisans;
create trigger trg_artisans_guard before update on public.artisans
for each row execute function public.fixam_artisans_guard();

create or replace function public.fixam_jobs_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.fixam_is_privileged() then
    return new;
  end if;

  -- Money, participants, state machine and refs are server-owned.
  new.public_ref      := old.public_ref;
  new.customer_id     := old.customer_id;
  new.artisan_id      := old.artisan_id;
  new.category_id     := old.category_id;
  new.amount          := old.amount;
  new.parts_amount    := old.parts_amount;
  new.platform_fee    := old.platform_fee;
  new.artisan_payout  := old.artisan_payout;
  new.payment_status  := old.payment_status;
  new.status          := old.status;
  new.created_at      := old.created_at;
  new.completed_at    := old.completed_at;
  new.cancelled_at    := old.cancelled_at;
  return new;
end;
$$;

drop trigger if exists trg_jobs_guard on public.jobs;
create trigger trg_jobs_guard before update on public.jobs
for each row execute function public.fixam_jobs_guard();

create or replace function public.fixam_messages_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.fixam_is_privileged() then
    return new;
  end if;

  -- Clients may only mark messages read.
  new.body            := old.body;
  new.sender_id       := old.sender_id;
  new.conversation_id := old.conversation_id;
  new.created_at      := old.created_at;
  return new;
end;
$$;

drop trigger if exists trg_messages_guard on public.messages;
create trigger trg_messages_guard before update on public.messages
for each row execute function public.fixam_messages_guard();

-- ---------------------------------------------------------------------------
-- Reviews must originate from the customer's own completed job
-- ---------------------------------------------------------------------------
create or replace function public.fixam_prepare_review()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  j record;
begin
  if new.job_id is not null then
    select id, customer_id, artisan_id, status into j
      from public.jobs where id = new.job_id;
    if not found then
      raise exception 'job not found' using errcode = '23503';
    end if;

    if not public.fixam_is_privileged() then
      if j.customer_id is distinct from auth.uid() then
        raise exception 'only the customer can review this job' using errcode = '42501';
      end if;
      if j.status <> 'completed' then
        raise exception 'job is not completed' using errcode = '23514';
      end if;
    end if;

    new.artisan_id  := j.artisan_id;
    new.customer_id := j.customer_id;
  end if;

  if new.customer_id is not null then
    select coalesce(p.full_name, 'FixAm customer'), p.avatar_url
      into new.customer_name, new.customer_avatar
      from public.profiles p where p.id = new.customer_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_reviews_prepare on public.reviews;
create trigger trg_reviews_prepare before insert on public.reviews
for each row execute function public.fixam_prepare_review();

-- Recalculate the artisan's aggregate rating after any review change.
create or replace function public.fixam_refresh_artisan_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid := coalesce(new.artisan_id, old.artisan_id);
begin
  update public.artisans a
     set rating = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r where r.artisan_id = a.id), 0),
         review_count = (select count(*) from public.reviews r where r.artisan_id = a.id)
   where a.id = target;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_reviews_rating on public.reviews;
create trigger trg_reviews_rating
  after insert or update or delete on public.reviews
  for each row execute function public.fixam_refresh_artisan_rating();

-- ---------------------------------------------------------------------------
-- Conversation preview stays in sync with the newest message
-- ---------------------------------------------------------------------------
create or replace function public.fixam_bump_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations c
     set last_message = left(new.body, 140),
         last_at = new.created_at
   where c.id = new.conversation_id
     and c.last_at <= new.created_at;
  return new;
end;
$$;

drop trigger if exists trg_messages_bump on public.messages;
create trigger trg_messages_bump after insert on public.messages
for each row execute function public.fixam_bump_conversation();

-- ---------------------------------------------------------------------------
-- Function exposure: internal helpers are not part of the public API
-- ---------------------------------------------------------------------------
revoke all on function public.fixam_handle_new_user() from public, anon, authenticated;
revoke all on function public.fixam_profiles_guard() from public, anon, authenticated;
revoke all on function public.fixam_artisans_guard() from public, anon, authenticated;
revoke all on function public.fixam_jobs_guard() from public, anon, authenticated;
revoke all on function public.fixam_messages_guard() from public, anon, authenticated;
revoke all on function public.fixam_prepare_review() from public, anon, authenticated;
revoke all on function public.fixam_refresh_artisan_rating() from public, anon, authenticated;
revoke all on function public.fixam_bump_conversation() from public, anon, authenticated;
revoke all on function public.fixam_generate_referral_code() from public, anon, authenticated;

revoke all on function public.fixam_is_admin() from public, anon;
revoke all on function public.fixam_is_privileged() from public, anon;
revoke all on function public.fixam_ensure_profile() from public, anon;

grant execute on function public.fixam_is_admin() to authenticated, service_role;
-- Guard triggers run as the invoking client role, so this one must stay callable.
grant execute on function public.fixam_is_privileged() to authenticated, service_role;
grant execute on function public.fixam_ensure_profile() to authenticated, service_role;
