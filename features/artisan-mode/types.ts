import type { CategoryId } from "@/features/artisans/types";

/* ---------------------------------------------------------------------------
 * Artisan self-service — shared types
 *
 * One signed-in FixAm user can register exactly one public artisan profile
 * (the DB enforces `artisans.user_id` uniqueness). Verification status is
 * server-owned: the app may move a profile to `pending`, only FixAm ops can
 * move it to `verified` / `rejected`.
 * ------------------------------------------------------------------------ */

export type VerificationStatus = "unsubmitted" | "pending" | "verified" | "rejected";

export type DocumentKind = "id" | "certificate" | "portfolio";

export type ArtisanDocument = {
    id: string;
    kind: DocumentKind;
    storagePath: string;
    createdAt: string;
};

export type PortfolioItem = {
    id: string;
    imageUrl: string;
    caption: string;
    sortOrder: number;
    createdAt: string;
};

export type MyArtisanProfile = {
    id: string;
    userId: string;
    name: string;
    categoryId: CategoryId;
    skill: string;
    about: string;
    yearsExp: number;
    priceMin: number;
    priceMax: number;
    locationLabel: string;
    phone: string;
    avatarUrl: string;
    coverUrl: string;
    lat?: number;
    lng?: number;
    availableDays: string[];
    languages: string[];
    workRadiusKm: number;
    rating: number;
    reviewCount: number;
    jobsDone: number;
    verified: boolean;
    verificationStatus: VerificationStatus;
    verificationNote: string;
    verificationSubmittedAt?: string;
    verificationReviewedAt?: string;
    online: boolean;
    isActive: boolean;
    bankName: string;
    bankCode: string;
    accountNumber: string;
    accountName: string;
    documents: ArtisanDocument[];
};

/** Editable slice of the public profile (dashboard → edit). */
export type ArtisanProfilePatch = Partial<
    Pick<
        MyArtisanProfile,
        | "name"
        | "skill"
        | "about"
        | "categoryId"
        | "yearsExp"
        | "priceMin"
        | "priceMax"
        | "locationLabel"
        | "phone"
        | "avatarUrl"
        | "availableDays"
        | "languages"
        | "workRadiusKm"
        | "isActive"
    >
>;

/** Draft held in the store while the 5-step application runs. */
export type ArtisanDraft = {
    categoryId: CategoryId | null;
    name: string;
    skill: string;
    about: string;
    yearsExp: string;
    priceMin: string;
    priceMax: string;
    locationLabel: string;
    phone: string;
    availableDays: string[];
    languages: string[];
    workRadiusKm: number;
    idType: string;
    idNumber: string;
    idDocUri: string | null;
    acceptedTerms: boolean;
};

export const DRAFT_STEPS = ["Trade", "Profile", "Coverage", "Identity", "Review"] as const;
export type DraftStep = (typeof DRAFT_STEPS)[number];

export const ID_TYPES = [
    "NIN slip",
    "Driver's licence",
    "Voter's card",
    "International passport",
] as const;

export const WEEK_DAYS = [
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
    "Sun",
] as const;

export const LANGUAGE_OPTIONS = ["English", "Yoruba", "Igbo", "Hausa", "Pidgin", "French"] as const;

export function emptyDraft(defaults?: { name?: string; phone?: string; location?: string }): ArtisanDraft {
    return {
        categoryId: null,
        name: defaults?.name ?? "",
        skill: "",
        about: "",
        yearsExp: "",
        priceMin: "",
        priceMax: "",
        locationLabel: defaults?.location ?? "",
        phone: defaults?.phone ?? "",
        availableDays: ["Mon", "Tue", "Wed", "Thu", "Fri"],
        languages: ["English"],
        workRadiusKm: 10,
        idType: ID_TYPES[0],
        idNumber: "",
        idDocUri: null,
        acceptedTerms: false,
    };
}

function numeric(value: string) {
    const cleaned = value.replace(/[^0-9.]/g, "");
    return cleaned ? Number(cleaned) : NaN;
}

/**
 * Validation is step-scoped so the wizard can disable "Continue" without
 * shouting at someone who has not reached that step yet.
 * Returns human-readable problems; an empty array means the step is good.
 */
export function draftIssues(draft: ArtisanDraft, step: DraftStep): string[] {
    const issues: string[] = [];

    if (step === "Trade") {
        if (!draft.categoryId) issues.push("Choose the trade you work in.");
    }

    if (step === "Profile") {
        if (!draft.name.trim()) issues.push("Add the name customers will see.");
        if (!draft.skill.trim()) issues.push("Describe your main skill.");
        if (draft.about.trim().length > 0 && draft.about.trim().length < 30) {
            issues.push("Write at least 30 characters about your work.");
        }
        const years = draft.yearsExp.trim() ? Number(draft.yearsExp) : 0;
        if (Number.isNaN(years) || years < 0 || years > 60) {
            issues.push("Years of experience must be between 0 and 60.");
        }
        const min = numeric(draft.priceMin);
        const max = numeric(draft.priceMax);
        if (!Number.isFinite(min) || min <= 0) issues.push("Set a starting price.");
        if (!Number.isFinite(max) || max <= 0) issues.push("Set an upper price.");
        if (Number.isFinite(min) && Number.isFinite(max) && max < min) {
            issues.push("The upper price must be at least the starting price.");
        }
    }

    if (step === "Coverage") {
        if (!draft.locationLabel.trim()) issues.push("Add the area you cover.");
        if (!draft.availableDays.length) issues.push("Pick at least one working day.");
        if (draft.workRadiusKm < 1 || draft.workRadiusKm > 100) {
            issues.push("Travel radius must be between 1 and 100 km.");
        }
        const digits = draft.phone.replace(/\D/g, "");
        if (digits.length < 10 || digits.length > 14) {
            issues.push("Enter a phone number customers can reach you on.");
        }
    }

    if (step === "Identity") {
        if (!draft.idType.trim()) issues.push("Choose an ID type.");
        if (draft.idNumber.replace(/\D/g, "").length < 6) {
            issues.push("Enter at least 6 digits of your ID number.");
        }
        if (!draft.idDocUri) issues.push("Attach a photo of the ID.");
    }

    if (step === "Review") {
        if (!draft.acceptedTerms) issues.push("Accept the artisan terms to submit.");
    }

    return issues;
}

/** Percentage of the public profile that is filled in (dashboard ring). */
export function profileCompleteness(profile: MyArtisanProfile): number {
    const checks = [
        profile.name.trim().length > 0,
        profile.skill.trim().length > 0,
        profile.about.trim().length >= 30,
        profile.priceMax > 0,
        profile.locationLabel.trim().length > 0,
        profile.phone.trim().length > 0,
        profile.availableDays.length > 0,
        Boolean(profile.avatarUrl),
        profile.documents.some((doc) => doc.kind === "id"),
        Boolean(profile.bankCode && profile.accountNumber),
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
}

export function verificationCopy(status: VerificationStatus) {
    switch (status) {
        case "verified":
            return {
                label: "Verified artisan",
                tone: "success" as const,
                body: "Your ID is confirmed. Your profile carries the FixAm verified badge.",
            };
        case "pending":
            return {
                label: "Under review",
                tone: "warning" as const,
                body: "We are checking your ID. Most reviews finish within 48 hours.",
            };
        case "rejected":
            return {
                label: "Needs attention",
                tone: "error" as const,
                body: "Something did not match. Fix it and resubmit — you keep your profile and jobs.",
            };
        default:
            return {
                label: "Not submitted",
                tone: "info" as const,
                body: "Submit an ID to earn the verified badge. Customers filter for it.",
            };
    }
}
