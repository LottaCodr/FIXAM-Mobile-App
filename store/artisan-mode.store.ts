import type { Job } from "@/features/jobs/types";
import {
    BackendNotConfiguredError,
    getArtisanEarnings,
    getMyArtisanProfile,
    listMyArtisanJobs,
    registerArtisan,
    setArtisanOnline,
    submitArtisanVerification,
    updateMyArtisanProfile,
    type ArtisanEarnings,
} from "@/features/artisan-mode/services";
import {
    DRAFT_STEPS,
    emptyDraft,
    type ArtisanDraft,
    type DraftStep,
    type MyArtisanProfile,
} from "@/features/artisan-mode/types";
import { SERVICE_CATEGORIES } from "@/constants/service.categories";
import type { CategoryId } from "@/features/artisans/types";
import { isBackendConfigured } from "@/lib/env";
import { logger } from "@/lib/logger";
import { create } from "zustand";

type Status = "idle" | "loading" | "ready" | "error";

type ArtisanModeState = {
    profile: MyArtisanProfile | null;
    status: Status;
    error: string | null;
    loaded: boolean;

    draft: ArtisanDraft;
    stepIndex: number;
    submitting: boolean;

    jobs: Job[];
    jobsLoading: boolean;
    earnings: ArtisanEarnings | null;
    earningsLoading: boolean;
    togglingOnline: boolean;

    load: (options?: { force?: boolean }) => Promise<void>;
    startApplication: (defaults?: { name?: string; phone?: string; location?: string }) => void;
    updateDraft: (patch: Partial<ArtisanDraft>) => void;
    goToStep: (index: number) => void;
    nextStep: () => void;
    previousStep: () => void;
    currentStep: () => DraftStep;
    submitApplication: () => Promise<{ ok: boolean; message?: string }>;
    /**
     * Express route for people who are not artisans yet: trade, name, area —
     * everything else takes a sensible default they can change from the
     * workspace. Verification still needs an ID and an operator review.
     */
    quickRegister: (input: {
        categoryId: CategoryId;
        name: string;
        locationLabel: string;
        phone?: string;
        priceMin?: number;
        priceMax?: number;
    }) => Promise<{ ok: boolean; message?: string }>;
    saveProfile: (patch: Parameters<typeof updateMyArtisanProfile>[0]) => Promise<{
        ok: boolean;
        message?: string;
    }>;
    submitForVerification: (note?: string) => Promise<{ ok: boolean; message?: string }>;
    toggleOnline: () => Promise<{ ok: boolean; message?: string }>;
    refreshJobs: () => Promise<void>;
    refreshEarnings: () => Promise<void>;
    resetApplication: () => void;
};

function demoProfile(draft: ArtisanDraft): MyArtisanProfile {
    return {
        id: "demo-artisan",
        userId: "demo-user",
        name: draft.name || "Demo Artisan",
        categoryId: draft.categoryId ?? "plumbing",
        skill: draft.skill || "Plumbing",
        about: draft.about,
        yearsExp: Number(draft.yearsExp) || 0,
        priceMin: Number(draft.priceMin) || 5000,
        priceMax: Number(draft.priceMax) || 25000,
        locationLabel: draft.locationLabel || "Lekki, Lagos",
        phone: draft.phone,
        avatarUrl: "",
        coverUrl: "",
        availableDays: draft.availableDays,
        languages: draft.languages,
        workRadiusKm: draft.workRadiusKm,
        rating: 0,
        reviewCount: 0,
        jobsDone: 0,
        verified: false,
        verificationStatus: draft.idDocUri ? "pending" : "unsubmitted",
        verificationNote: "",
        online: false,
        isActive: true,
        bankName: "",
        bankCode: "",
        accountNumber: "",
        accountName: "",
        documents: [],
    };
}

