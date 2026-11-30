import { getArtisan } from "@/data/mock";
import type { Artisan } from "@/features/artisans/types";
import { useArtisanStore } from "@/store/artisan.store";
import { useCallback, useEffect } from "react";

/**
 * Artisan lookup that works in both modes:
 *  - DB mode: artisans are loaded from Postgres (ids are UUIDs), so the mock
 *    table cannot resolve job/chat references.
 *  - Mock mode: falls back to the bundled demo catalogue.
 */
export function resolveArtisan(
    id: string | undefined,
    catalogue: Artisan[],
): Artisan | undefined {
    if (!id) return undefined;
    return catalogue.find((a) => a.id === id) ?? getArtisan(id);
}

/**
 * Stable lookup function for use inside renderItem callbacks.
 * Bootstraps the catalogue on first use so deep links (job → profile) resolve
 * before the list screen has ever been opened.
 */
export function useArtisanLookup() {
    const all = useArtisanStore((s) => s.allArtisans);
    const filtered = useArtisanStore((s) => s.artisans);
    const ensureLoaded = useArtisanStore((s) => s.ensureArtisansLoaded);

    useEffect(() => {
        if (!all.length) void ensureLoaded();
    }, [all.length, ensureLoaded]);

    return useCallback(
        (id?: string) => resolveArtisan(id, all.length ? all : filtered),
        [all, filtered],
    );
}

/** Single artisan for component-level reads. */
export function useArtisan(id?: string) {
    const lookup = useArtisanLookup();
    return lookup(id);
}
