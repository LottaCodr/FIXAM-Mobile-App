-- ===========================================================================
-- FixAm — 0013 Live job tracking
--
-- Bolt-style live location: while a job is active, the assigned artisan pushes
-- their position; the customer subscribes over Realtime and sees distance/ETA
-- update without polling.
--
-- One row per job (the latest known fix). History is not kept — it is a
-- privacy liability and nothing in the product needs it.
-- ===========================================================================

create table if not exists public.job_locations (
    job_id     uuid primary key references public.jobs (id) on delete cascade,
    artisan_id uuid not null references public.artisans (id) on delete cascade,
    lat        double precision not null,
    lng        double precision not null,
    heading    double precision,
    speed_mps  double precision,
    updated_at timestamptz not null default now()
);

create index if not exists job_locations_updated_idx
    on public.job_locations (updated_at desc);

alter table public.job_locations enable row level security;

-- The job's artisan and its customer can read the fix; admins can too.
drop policy if exists "job_locations_read" on public.job_locations;
create policy "job_locations_read" on public.job_locations
    for select to authenticated
    using (
        public.fixam_is_admin()
        or exists (
            select 1 from public.artisans a
            where a.id = job_locations.artisan_id and a.user_id = auth.uid()
        )
        or exists (
            select 1 from public.jobs j
            where j.id = job_locations.job_id and j.customer_id = auth.uid()
        )
    );

-- Only the artisan who owns the row may write it. Customers never write.
drop policy if exists "job_locations_write" on public.job_locations;
create policy "job_locations_write" on public.job_locations
    for all to authenticated
    using (
        exists (
            select 1 from public.artisans a
            where a.id = job_locations.artisan_id and a.user_id = auth.uid()
        )
    )
    with check (
        exists (
            select 1 from public.artisans a
            where a.id = job_locations.artisan_id and a.user_id = auth.uid()
        )
    );

grant select, insert, update, delete on public.job_locations to authenticated;

-- ---------------------------------------------------------------------------
-- Push: the app calls this every ~15s while the job is live
-- ---------------------------------------------------------------------------

create or replace function public.fixam_push_job_location(
    p_job_id    uuid,
    p_lat       double precision,
    p_lng       double precision,
    p_heading   double precision default null,
    p_speed_mps double precision default null
)
returns public.job_locations
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_uid        uuid := auth.uid();
    v_job        public.jobs;
    v_artisan_id uuid;
    v_row        public.job_locations;
begin
    if v_uid is null then
        raise exception 'not_authenticated' using errcode = '28000';
    end if;

    if p_lat is null or p_lng is null
       or p_lat < -90 or p_lat > 90
       or p_lng < -180 or p_lng > 180 then
        raise exception 'invalid_coordinates' using errcode = '22023';
    end if;

    select * into v_job from public.jobs where id = p_job_id;
    if not found then
        raise exception 'job_not_found' using errcode = 'P0002';
    end if;

    select a.id into v_artisan_id from public.artisans a where a.user_id = v_uid;
    if v_artisan_id is null or v_job.artisan_id is distinct from v_artisan_id then
        raise exception 'forbidden' using errcode = '42501';
    end if;

    -- Nothing to show the customer once the work is done or dropped.
    if v_job.status not in ('accepted', 'en_route', 'arrived', 'in_progress') then
        raise exception 'job_not_active' using errcode = '22023';
    end if;

    insert into public.job_locations (job_id, artisan_id, lat, lng, heading, speed_mps, updated_at)
    values (p_job_id, v_artisan_id, p_lat, p_lng, p_heading, p_speed_mps, now())
    on conflict (job_id) do update
        set lat       = excluded.lat,
            lng       = excluded.lng,
            heading   = excluded.heading,
            speed_mps = excluded.speed_mps,
            updated_at = now(),
            artisan_id = excluded.artisan_id
    returning * into v_row;

    return v_row;
end;
$$;

grant execute on function public.fixam_push_job_location(
    uuid, double precision, double precision, double precision, double precision
) to authenticated;

-- ---------------------------------------------------------------------------
-- Clear the fix the moment a job stops being live
-- ---------------------------------------------------------------------------

create or replace function public.fixam_clear_job_location()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if new.status in ('completed', 'cancelled') then
        delete from public.job_locations where job_id = new.id;
    end if;
    return new;
end;
$$;

drop trigger if exists fixam_clear_job_location_trg on public.jobs;
create trigger fixam_clear_job_location_trg
    after update of status on public.jobs
    for each row execute function public.fixam_clear_job_location();

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

do $$
begin
    if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
        create publication supabase_realtime;
    end if;

    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'job_locations'
    ) then
        alter publication supabase_realtime add table public.job_locations;
    end if;
end $$;

alter table public.job_locations replica identity full;

notify pgrst, 'reload schema';
