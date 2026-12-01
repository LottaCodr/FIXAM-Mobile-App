import type { Job } from "@/features/jobs/types";
import { isTracking, pushJobLocation } from "@/features/jobs/tracking";
import { isBackendConfigured } from "@/lib/env";
import { logger } from "@/lib/logger";
import * as Location from "expo-location";
import { useEffect, useState } from "react";

export type ShareState = "idle" | "requesting" | "sharing" | "denied" | "error" | "unavailable";

const MIN_INTERVAL_MS = 12_000;
const MIN_DISTANCE_M = 25;

/**
 * Artisan-side broadcaster. While a job they own is live, their phone pushes a
 * fix every ~15s (or every 25m, whichever comes first) so the customer's screen
 * behaves like a ride-hailing app.
 *
 * Foreground only: if the artisan closes the app, updates stop. The customer
 * screen says so rather than pretending the dot is current.
 */
export function useShareLocation(job: Job | undefined, enabled = true) {
    const [state, setState] = useState<ShareState>("idle");
    const [lastSentAt, setLastSentAt] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const active = Boolean(job && enabled && isTracking(job));

    useEffect(() => {
        if (!job || !active) {
            setState("idle");
            return;
        }
        if (!isBackendConfigured()) {
            setState("unavailable");
            return;
        }

        let cancelled = false;
        let subscription: Location.LocationSubscription | null = null;
        let lastSent = 0;

        const start = async () => {
            try {
                setState("requesting");
                const permission = await Location.requestForegroundPermissionsAsync();
                if (!permission.granted) {
                    if (!cancelled) setState("denied");
                    return;
                }

                subscription = await Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.Balanced,
                        timeInterval: MIN_INTERVAL_MS,
                        distanceInterval: MIN_DISTANCE_M,
                    },
                    (position) => {
                        if (cancelled) return;
                        const now = Date.now();
                        if (now - lastSent < MIN_INTERVAL_MS - 2000) return;
                        lastSent = now;

                        void pushJobLocation(String(job.id), {
                            lat: position.coords.latitude,
                            lng: position.coords.longitude,
                            heading: position.coords.heading ?? undefined,
                            speedMps: position.coords.speed ?? undefined,
                        })
                            .then(() => {
                                if (cancelled) return;
                                setState("sharing");
                                setLastSentAt(new Date().toISOString());
                                setError(null);
                            })
                            .catch((pushError) => {
                                logger.warn("[tracking] location push failed", {
                                    error: logger.describe(pushError),
                                });
                                if (!cancelled) setState("error");
                            });
                    },
                );

                if (!cancelled) setState("sharing");
            } catch (startError) {
                logger.warn("[tracking] could not start location updates", {
                    error: logger.describe(startError),
                });
                if (!cancelled) {
                    setState("error");
                    setError("Location services are unavailable on this device.");
                }
            }
        };

        void start();

        return () => {
            cancelled = true;
            subscription?.remove();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [job?.id, active]);

    return { state, lastSentAt, error, active };
}
