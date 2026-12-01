# Live job tracking

Bolt-style live feedback: while a job is live, the artisan's phone publishes its
position and the customer watches the approach, ETA and distance update in real
time.

## The loop

```
artisan phone ──watchPositionAsync──► fixam_push_job_location() ──► job_locations (1 row/job)
                                                                        │
                                                              Realtime │ postgres_changes
                                                                        ▼
                                                      customer: distance, ETA, radar
```

| Piece | File |
| --- | --- |
| Artisan broadcaster | `features/jobs/use-share-location.ts` |
| Customer subscriber + ETA | `features/jobs/use-live-tracking.ts` |
| Geo maths, RPCs, channel | `features/jobs/tracking.ts` |
| Bolt-style card | `features/jobs/components/live.track.tsx` |
| Artisan status strip | `features/jobs/components/share.location.tsx` |
| Home card ETA | `features/home/components/ActiveJobCard.tsx` |

## Database

Migration `20261130001300_fixam_job_tracking.sql` (applied as `fixam_job_tracking`):

- `public.job_locations` — `job_id` (PK), `artisan_id`, `lat`, `lng?`, `speed_mps?`, `updated_at`. One row per job: latest fix only, no history.
- `fixam_push_job_location(job_id, lat, lng, heading?, speed?)` — security definer. Rejects anonymous callers, non-owners, and jobs that are not `accepted | en_route | arrived | in_progress`.
- Trigger `fixam_clear_job_location_trg` deletes the row the moment a job is completed or cancelled, so the customer's screen stops showing a dot that no longer means anything.
- RLS: the job's artisan and its customer can read the row; only the owning artisan can write.
- Realtime publication includes `job_locations` — subscribers receive updates through their own RLS.

Migration `20261130001400_fixam_job_pin.sql` (applied as `fixam_job_pin`):

- `fixam_pin_job_location(job_id, lat, lng)` — lets the customer attach the job-site pin to their own job. `jobs-create` does not take coordinates, so the app pins immediately afterwards.

## Client behaviour

**Artisan.** Opening a job in `accepted / en_route / arrived / in_progress`
starts `useShareLocation`, which asks for foreground location once and then
pushes a fix at most every ~12s (or after 25m of movement). The strip on the job
screen tells them plainly whether the customer can see them — denied permission,
no connection, and preview builds each get their own message instead of failing
silently.

**Customer.** `useLiveTracking` reads the last fix once, then follows the
Realtime channel. Distance is straight-line (haversine) to the job pin; ETA uses
the reported speed when it is above walking pace, otherwise a 24 km/h city
assumption, with the job's own `eta_mins` as the last resort. The card shows
`LIVE` plus "updated Ns ago"; past 75s it flips to amber and says the position
may be behind.

**Preview builds.** With no Supabase keys the hook animates a plausible
1.4 km approach on a 1s tick and the card is labelled `DEMO MOVEMENT`. Nothing
is written anywhere; it exists so the screen can be reviewed without a device.

## Privacy and limits

- Foreground only. If the artisan backgrounds the app, updates stop and the
  customer's card goes stale (and says so). Background tracking would need
  `isAndroidBackgroundLocationEnabled` plus an App Store justification; it is
  deliberately off.
- Only the job's own artisan and customer can read a fix. Admins can too, for
  disputes.
- Rows are deleted at completion/cancel; there is no location history to leak.
- No map tiles or maps SDK are used — the radar is drawn from the two
  coordinates, which keeps the feature working on web and without an API key.

## Before this ships in a store build

1. `expo-location` is a native module: the next `eas build` is required. The
   config plugin in `app.config.ts` supplies the when-in-use permission copy.
2. Check the 15s cadence against battery on a low-end Android device.
3. The customer flow needs the job pin to be meaningful — if a customer declines
   location, the card still shows the artisan moving but no distance/ETA.
