# Artisan self-registration & workspace

A signed-in FixAm user can register themselves as an artisan, complete a public
profile, upload an ID, submit for verification, and then run their work from the
app — no operator has to touch the database to get them live.

## What the artisan sees

| Screen | Route | What it does |
| --- | --- | --- |
| Become an artisan | `/artisan-workspace/become` | Explains the deal (verification, escrow payouts, bookings), lists what to have ready, starts the wizard. |
| Application wizard | `/artisan-workspace/apply` | Five steps: **Trade → Profile → Coverage → Identity → Review**. Validation is per step, so "Continue" only unlocks when that step is complete. |
| Quick registration | `/artisan-workspace/quick` | Express lane: **trade, name, area**. Phone/OTP inline if the person is not signed in yet. Creates a live profile immediately; everything else is added later. |
| Workspace | `/artisan-workspace` | Verification status, availability toggle, earnings (available / in escrow / jobs done), profile strength, quick actions, recent jobs. |
| Edit profile | `/artisan-workspace/edit` | Name, skill, about, price band, area, phone, radius, working days, languages, avatar, and "visible to customers". |
| Job requests | `/artisan-workspace/requests` | Accept / decline new requests, then walk the job forward: on my way → arrived → start work → complete. |
| Portfolio | `/artisan-workspace/portfolio` | Up to 12 public photos of finished work, with upload and remove. Reached from the workspace and from Edit profile. |

Entry point for customers who want to earn: **Profile → Earn with FixAm → Artisan workspace**.

## Two ways in

1. **Quick registration (default).** `/artisan-workspace/quick` asks for trade,
   name and area, and creates the artisan row through the same
   `fixam_register_artisan` RPC. Price band defaults to ₦5,000–₦25,000, radius
   to 10 km, and skill to the trade name. The profile is live and bookable
   immediately, but carries no verified badge until an ID is submitted.
   Someone who is not on FixAm at all can register here without visiting the
   login screen first — the phone/OTP step is inside the screen.
2. **Full application.** `/artisan-workspace/apply` walks Trade → Profile →
   Coverage → Identity → Review, ending with an ID photo and an immediate
   verification submission.

Both paths hit the same RPC and the same guard rules; the express path simply
leaves optional fields at defaults instead of asking for them.

Where it is advertised: Home (`EarnCard`, hidden once a profile is loaded),
Profile → **Earn with FixAm → Register as an artisan**, the "Become an artisan"
pitch screen, and the empty state of the artisan workspace.

## The database contract

Migration: `supabase/migrations/20261130001200_fixam_artisan_self_service.sql`
(applied to `voixaupwvfvsjrlzanpe` as `fixam_artisan_self_service`).

New `artisans` columns: `phone`, `id_type`, `id_last4`, `verification_note`,
`verification_submitted_at`, `verification_reviewed_at`, `available_days[]`,
`languages[]`, `work_radius_km`, `is_active`, `onboarded_at`.

New table `artisan_documents` — private pointers into the `kyc` storage bucket
(`id`, `certificate`, `portfolio`). Owner-scoped under RLS; admins can read.

### RPCs (the only supported write paths for trust state)

| Function | Who can call it | Effect |
| --- | --- | --- |
| `fixam_register_artisan(...)` | signed-in user | Inserts the artisan row **and** promotes `profiles.role → 'artisan'` in one transaction. Raises `already_registered` on a second attempt. |
| `fixam_submit_artisan_verification(note)` | owning artisan | `unsubmitted`/`rejected` → `pending`. Refuses when skill, area or price band is empty, or when no `id` document exists. |
| `fixam_decide_artisan_verification(artisan_id, status, note)` | service role or admin | Sets `verified` / `rejected`, stamps `verification_reviewed_at`, keeps `verified` in sync. |

`profiles.role` and `artisans.verification_status` are frozen by
`fixam_profiles_guard()` / `fixam_artisans_guard()` for ordinary clients, which
is why registration and review go through security-definer functions. An artisan
can never mark themselves verified, and can never repoint a profile at another
user.

## Operator runbook — reviewing an application

```sql
-- queue
select a.id, a.name, a.skill, a.category_id, a.location_label, a.phone,
       a.verification_submitted_at, p.email, p.full_name
from public.artisans a
left join public.profiles p on p.id = a.user_id
where a.verification_status = 'pending'
order by a.verification_submitted_at asc;

-- the submitted documents (paths are in the private `kyc` bucket)
select kind, storage_path, created_at
from public.artisan_documents
where artisan_id = '<artisan-id>'
order by created_at desc;

-- decision
select public.fixam_decide_artisan_verification('<artisan-id>', 'verified', 'ID matched');
select public.fixam_decide_artisan_verification('<artisan-id>', 'rejected', 'Photo unreadable — resubmit');
```

Reading a `kyc` object needs a service-role client (the bucket is owner-only):

```ts
const { data } = await supabase.storage.from("kyc").createSignedUrl(storagePath, 60);
```

## Storage layout

| Artefact | Bucket | Path | Visibility |
| --- | --- | --- | --- |
| ID / certificates | `kyc` | `<uid>/<kind>-<timestamp>.<ext>` | owner + service role only |
| Avatar | `avatars` | `<uid>/artisan-avatar-<timestamp>.<ext>` | public |
| Portfolio | `portfolio` | `<artisan-id>/<timestamp>.<ext>` | public |

## Gating rules already enforced server-side

- Only `is_active = true` artisans appear in the public catalogue (the owner and
  admins can still read a hidden profile).
- Verification, rating, review count, jobs done, ownership and payout-account
  names cannot be changed by a client `UPDATE`.
- Job state moves only through `jobs-transition` (accept → en route → arrived →
  in progress → completed), and only the job's artisan or customer can drive it.

## Not done yet (deliberately)

- **No admin console.** Reviews run through SQL today; the RPC exists so a
  console can be added without touching the database.
- **No SMS/OTP delivery.** Registration still depends on the auth provider; the
  app degrades to demo mode without Supabase keys, with a visible banner.
- **No trade-change flow.** Changing `category_id` after registration should
  trigger a fresh review; today it is blocked from the edit screen and handled
  by support.
- **No background check.** Verification is an ID match plus a human look at the
  profile — the same bar as the deck describes, not a police clearance.

## Testing checklist

1. Sign in as a fresh number on a build with Supabase keys.
2. Profile → Artisan workspace → **Become an artisan** → complete all five steps.
3. Confirm `artisans` has one row for the user and `profiles.role = 'artisan'`.
4. Confirm the current status is **Under review** after tapping *Submit for review*
   (it needs the ID photo uploaded first — the RPC refuses otherwise).
5. Confirm the artisan is hidden from the customer catalogue while
   `verification_status = 'pending'` and `is_active` was left on (they are
   listed, but without the verified badge).
6. As an operator, run `fixam_decide_artisan_verification(..., 'verified')` and
   confirm the badge and the "Verified artisan" banner appear after refresh.
7. Take a job as a customer, then accept and complete it from
   `/artisan-workspace/requests`; confirm the payout figure on the workspace.
