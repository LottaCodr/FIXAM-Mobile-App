import type { Job } from "@/features/jobs/types";
import {
    bearingDegrees,
    destinationOf,
    estimateEtaMins,
    fetchJobLocation,
    haversineMeters,
    isTracking,
    subscribeJobLocation,
    type LatLng,
    type LiveFix,
} from "@/features/jobs/tracking";
import { isBackendConfigured } from "@/lib/env";
import { logger } from "@/lib/logger";
import { useEffect, useRef, useState } from "react";

/** Lekki Phase 1 — only used when a mock job carries no coordinates. */
const DEMO_FALLBACK: LatLng = { lat: 6.4443, lng: 3.4742 };

const DEMO_START_METERS = 1400;
const DEMO_STEP_METERS = 18; // ~1.3 minutes from start to door at 1s ticks

function destinationFor(job: Job): LatLng {
    return destinationOf(job) ?? DEMO_FALLBACK;
}

/** Point `meters` away from `origin` on the given bearing. */
function offsetPoint(origin: LatLng, meters: number, bearing: number): LatLng {
    const R = 6371000;
    const angular = meters / R;
    const bearingRad = (bearing * Math.PI) / 180;
    const lat1 = (origin.lat * Math.PI) / 180;
    const lng1 = (origin.lng * Math.PI) / 180;

    const lat2 = Math.asin(
        Math.sin(lat1) * Math.cos(angular) +
            Math.cos(lat1) * Math.sin(angular) * Math.cos(bearingRad),
    );
    const lng2 =
        lng1 +
        Math.atan2(
            Math.sin(bearingRad) * Math.sin(angular) * Math.cos(lat1),
            Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
        );

    return { lat: (lat2 * 180) / Math.PI, lng: (lng2 * 180) / Math.PI };
}

export type TrackingResult = {
    fix: LiveFix | null;
    destination: LatLng | null;
    distanceMeters: number | null;
    etaMins: number | null;
    /** Seconds since the last fix — drives the "updated 6s ago" label. */
    ageSeconds: number | null;
    stale: boolean;
    active: boolean;
    demo: boolean;
};

/**
 * Customer-side view of an artisan's live position.
 *
 * Real builds read `job_locations` once and then follow it over Realtime.
 * Preview builds (no Supabase keys) animate a plausible approach so the screen
 * can still be reviewed end to end — clearly marked as demo in the UI.
 */
export function useLiveTracking(job: Job | undefined): TrackingResult {
    const [fix, setFix] = useState<LiveFix | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const demoRef = useRef<number | null>(null);

    const active = isTracking(job);
    const demo = !isBackendConfigured();
    const destination = job ? destinationFor(job) : null;

    // One ticker for the freshness label and the demo movement.
    useEffect(() => {
        if (!active) return;
        const id = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(id);
    }, [active]);

    useEffect(() => {
        if (!job || !active || !demo) return;

        const target = destinationFor(job);
        const origin = offsetPoint(target, DEMO_START_METERS, 210);
        let travelled = 0;

        const emit = () => {
            const t = Math.min(1, travelled / DEMO_START_METERS);
            const point = {
                lat: origin.lat + (target.lat - origin.lat) * t,
                lng: origin.lng + (target.lng - origin.lng) * t,
            };
            setFix({
                ...point,
                heading: bearingDegrees(point, target),
                speedMps: DEMO_STEP_METERS,
                updatedAt: new Date().toISOString(),
            });
        };

        emit();
        demoRef.current = setInterval(() => {
            travelled = Math.min(DEMO_START_METERS, travelled + DEMO_STEP_METERS);
            emit();
            if (travelled >= DEMO_START_METERS && demoRef.current) {
                clearInterval(demoRef.current);
                demoRef.current = null;
            }
        }, 1000) as unknown as number;

        return () => {
            if (demoRef.current) clearInterval(demoRef.current);
            demoRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [job?.id, active, demo]);

    useEffect(() => {
        if (!job || !active || demo) return;
        let cancelled = false;

        void fetchJobLocation(job.id)
            .then((initial) => {
                if (!cancelled && initial) setFix(initial);
            })
            .catch((error) => {
                logger.warn("[tracking] could not load the last fix", {
                    error: logger.describe(error),
                });
            });

        const unsubscribe = subscribeJobLocation(job.id, (next) => {
            if (!cancelled) setFix(next);
        });

        return () => {
            cancelled = true;
            unsubscribe();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [job?.id, active, demo]);

    const distanceMeters = fix && destination ? haversineMeters(fix, destination) : null;
    const etaMins =
        distanceMeters != null ? estimateEtaMins(distanceMeters, fix?.speedMps) : null;
    const ageSeconds = fix
        ? Math.max(0, Math.round((now - new Date(fix.updatedAt).getTime()) / 1000))
        : null;

    return {
        fix,
        destination,
        distanceMeters,
        etaMins,
        ageSeconds,
        stale: ageSeconds != null && ageSeconds > 75,
        active,
        demo,
    };
}
