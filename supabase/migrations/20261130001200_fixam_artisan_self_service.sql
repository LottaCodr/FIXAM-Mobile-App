-- ===========================================================================
-- FixAm — 0012 Artisan self-service
--
-- Lets a signed-in FixAm user register themselves as an artisan, complete a
-- public profile, upload verification documents, and submit for review —
-- without an operator touching the database.
--
-- Trust signals stay server-side:
--   * fixam_artisans_guard() rewrites verification/rating/ownership columns on
--     every client UPDATE, so an artisan can never mark themselves verified.
--   * Verification status only moves to 'pending' through
--     fixam_submit_artisan_verification(), and only to 'verified' / 'rejected'
--     from an operator session (service role or admin).
--   * profiles.role is frozen for clients, so promotion to 'artisan' happens
--     inside fixam_register_artisan(), a security-definer function.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Public profile columns an artisan fills in themselves
-- ---------------------------------------------------------------------------
alter table public.artisans
  add column if not exists phone                    text,
  add column if not exists id_type                  text,
  add column if not exists id_last4                 text,
  add column if not exists verification_note         text,
  add column if not exists verification_submitted_at timestamptz,
  add column if not exists verification_reviewed_at  timestamptz,
  add column if not exists available_days            text[] not null default '{}',
  add column if not exists languages                 text[] not null default '{}',
  add column if not exists work_radius_km            int    not null default 10,
  add column if not exists is_active                 boolean not null default true,
  add column if not exists onboarded_at              timestamptz;

alter table public.artisans
  drop constraint if exists artisans_work_radius_km_check;
alter table public.artisans
  add constraint artisans_work_radius_km_check
  check (work_radius_km between 1 and 100);

alter table public.artisans
  drop constraint if exists artisans_price_band_check;
alter table public.artisans
  add constraint artisans_price_band_check
  check (price_max >= price_min);

create index if not exists artisans_verification_idx
  on public.artisans (verification_status, category_id);

-- ---------------------------------------------------------------------------
-- 2. Verification documents (private storage pointers, owner-scoped)
-- ---------------------------------------------------------------------------
create table if not exists public.artisan_documents (
  id           uuid primary key default gen_random_uuid(),
  artisan_id   uuid not null references public.artisans (id) on delete cascade,
  kind         text not null check (kind in ('id', 'certificate', 'portfolio')),
  storage_path text not null,
  created_at   timestamptz not null default now()
);

create index if not exists artisan_documents_artisan_idx
  on public.artisan_documents (artisan_id, created_at desc);

alter table public.artisan_documents enable row level security;

drop policy if exists "artisan_documents_owner_read" on public.artisan_documents;
create policy "artisan_documents_owner_read" on public.artisan_documents
  for select to authenticated
  using (
    public.fixam_is_admin()
    or exists (
      select 1 from public.artisans a
      where a.id = artisan_documents.artisan_id and a.user_id = auth.uid()
    )
  );

drop policy if exists "artisan_documents_owner_insert" on public.artisan_documents;
create policy "artisan_documents_owner_insert" on public.artisan_documents
  for insert to authenticated
  with check (
    exists (
      select 1 from public.artisans a
      where a.id = artisan_documents.artisan_id and a.user_id = auth.uid()
    )
  );

drop policy if exists "artisan_documents_owner_delete" on public.artisan_documents;
create policy "artisan_documents_owner_delete" on public.artisan_documents
  for delete to authenticated
  using (
    exists (
      select 1 from public.artisans a
      where a.id = artisan_documents.artisan_id and a.user_id = auth.uid()
    )
  );

grant select, insert, delete on public.artisan_documents to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Extend the artisan guard so the new trust columns are server-owned
-- ---------------------------------------------------------------------------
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
  new.verification_submitted_at := old.verification_submitted_at;
  new.verification_reviewed_at  := old.verification_reviewed_at;
  new.id_last4                 := old.id_last4;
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