export const useArtisanModeStore = create<ArtisanModeState>((set, get) => ({
    profile: null,
    status: "idle",
    error: null,
    loaded: false,

    draft: emptyDraft(),
    stepIndex: 0,
    submitting: false,

    jobs: [],
    jobsLoading: false,
    earnings: null,
    earningsLoading: false,
    togglingOnline: false,

    load: async (options) => {
        if (get().loaded && !options?.force) return;
        if (!isBackendConfigured()) {
            set({ status: "ready", loaded: true, profile: get().profile, error: null });
            return;
        }
        set({ status: "loading", error: null });
        try {
            const profile = await getMyArtisanProfile();
            set({ profile, status: "ready", loaded: true, error: null });
        } catch (error) {
            set({
                status: "error",
                loaded: true,
                error: (error as Error).message,
            });
        }
    },

    startApplication: (defaults) =>
        set({ draft: emptyDraft(defaults), stepIndex: 0 }),

    updateDraft: (patch) => set((state) => ({ draft: { ...state.draft, ...patch } })),

    goToStep: (index) =>
        set({ stepIndex: Math.min(Math.max(index, 0), DRAFT_STEPS.length - 1) }),

    nextStep: () => set((state) => ({ stepIndex: Math.min(state.stepIndex + 1, DRAFT_STEPS.length - 1) })),

    previousStep: () => set((state) => ({ stepIndex: Math.max(state.stepIndex - 1, 0) })),

    currentStep: () => DRAFT_STEPS[get().stepIndex],

    submitApplication: async () => {
        const { draft } = get();
        set({ submitting: true });
        try {
            if (!isBackendConfigured()) {
                // Preview mode: keep the flow explorable but never pretend it is
                // a real profile. The dashboard labels this as demo data.
                const profile = demoProfile(draft);
                set({ profile, loaded: true, status: "ready", submitting: false });
                return { ok: true, message: "Preview mode — no backend configured." };
            }
            const profile = await registerArtisan(draft);
            set({ profile, loaded: true, status: "ready", submitting: false });
            return { ok: true };
        } catch (error) {
            const message =
                error instanceof BackendNotConfiguredError
                    ? error.message
                    : humanError((error as Error).message);
            set({ submitting: false });
            return { ok: false, message };
        }
    },

    quickRegister: async (input) => {
        set({ submitting: true });
        try {
            const category = SERVICE_CATEGORIES.find((item) => item.id === input.categoryId);
            const draft: ArtisanDraft = {
                ...emptyDraft({ name: input.name, phone: input.phone, location: input.locationLabel }),
                categoryId: input.categoryId,
                // Customers see the trade first; the artisan can refine the
                // wording from Edit profile.
                skill: category?.title ?? "Home repair",
                priceMin: String(input.priceMin ?? 5000),
                priceMax: String(input.priceMax ?? 25000),
                availableDays: [],
                languages: ["English"],
                workRadiusKm: 10,
                acceptedTerms: true,
            };

            if (!isBackendConfigured()) {
                set({
                    profile: demoProfile(draft),
                    draft,
                    loaded: true,
                    status: "ready",
                    submitting: false,
                });
                return { ok: true, message: "Preview mode — no backend configured." };
            }

            const profile = await registerArtisan(draft);
            set({ profile, draft, loaded: true, status: "ready", submitting: false });
            return { ok: true };
        } catch (error) {
            set({ submitting: false });
            const message =
                error instanceof BackendNotConfiguredError
                    ? error.message
                    : humanError((error as { message?: string }).message ?? "");
            return { ok: false, message };
        }
    },

    saveProfile: async (patch) => {
        const previous = get().profile;
        if (!previous) return { ok: false, message: "No artisan profile yet." };

        const optimistically: MyArtisanProfile = {
            ...previous,
            ...(patch.name !== undefined ? { name: patch.name } : {}),
            ...(patch.skill !== undefined ? { skill: patch.skill } : {}),
            ...(patch.about !== undefined ? { about: patch.about } : {}),
            ...(patch.categoryId !== undefined ? { categoryId: patch.categoryId } : {}),
            ...(patch.yearsExp !== undefined ? { yearsExp: patch.yearsExp } : {}),
            ...(patch.priceMin !== undefined ? { priceMin: patch.priceMin } : {}),
            ...(patch.priceMax !== undefined ? { priceMax: patch.priceMax } : {}),
            ...(patch.locationLabel !== undefined ? { locationLabel: patch.locationLabel } : {}),
            ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
            ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
            ...(patch.availableDays !== undefined ? { availableDays: patch.availableDays } : {}),
            ...(patch.languages !== undefined ? { languages: patch.languages } : {}),
            ...(patch.workRadiusKm !== undefined ? { workRadiusKm: patch.workRadiusKm } : {}),
            ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
        };
        set({ profile: optimistically });

        if (!isBackendConfigured()) return { ok: true };

        try {
            await updateMyArtisanProfile(patch);
            return { ok: true };
        } catch (error) {
            set({ profile: previous });
            return { ok: false, message: humanError((error as Error).message) };
        }
    },

    submitForVerification: async (note) => {
        if (!isBackendConfigured()) {
            const profile = get().profile;
            if (profile) {
                set({ profile: { ...profile, verificationStatus: "pending" } });
            }
            return { ok: true, message: "Preview mode — nothing was sent for review." };
        }
        try {
            const profile = await submitArtisanVerification(note);
            set({ profile });
            return { ok: true };
        } catch (error) {
            return { ok: false, message: humanError((error as Error).message) };
        }
    },

    toggleOnline: async () => {
        const profile = get().profile;
        if (!profile) return { ok: false, message: "No artisan profile yet." };
        const next = !profile.online;
        set({ profile: { ...profile, online: next }, togglingOnline: true });
        try {
            if (isBackendConfigured()) await setArtisanOnline(next);
            set({ togglingOnline: false });
            return { ok: true };
        } catch (error) {
            set({ profile: { ...profile, online: profile.online }, togglingOnline: false });
            return { ok: false, message: humanError((error as Error).message) };
        }
    },

    refreshJobs: async () => {
        const profile = get().profile;
        if (!profile) return;
        if (!isBackendConfigured()) {
            set({ jobs: [], jobsLoading: false });
            return;
        }
        set({ jobsLoading: true });
        try {
            const jobs = await listMyArtisanJobs(profile.id);
            set({ jobs, jobsLoading: false });
        } catch (error) {
            set({ jobsLoading: false });
            logger.warn("[artisan-mode] could not load jobs", { error: (error as Error).message });
        }
    },

    refreshEarnings: async () => {
        const profile = get().profile;
        if (!profile) return;
        if (!isBackendConfigured()) {
            set({
                earnings: { available: 0, inEscrow: 0, paidOut: 0, completedJobs: 0 },
                earningsLoading: false,
            });
            return;
        }
        set({ earningsLoading: true });
        try {
            const earnings = await getArtisanEarnings(profile.id);
            set({ earnings, earningsLoading: false });
        } catch (error) {
            set({ earningsLoading: false });
            logger.warn("[artisan-mode] could not load earnings", { error: (error as Error).message });
        }
    },

    resetApplication: () => set({ draft: emptyDraft(), stepIndex: 0 }),
}));

/** Postgres and the edge functions speak in snake_case codes; customers don't. */
export function humanError(code: string): string {
    switch (code) {
        case "already_registered":
            return "This account already has an artisan profile.";
        case "unknown_category":
            return "That trade is not available yet.";
        case "name_required":
            return "Add the name customers will see.";
        case "skill_required":
            return "Describe your main skill.";
        case "invalid_price_band":
            return "Check your price range — the upper price must be at least the starting price.";
        case "not_authenticated":
            return "Your session expired. Sign in again.";
        case "profile_incomplete":
            return "Complete your skill, area and price range before submitting.";
        case "id_document_required":
            return "Attach a photo of your ID before submitting for verification.";
        case "already_pending":
            return "Your profile is already with our review team.";
        case "already_verified":
            return "You are already verified.";
        default:
            return code || "Something went wrong. Try again.";
    }
}
