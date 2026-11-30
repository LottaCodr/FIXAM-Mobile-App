import { ARTISANS } from "@/data/mock";
import {
    listArtisans,
    listSavedArtisanIds,
    saveArtisan,
    unsaveArtisan,
} from "@/features/artisans/services";
import type { Artisan } from "@/features/artisans/types";
import { isBackendConfigured } from "@/lib/env";
import { create } from "zustand";

export type SortKey = "distance" | "rating" | "price";

type Filters = {
    maxDistance?: number;
    minRating?: number;
    verifiedOnly?: boolean;
    sort: SortKey;
};

type ArtisanStore = {
    /** Filtered view rendered by the list screens. */
    artisans: Artisan[];
    /** Unfiltered catalogue, used to resolve job/chat/notification references. */
    allArtisans: Artisan[];
    filters: Filters;
    loading: boolean;
    savedIds: string[];

    setFilters: (filters: Partial<Filters>) => void;
    resetFilters: () => void;
    fetchArtisans: (categoryId?: string, query?: string) => Promise<void>;
    ensureArtisansLoaded: () => Promise<void>;
    loadSaved: () => Promise<void>;
    toggleSaved: (id: string) => void;
    isSaved: (id: string) => boolean;
};

const DEFAULT_FILTERS: Filters = { sort: "distance" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function applyFilters(list: Artisan[], filters: Filters) {
    let next = [...list];
    if (filters.maxDistance) {
        next = next.filter((a) => a.distance <= filters.maxDistance!);
    }
    if (filters.minRating) {
        next = next.filter((a) => a.rating >= filters.minRating!);
    }
    if (filters.verifiedOnly) {
        next = next.filter((a) => a.verified);
    }
    next.sort((a, b) => {
        if (filters.sort === "rating") return b.rating - a.rating;
        if (filters.sort === "price") return a.price - b.price;
        return a.distance - b.distance;
    });
    return next;
}

export const useArtisanStore = create<ArtisanStore>((set, get) => ({
    artisans: [],
    allArtisans: [],
    filters: DEFAULT_FILTERS,
    loading: true,
    savedIds: [],

    setFilters: (filters) =>
        set((state) => {
            const next = { ...state.filters, ...filters };
            return {
                filters: next,
                artisans: applyFilters(state.allArtisans, next),
            };
        }),

    resetFilters: () =>
        set((state) => ({
            filters: DEFAULT_FILTERS,
            artisans: applyFilters(state.allArtisans, DEFAULT_FILTERS),
        })),

    /** One fetch of the whole catalogue (12 rows now), reused for lookups. */
    ensureArtisansLoaded: async () => {
        if (get().allArtisans.length) return;
        const fetched = await listArtisans();
        const all = fetched.length ? fetched : ARTISANS;
        set({
            allArtisans: all,
            artisans: applyFilters(all, get().filters),
            loading: false,
        });
    },

    fetchArtisans: async (categoryId, query) => {
        set({ loading: true });
        let all = get().allArtisans;
        if (!all.length) {
            const fetched = await listArtisans();
            all = fetched.length ? fetched : ARTISANS;
            set({ allArtisans: all });
        }

        const inCategory = categoryId
            ? all.filter((a) => a.categoryId === categoryId)
            : all;
        const q = query?.trim().toLowerCase() ?? "";
        const searched = q
            ? inCategory.filter(
                  (a) =>
                      a.name.toLowerCase().includes(q) ||
                      a.skill.toLowerCase().includes(q) ||
                      a.categoryId.includes(q) ||
                      a.location.toLowerCase().includes(q),
              )
            : inCategory;

        set({
            artisans: applyFilters(searched, get().filters),
            loading: false,
        });
    },

    loadSaved: async () => {
        if (!isBackendConfigured()) return;
        try {
            const ids = await listSavedArtisanIds();
            set({ savedIds: ids });
        } catch (error) {
            console.warn("Could not load saved artisans", error);
        }
    },

    toggleSaved: (id) => {
        const isSaved = get().savedIds.includes(id);
        set((state) => ({
            savedIds: isSaved
                ? state.savedIds.filter((x) => x !== id)
                : [...state.savedIds, id],
        }));
        // Only sync real DB rows; demo ids ("a1") do not exist server-side.
        if (isBackendConfigured() && UUID_RE.test(id)) {
            const run = isSaved ? unsaveArtisan(id) : saveArtisan(id);
            void run.catch((error) => {
                console.warn("Could not sync saved artisan", error);
                set((state) => ({
                    savedIds: isSaved
                        ? [...state.savedIds, id]
                        : state.savedIds.filter((x) => x !== id),
                }));
            });
        }
    },

    isSaved: (id) => get().savedIds.includes(id),
}));
