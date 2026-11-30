-- ===========================================================================
-- FixAm — 0003 Row Level Security
--
-- Reading:
--   catalog (categories/artisans/portfolio/reviews)  -> public
--   own jobs, payments, wallet, notifications, chat  -> participants
-- Writing:
--   profiles/addresses/saved/chat/reviews            -> owner only (guarded)
--   jobs, payments, payouts, referrals, webhooks     -> service_role only
--     (all of these are mutated by Edge Functions after server-side validation)
-- ===========================================================================

alter table public.platform_settings      enable row level security;
alter table public.categories             enable row level security;
alter table public.profiles               enable row level security;
alter table public.addresses              enable row level security;
alter table public.artisans                enable row level security;
alter table public.artisan_portfolio       enable row level security;
alter table public.saved_artisans          enable row level security;
alter table public.jobs                    enable row level security;
alter table public.job_events              enable row level security;
alter table public.reviews                 enable row level security;
alter table public.payments                enable row level security;
alter table public.payouts                 enable row level security;
alter table public.saved_payment_methods   enable row level security;
alter table public.wallets                 enable row level security;
alter table public.wallet_ledger           enable row level security;
alter table public.referrals               enable row level security;
alter table public.webhook_events          enable row level security;
alter table public.conversations           enable row level security;
alter table public.messages                enable row level security;
alter table public.notifications           enable row level security;

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
drop policy if exists "categories_read" on public.categories;
create policy "categories_read" on public.categories
  for select to anon, authenticated using (true);

drop policy if exists "categories_admin_write" on public.categories;
create policy "categories_admin_write" on public.categories
  for all to authenticated using (public.fixam_is_admin()) with check (public.fixam_is_admin());

drop policy if exists "artisans_read" on public.artisans;
create policy "artisans_read" on public.artisans
  for select to anon, authenticated using (true);

drop policy if exists "artisans_self_insert" on public.artisans;
create policy "artisans_self_insert" on public.artisans
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "artisans_self_update" on public.artisans;
create policy "artisans_self_update" on public.artisans
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "artisans_self_delete" on public.artisans;
create policy "artisans_self_delete" on public.artisans
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "portfolio_read" on public.artisan_portfolio;
create policy "portfolio_read" on public.artisan_portfolio
  for select to anon, authenticated using (true);

drop policy if exists "portfolio_owner_write" on public.artisan_portfolio;
create policy "portfolio_owner_write" on public.artisan_portfolio
  for all to authenticated
  using (exists (select 1 from public.artisans a where a.id = artisan_id and a.user_id = auth.uid()))
  with check (exists (select 1 from public.artisans a where a.id = artisan_id and a.user_id = auth.uid()));

drop policy if exists "reviews_read" on public.reviews;
create policy "reviews_read" on public.reviews
  for select to anon, authenticated using (true);

drop policy if exists "reviews_insert_own_job" on public.reviews;
create policy "reviews_insert_own_job" on public.reviews
  for insert to authenticated
  with check (customer_id = auth.uid() and job_id is not null);

drop policy if exists "reviews_update_own" on public.reviews;
create policy "reviews_update_own" on public.reviews
  for update to authenticated
  using (customer_id = auth.uid()) with check (customer_id = auth.uid());

drop policy if exists "reviews_delete_own" on public.reviews;
create policy "reviews_delete_own" on public.reviews
  for delete to authenticated using (customer_id = auth.uid());

drop policy if exists "settings_read" on public.platform_settings;
create policy "settings_read" on public.platform_settings
  for select to authenticated using (true);

drop policy if exists "settings_admin_write" on public.platform_settings;
create policy "settings_admin_write" on public.platform_settings
  for update to authenticated
  using (public.fixam_is_admin()) with check (public.fixam_is_admin());

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
drop policy if exists "profiles_self_read" on public.profiles;
create policy "profiles_self_read" on public.profiles
  for select to authenticated
  using (auth.uid() = id or public.fixam_is_admin());

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update" on public.profiles
  for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- Addresses / saved data
-- ---------------------------------------------------------------------------
drop policy if exists "addresses_own" on public.addresses;
create policy "addresses_own" on public.addresses
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "saved_own" on public.saved_artisans;
create policy "saved_own" on public.saved_artisans
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "saved_pm_own" on public.saved_payment_methods;
create policy "saved_pm_own" on public.saved_payment_methods
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Jobs (read-only for clients)
-- ---------------------------------------------------------------------------
drop policy if exists "jobs_customer_read" on public.jobs;
create policy "jobs_participants_read" on public.jobs
  for select to authenticated
  using (
    customer_id = auth.uid()
    or exists (select 1 from public.artisans a where a.id = jobs.artisan_id and a.user_id = auth.uid())
    or public.fixam_is_admin()
  );

