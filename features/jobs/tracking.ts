import type { Job, JobStatus } from "@/features/jobs/types";
import { isBackendConfigured } from "@/lib/env";
import { logger } from "@/lib/logger";
import { getSupabase } from "@/lib/supabase";

/**
 * Live job tracking — one shared row per job, updated by the artisan's phone
 * and streamed to the customer over Realtime.
 */

export type LatLng = { lat: number; lng: number };

export type LiveFix = LatLng & {
    heading?: number;
    speedMps?: number;
    updatedAt: string;
};

export const TRACKING_STATUSES: JobStatus[] = ["accepted", "en_route", "arrived", "in_progress"];

export function isTracking(job: Job | undefined | null): boolean {
    return Boolean(job && TRACKING_STATUSES.includes(job.status));
}

const EARTH_RADIUS_M = 6371000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Straight-line distance in metres. */
export function haversineMeters(a: LatLng, b: LatLng): number {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h =
        Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing from `from` to `to`, 0° = north. */
export function bearingDegrees(from: LatLng, to: LatLng): number {
    const lat1 = toRad(from.lat);
    const lat2 = toRad(to.lat);
    const dLng = toRad(to.lng - from.lng);
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return (Math.atan2(y, x) * 180) / Math.PI;
}

export function formatDistance(meters: number): string {
    if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
    return `${(meters / 1000).toFixed(1)} km`;
}

/** Assumes ~24 km/h city speed until the phone reports something better. */
const DEFAULT_SPEED_MPS = 6.7;

export function estimateEtaMins(meters: number, speedMps?: number | null): number {
    const speed = speedMps && speedMps > 1.5 ? speedMps : DEFAULT_SPEED_MPS;
    return Math.max(1, Math.round(meters / speed / 60));
}

export function destinationOf(job: Job): LatLng | null {
    if (typeof job.lat === "number" && typeof job.lng === "number") {
        return { lat: job.lat, lng: job.lng };
    }
    return null;
}

type Row = Record<string, unknown>;

function mapFix(row: Row): LiveFix {
    return {
        lat: Number(row.lat),
        lng: Number(row.lng),
        heading: row.heading != null ? Number(row.heading) : undefined,
        speedMps: row.speed_mps != null ? Number(row.speed_mps) : undefined,
        updatedAt: String(row.updated_at ?? new Date().toISOString()),
    };
}

export async function fetchJobLocation(jobId: string): Promise<LiveFix | null> {
    if (!isBackendConfigured()) return null;
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase
        .from("job_locations")
        .select("lat, lng, heading, speed_mps, updated_at")
        .eq("job_id", jobId)
        .maybeSingle();
    if (error) throw error;
    return data ? mapFix(data as Row) : null;
}

/**
 * Attaches the job-site pin to a job the caller owns. Called straight after
 * `jobs-create`, which does not take coordinates.
 */
export async function pinJobLocation(
    jobId: string,
    coords: { lat: number; lng: number },
): Promise<void> {
    if (!isBackendConfigured()) return;
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.rpc("fixam_pin_job_location", {
        p_job_id: jobId,
        p_lat: coords.lat,
        p_lng: coords.lng,
    });
    if (error) throw error;
}

export async function pushJobLocation(
    jobId: string,
    fix: { lat: number; lng: number; heading?: number; speedMps?: number },
): Promise<void> {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.rpc("fixam_push_job_location", {
        p_job_id: jobId,
        p_lat: fix.lat,
        p_lng: fix.lng,
        p_heading: fix.heading ?? null,
        p_speed_mps: fix.speedMps ?? null,
    });
    if (error) throw error;
}

/**
 * Subscribes to the job's fix. `onFix(null)` fires when the row is removed,
 * which is what happens the moment a job is completed or cancelled.
 */
export function subscribeJobLocation(
    jobId: string,
    onFix: (fix: LiveFix | null) => void,
): () => void {
    if (!isBackendConfigured()) return () => {};
    const supabase = getSupabase();
    if (!supabase) return () => {};

    const channel = supabase
        .channel(`fixam-location-${jobId}`)
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "job_locations",
                filter: `job_id=eq.${jobId}`,
            },
            (payload) => {
                if (payload.eventType === "DELETE") {
                    onFix(null);
                    return;
                }
                if (payload.new && typeof payload.new === "object") {
                    onFix(mapFix(payload.new as Row));
                }
            },
        )
        .subscribe((status) => {
            if (status === "CHANNEL_ERROR") {
                logger.warn("[tracking] realtime channel error", { jobId });
            }
        });

    return () => {
        void supabase.removeChannel(channel);
    };
}