-- ---------------------------------------------------------------------------
-- 4. Self-registration RPC
--    Creates the artisan row and promotes the profile, atomically.
-- ---------------------------------------------------------------------------
create or replace function public.fixam_register_artisan(
  p_category_id    text,
  p_name           text,
  p_skill          text,
  p_about          text   default null,
  p_years_exp      int    default 0,
  p_price_min      numeric default 0,
  p_price_max      numeric default 0,
  p_location_label text   default null,
  p_phone          text   default null,
  p_lat            double precision default null,
  p_lng            double precision default null,
  p_available_days text[] default '{}',
  p_languages      text[] default '{}',
  p_work_radius_km int    default 10
)
returns public.artisans
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.artisans;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not exists (select 1 from public.categories c where c.id = p_category_id) then
    raise exception 'unknown_category' using errcode = '22023';
  end if;

  if coalesce(btrim(p_name), '') = '' then
    raise exception 'name_required' using errcode = '22023';
  end if;

  if coalesce(btrim(p_skill), '') = '' then
    raise exception 'skill_required' using errcode = '22023';
  end if;

  if p_price_min is null or p_price_max is null
     or p_price_min < 0 or p_price_max < p_price_min then
    raise exception 'invalid_price_band' using errcode = '22023';
  end if;

  if exists (select 1 from public.artisans a where a.user_id = v_uid) then
    raise exception 'already_registered' using errcode = '23505';
  end if;

  insert into public.artisans (
    user_id, category_id, name, skill, about, years_exp,
    price_min, price_max, location_label, phone, lat, lng,
    available_days, languages, work_radius_km, onboarded_at
  ) values (
    v_uid,
    p_category_id,
    btrim(p_name),
    btrim(p_skill),
    nullif(btrim(coalesce(p_about, '')), ''),
    greatest(coalesce(p_years_exp, 0), 0),
    p_price_min,
    p_price_max,
    nullif(btrim(coalesce(p_location_label, '')), ''),
    nullif(btrim(coalesce(p_phone, '')), ''),
    p_lat,
    p_lng,
    coalesce(p_available_days, '{}'),
    coalesce(p_languages, '{}'),
    least(greatest(coalesce(p_work_radius_km, 10), 1), 100),
    now()
  )
  returning * into v_row;

  -- FixAm's profiles guard freezes role for clients; this function runs as the
  -- definer (postgres), so the promotion sticks.
  update public.profiles
     set role = 'artisan',
         onboarding_completed = true,
         updated_at = now()
   where id = v_uid
     and role <> 'admin';

  return v_row;
end;
$$;

revoke all on function public.fixam_register_artisan(
  text, text, text, text, int, numeric, numeric, text, text,
  double precision, double precision, text[], text[], int
) from public;
grant execute on function public.fixam_register_artisan(
  text, text, text, text, int, numeric, numeric, text, text,
  double precision, double precision, text[], text[], int
) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Submit-for-review RPC
--    Moves unsubmitted/rejected → pending once the profile is complete enough.
-- ---------------------------------------------------------------------------
create or replace function public.fixam_submit_artisan_verification(
  p_note text default null
)
returns public.artisans
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.artisans;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_row from public.artisans a where a.user_id = v_uid;
  if not found then
    raise exception 'artisan_not_found' using errcode = 'P0002';
  end if;

  if v_row.verification_status = 'verified' then
    raise exception 'already_verified' using errcode = '22023';
  end if;

  if v_row.verification_status = 'pending' then
    raise exception 'already_pending' using errcode = '22023';
  end if;

  if coalesce(btrim(v_row.skill), '') = ''
     or coalesce(btrim(v_row.location_label), '') = ''
     or v_row.price_max <= 0 then
    raise exception 'profile_incomplete' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.artisan_documents d
    where d.artisan_id = v_row.id and d.kind = 'id'
  ) then
    raise exception 'id_document_required' using errcode = '22023';
  end if;

  update public.artisans
     set verification_status = 'pending',
         verification_submitted_at = now(),
         verification_note = nullif(btrim(coalesce(p_note, '')), ''),
         updated_at = now()
   where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.fixam_submit_artisan_verification(text) from public;
grant execute on function public.fixam_submit_artisan_verification(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Operator decision helper (service role / admin only)
-- ---------------------------------------------------------------------------
create or replace function public.fixam_decide_artisan_verification(
  p_artisan_id uuid,
  p_status     public.verification_status,
  p_note       text default null
)
returns public.artisans
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.artisans;
begin
  if not public.fixam_is_privileged() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_status not in ('verified', 'rejected', 'pending') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  update public.artisans
     set verification_status = p_status,
         verified = (p_status = 'verified'),
         verification_reviewed_at = now(),
         verification_note = coalesce(p_note, verification_note),
         updated_at = now()
   where id = p_artisan_id
  returning * into v_row;

  if not found then
    raise exception 'artisan_not_found' using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

revoke all on function public.fixam_decide_artisan_verification(uuid, public.verification_status, text) from public;
grant execute on function public.fixam_decide_artisan_verification(uuid, public.verification_status, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Public catalogue should only surface live artisans to customers
-- ---------------------------------------------------------------------------
drop policy if exists "artisans_read" on public.artisans;
create policy "artisans_read" on public.artisans
  for select to anon, authenticated
  using (is_active = true or user_id = auth.uid() or public.fixam_is_admin());
