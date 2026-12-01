-- ===========================================================================
-- FixAm — 0014 Job-site pin
--
-- The customer can drop the job's own coordinates when they raise the request
-- (device location). That pin is what makes the live-tracking ETA meaningful:
-- without it the app can show where the artisan is, but not how far away the
-- destination is.
--
-- jobs-create already inserts the row; this RPC lets the owner attach the pin
-- immediately afterwards without opening a write path on `jobs`.
-- ===========================================================================

create or replace function public.fixam_pin_job_location(
    p_job_id uuid,
    p_lat    double precision,
    p_lng    double precision
)
returns public.jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_uid uuid := auth.uid();
    v_job public.jobs;
begin
    if v_uid is null then
        raise exception 'not_authenticated' using errcode = '28000';
    end if;

    if p_lat is null or p_lng is null
       or p_lat < -90 or p_lat > 90
       or p_lng < -180 or p_lng > 180 then
        raise exception 'invalid_coordinates' using errcode = '22023';
    end if;

    update public.jobs
       set lat = p_lat,
           lng = p_lng
     where id = p_job_id
       and customer_id = v_uid
    returning * into v_job;

    if not found then
        raise exception 'forbidden' using errcode = '42501';
    end if;

    return v_job;
end;
$$;

grant execute on function public.fixam_pin_job_location(uuid, double precision, double precision)
    to authenticated;

notify pgrst, 'reload schema';