drop policy if exists "job_events_read" on public.job_events;
create policy "job_events_read" on public.job_events
  for select to authenticated
  using (
    exists (
      select 1 from public.jobs j
      where j.id = job_events.job_id
        and (
          j.customer_id = auth.uid()
          or exists (select 1 from public.artisans a where a.id = j.artisan_id and a.user_id = auth.uid())
        )
    )
    or public.fixam_is_admin()
  );

-- ---------------------------------------------------------------------------
-- Money (read-only for clients)
-- ---------------------------------------------------------------------------
drop policy if exists "payments_own" on public.payments;
create policy "payments_own" on public.payments
  for select to authenticated
  using (user_id = auth.uid() or public.fixam_is_admin());

drop policy if exists "payouts_artisan" on public.payouts;
create policy "payouts_artisan" on public.payouts
  for select to authenticated
  using (
    exists (select 1 from public.artisans a where a.id = payouts.artisan_id and a.user_id = auth.uid())
    or public.fixam_is_admin()
  );

drop policy if exists "wallets_own" on public.wallets;
create policy "wallets_own" on public.wallets
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "ledger_own" on public.wallet_ledger;
create policy "ledger_own" on public.wallet_ledger
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "referrals_own" on public.referrals;
create policy "referrals_own" on public.referrals
  for select to authenticated
  using (referrer_id = auth.uid() or referee_id = auth.uid() or public.fixam_is_admin());

-- ---------------------------------------------------------------------------
-- Chat
-- ---------------------------------------------------------------------------
drop policy if exists "conversations_participants" on public.conversations;
create policy "conversations_read" on public.conversations
  for select to authenticated
  using (
    customer_id = auth.uid()
    or exists (select 1 from public.artisans a where a.id = conversations.artisan_id and a.user_id = auth.uid())
  );

drop policy if exists "conversations_customer_insert" on public.conversations;
create policy "conversations_customer_insert" on public.conversations
  for insert to authenticated with check (customer_id = auth.uid());

drop policy if exists "conversations_participants_update" on public.conversations;
create policy "conversations_participants_update" on public.conversations
  for update to authenticated
  using (
    customer_id = auth.uid()
    or exists (select 1 from public.artisans a where a.id = conversations.artisan_id and a.user_id = auth.uid())
  )
  with check (
    customer_id = auth.uid()
    or exists (select 1 from public.artisans a where a.id = conversations.artisan_id and a.user_id = auth.uid())
  );

drop policy if exists "conversations_participants_delete" on public.conversations;
create policy "conversations_participants_delete" on public.conversations
  for delete to authenticated
  using (
    customer_id = auth.uid()
    or exists (select 1 from public.artisans a where a.id = conversations.artisan_id and a.user_id = auth.uid())
  );

drop policy if exists "messages_participants" on public.messages;
create policy "messages_participants_read" on public.messages
  for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (
          c.customer_id = auth.uid()
          or exists (select 1 from public.artisans a where a.id = c.artisan_id and a.user_id = auth.uid())
        )
    )
  );

drop policy if exists "messages_send" on public.messages;
create policy "messages_send" on public.messages
  for insert to authenticated with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (
          c.customer_id = auth.uid()
          or exists (select 1 from public.artisans a where a.id = c.artisan_id and a.user_id = auth.uid())
        )
    )
  );

drop policy if exists "messages_read_update" on public.messages;
create policy "messages_read_update" on public.messages
  for update to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (
          c.customer_id = auth.uid()
          or exists (select 1 from public.artisans a where a.id = c.artisan_id and a.user_id = auth.uid())
        )
    )
  )
  with check (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (
          c.customer_id = auth.uid()
          or exists (select 1 from public.artisans a where a.id = c.artisan_id and a.user_id = auth.uid())
        )
    )
  );

drop policy if exists "messages_delete_own" on public.messages;
create policy "messages_delete_own" on public.messages
  for delete to authenticated using (sender_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
drop policy if exists "notifications_own" on public.notifications;
create policy "notifications_read" on public.notifications
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "notifications_update" on public.notifications;
create policy "notifications_update" on public.notifications
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "notifications_delete" on public.notifications;
create policy "notifications_delete" on public.notifications
  for delete to authenticated using (user_id = auth.uid());

-- webhook_events: intentionally no policies -> service role only.

-- ---------------------------------------------------------------------------
-- Explicit grants (Supabase default privileges already cover most of this;
-- being explicit keeps the contract visible and survives project settings drift)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select on public.categories, public.artisans, public.artisan_portfolio, public.reviews
  to anon, authenticated;

grant select, insert, update, delete on
  public.profiles, public.addresses, public.artisans, public.artisan_portfolio,
  public.saved_artisans, public.reviews, public.saved_payment_methods,
  public.conversations, public.messages, public.notifications
  to authenticated;

grant select on
  public.jobs, public.job_events, public.payments, public.payouts,
  public.wallets, public.wallet_ledger, public.referrals, public.platform_settings
  to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on sequence public.job_ref_seq to authenticated, service_role;

revoke all on public.webhook_events from anon, authenticated;
