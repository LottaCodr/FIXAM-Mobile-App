import type { Job } from "@/features/jobs/types";
import { mapJobRow } from "@/features/jobs/services";
import { isBackendConfigured } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";
import { logger } from "@/lib/logger";
import type {
    ArtisanDocument,
    ArtisanDraft,
    ArtisanProfilePatch,
    DocumentKind,
    MyArtisanProfile,
    PortfolioItem,
} from "@/features/artisan-mode/types";

export class BackendNotConfiguredError extends Error {
    constructor() {
        super("FixAm is running without a backend. Set the Supabase keys to register artisans.");
        this.name = "BackendNotConfiguredError";
    }
}

function requireClient() {
    if (!isBackendConfigured()) throw new BackendNotConfiguredError();
    const supabase = getSupabase();
    if (!supabase) throw new BackendNotConfiguredError();
    return supabase;
}

async function currentUserId(): Promise<string> {
    const supabase = requireClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error("Sign in to manage an artisan profile.");
    return data.user.id;
}

type Row = Record<string, unknown>;

function mapDocument(row: Row): ArtisanDocument {
    return {
        id: String(row.id),
        kind: row.kind as DocumentKind,
        storagePath: String(row.storage_path),
        createdAt: String(row.created_at ?? new Date().toISOString()),
    };
}

function mapProfile(row: Row, documents: ArtisanDocument[] = []): MyArtisanProfile {
    return {
        id: String(row.id),
        userId: String(row.user_id ?? ""),
        name: String(row.name ?? ""),
        categoryId: row.category_id as MyArtisanProfile["categoryId"],
        skill: String(row.skill ?? ""),
        about: String(row.about ?? ""),
        yearsExp: Number(row.years_exp ?? 0),
        priceMin: Number(row.price_min ?? 0),
        priceMax: Number(row.price_max ?? 0),
        locationLabel: String(row.location_label ?? ""),
        phone: String(row.phone ?? ""),
        avatarUrl: String(row.avatar_url ?? ""),
        coverUrl: String(row.cover_url ?? ""),
        lat: row.lat != null ? Number(row.lat) : undefined,
        lng: row.lng != null ? Number(row.lng) : undefined,
        availableDays: Array.isArray(row.available_days) ? (row.available_days as string[]) : [],
        languages: Array.isArray(row.languages) ? (row.languages as string[]) : [],
        workRadiusKm: Number(row.work_radius_km ?? 10),
        rating: Number(row.rating ?? 0),
        reviewCount: Number(row.review_count ?? 0),
        jobsDone: Number(row.jobs_done ?? 0),
        verified: Boolean(row.verified),
        verificationStatus:
            (row.verification_status as MyArtisanProfile["verificationStatus"]) ?? "unsubmitted",
        verificationNote: String(row.verification_note ?? ""),
        verificationSubmittedAt: row.verification_submitted_at
            ? String(row.verification_submitted_at)
            : undefined,
        verificationReviewedAt: row.verification_reviewed_at
            ? String(row.verification_reviewed_at)
            : undefined,
        online: Boolean(row.online),
        isActive: row.is_active !== false,
        bankName: String(row.bank_name ?? ""),
        bankCode: String(row.bank_code ?? ""),
        accountNumber: String(row.account_number ?? ""),
        accountName: String(row.account_name ?? ""),
        documents,
    };
}

/** The signed-in user's artisan profile, or null if they have not registered. */
export async function getMyArtisanProfile(): Promise<MyArtisanProfile | null> {
    const supabase = requireClient();
    const userId = await currentUserId();

    const { data, error } = await supabase
        .from("artisans")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
    if (error) throw error;
    if (!data) return null;

    const { data: docs, error: docsError } = await supabase
        .from("artisan_documents")
        .select("id, kind, storage_path, created_at")
        .eq("artisan_id", (data as Row).id)
        .order("created_at", { ascending: false });
    if (docsError) throw docsError;

    return mapProfile(data as Row, (docs ?? []).map((d) => mapDocument(d as Row)));
}

/**
 * Self-registration. Creates the artisan row and promotes profiles.role in a
 * single server-side transaction (fixam_register_artisan), then attaches the
 * ID document captured in the wizard.
 */
export async function registerArtisan(draft: ArtisanDraft): Promise<MyArtisanProfile> {
    const supabase = requireClient();

    const { data, error } = await supabase.rpc("fixam_register_artisan", {
        p_category_id: draft.categoryId,
        p_name: draft.name.trim(),
        p_skill: draft.skill.trim(),
        p_about: draft.about.trim() || null,
        p_years_exp: draft.yearsExp.trim() ? Number(draft.yearsExp) : 0,
        p_price_min: Number(draft.priceMin.replace(/[^0-9.]/g, "")) || 0,
        p_price_max: Number(draft.priceMax.replace(/[^0-9.]/g, "")) || 0,
        p_location_label: draft.locationLabel.trim() || null,
        p_phone: draft.phone.trim() || null,
        p_available_days: draft.availableDays,
        p_languages: draft.languages,
        p_work_radius_km: draft.workRadiusKm,
    });
    if (error) throw error;

    const created = mapProfile(data as Row);

    // The ID photo is what makes the profile reviewable — upload it now and
    // record a private pointer. A failed upload must not lose the registration.
    if (draft.idDocUri) {
        try {
            await uploadVerificationDocument(created.id, "id", draft.idDocUri, draft.idType);
            await supabase
                .from("artisans")
                .update({
                    id_type: draft.idType,
                    id_last4: draft.idNumber.replace(/\D/g, "").slice(-4) || null,
                })
                .eq("id", created.id);
        } catch (uploadError) {
            logger.warn("[artisan-mode] ID upload failed after registration", {
                error: logger.describe(uploadError),
            });
        }
    }

    return (await getMyArtisanProfile()) ?? created;
}

const FIELD_MAP: Record<keyof ArtisanProfilePatch, string> = {
    name: "name",
    skill: "skill",
    about: "about",
    categoryId: "category_id",
    yearsExp: "years_exp",
    priceMin: "price_min",
    priceMax: "price_max",
    locationLabel: "location_label",
    phone: "phone",
    avatarUrl: "avatar_url",
    availableDays: "available_days",
    languages: "languages",
    workRadiusKm: "work_radius_km",
    isActive: "is_active",
};

export async function updateMyArtisanProfile(patch: ArtisanProfilePatch): Promise<void> {
    const supabase = requireClient();
    const userId = await currentUserId();

    const payload: Record<string, unknown> = {};
    (Object.keys(patch) as (keyof ArtisanProfilePatch)[]).forEach((key) => {
        const value = patch[key];
        if (value === undefined) return;
        payload[FIELD_MAP[key]] = value;
    });
    if (!Object.keys(payload).length) return;

    const { error } = await supabase.from("artisans").update(payload).eq("user_id", userId);
    if (error) throw error;
}

export async function setArtisanOnline(online: boolean): Promise<void> {
    const supabase = requireClient();
    const userId = await currentUserId();
    const { error } = await supabase.from("artisans").update({ online }).eq("user_id", userId);
    if (error) throw error;
}

/** Ask FixAm to review the profile. Server enforces completeness + ID document. */
export async function submitArtisanVerification(note?: string): Promise<MyArtisanProfile> {
    const supabase = requireClient();
    const { error } = await supabase.rpc("fixam_submit_artisan_verification", {
        p_note: note ?? null,
    });
    if (error) throw error;
    const profile = await getMyArtisanProfile();
    if (!profile) throw new Error("Profile disappeared after submission.");
    return profile;
}

async function readUriBytes(uri: string): Promise<ArrayBuffer> {
    const response = await fetch(uri);
    if (!response.ok) throw new Error("Could not read the selected file.");
    return response.arrayBuffer();
}

function guessContentType(uri: string) {
    const lower = uri.toLowerCase();
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".webp")) return "image/webp";
    if (lower.endsWith(".pdf")) return "application/pdf";
    return "image/jpeg";
}

function extensionFor(contentType: string) {
    if (contentType === "image/png") return "png";
    if (contentType === "image/webp") return "webp";
    if (contentType === "application/pdf") return "pdf";
    return "jpg";
}

/**
 * Uploads a private KYC artefact to `kyc/<uid>/...` and records the pointer.
 * The kyc bucket is owner-read only; customers never see these files.
 */
export async function uploadVerificationDocument(
    artisanId: string,
    kind: DocumentKind,
    uri: string,
    label?: string,
): Promise<ArtisanDocument> {
    const supabase = requireClient();
    const userId = await currentUserId();
    const contentType = guessContentType(uri);
    const stamp = Date.now();
    const safeLabel = (label ?? kind).replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    const path = `${userId}/${safeLabel}-${stamp}.${extensionFor(contentType)}`;

    const body = await readUriBytes(uri);
    const { error: uploadError } = await supabase.storage
        .from("kyc")
        .upload(path, body, { contentType, upsert: false });
    if (uploadError) throw uploadError;

    const { data, error } = await supabase
        .from("artisan_documents")
        .insert({ artisan_id: artisanId, kind, storage_path: path })
        .select("id, kind, storage_path, created_at")
        .single();
    if (error) throw error;
    return mapDocument(data as Row);
}

/** Public avatar → `avatars/<uid>/...`; returns the public URL. */
export async function uploadArtisanAvatar(uri: string): Promise<string> {
    const supabase = requireClient();
    const userId = await currentUserId();
    const contentType = guessContentType(uri);
    const path = `${userId}/artisan-avatar-${Date.now()}.${extensionFor(contentType)}`;
    const body = await readUriBytes(uri);

    const { error } = await supabase.storage
        .from("avatars")
        .upload(path, body, { contentType, upsert: true });
    if (error) throw error;

    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    return data.publicUrl;
}

/** Public portfolio image → `portfolio/<artisanId>/...`; returns the public URL. */
export async function uploadPortfolioImage(artisanId: string, uri: string): Promise<string> {
    const supabase = requireClient();
    const contentType = guessContentType(uri);
    const path = `${artisanId}/${Date.now()}.${extensionFor(contentType)}`;
    const body = await readUriBytes(uri);

    const { error } = await supabase.storage
        .from("portfolio")
        .upload(path, body, { contentType, upsert: true });
    if (error) throw error;

    const { data } = supabase.storage.from("portfolio").getPublicUrl(path);
    return data.publicUrl;
}

/* ---------------------------------------------------------------------------
 * Portfolio — the pictures a customer sees before booking
 * ------------------------------------------------------------------------ */

function mapPortfolio(row: Row): PortfolioItem {
    return {
        id: String(row.id),
        imageUrl: String(row.image_url),
        caption: String(row.caption ?? ""),
        sortOrder: Number(row.sort_order ?? 0),
        createdAt: String(row.created_at ?? new Date().toISOString()),
    };
}

/** Public URL → storage path, so a deleted row also releases its file. */
function portfolioPathFromUrl(url: string): string | null {
    const marker = "/object/public/portfolio/";
    const index = url.indexOf(marker);
    if (index === -1) return null;
    return decodeURIComponent(url.slice(index + marker.length).split("?")[0]);
}

export async function listMyPortfolio(artisanId: string): Promise<PortfolioItem[]> {
    const supabase = requireClient();
    const { data, error } = await supabase
        .from("artisan_portfolio")
        .select("id, image_url, caption, sort_order, created_at")
        .eq("artisan_id", artisanId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []).map((row) => mapPortfolio(row as Row));
}

export async function addPortfolioItem(
    artisanId: string,
    uri: string,
    caption = "",
): Promise<PortfolioItem> {
    const supabase = requireClient();
    const imageUrl = await uploadPortfolioImage(artisanId, uri);

    const { count } = await supabase
        .from("artisan_portfolio")
        .select("id", { count: "exact", head: true })
        .eq("artisan_id", artisanId);

    const { data, error } = await supabase
        .from("artisan_portfolio")
        .insert({
            artisan_id: artisanId,
            image_url: imageUrl,
            caption: caption.trim() || null,
            sort_order: count ?? 0,
        })
        .select("id, image_url, caption, sort_order, created_at")
        .single();

    if (error) {
        // Don't leave an orphan file behind if the row is rejected.
        const path = portfolioPathFromUrl(imageUrl);
        if (path) {
            await supabase.storage
                .from("portfolio")
                .remove([path])
                .catch(() => undefined);
        }
        throw error;
    }
    return mapPortfolio(data as Row);
}

export async function removePortfolioItem(item: PortfolioItem): Promise<void> {
    const supabase = requireClient();
    const path = portfolioPathFromUrl(item.imageUrl);
    if (path) {
        const { error: storageError } = await supabase.storage.from("portfolio").remove([path]);
        if (storageError) {
            logger.warn("[artisan-mode] portfolio file not removed", { error: storageError.message });
        }
    }
    const { error } = await supabase.from("artisan_portfolio").delete().eq("id", item.id);
    if (error) throw error;
}

export async function deleteArtisanDocument(documentId: string, storagePath: string): Promise<void> {
    const supabase = requireClient();
    const { error: storageError } = await supabase.storage.from("kyc").remove([storagePath]);
    if (storageError) logger.warn("[artisan-mode] could not remove file", { error: storageError.message });
    const { error } = await supabase.from("artisan_documents").delete().eq("id", documentId);
    if (error) throw error;
}

/* ---------------------------------------------------------------------------
 * Workspace data — jobs and money
 * ------------------------------------------------------------------------ */

export async function listMyArtisanJobs(artisanId: string): Promise<Job[]> {
    const supabase = requireClient();
    const { data, error } = await supabase
        .from("jobs")
        .select("*")
        .eq("artisan_id", artisanId)
        .order("created_at", { ascending: false })
        .limit(100);
    if (error) throw error;
    return (data ?? []).map((row) => mapJobRow(row as Row));
}

export type ArtisanEarnings = {
    available: number;
    inEscrow: number;
    paidOut: number;
    completedJobs: number;
};

/**
 * Money that matters to an artisan: what is held in escrow, what has been
 * released to them, and what has actually left for their bank account.
 */
export async function getArtisanEarnings(artisanId: string): Promise<ArtisanEarnings> {
    const supabase = requireClient();

    const { data: jobs, error: jobsError } = await supabase
        .from("jobs")
        .select("status, artisan_payout, payment_status")
        .eq("artisan_id", artisanId);
    if (jobsError) throw jobsError;

    let available = 0;
    let inEscrow = 0;
    let completedJobs = 0;

    for (const job of (jobs ?? []) as Row[]) {
        const payout = Number(job.artisan_payout ?? 0);
        if (job.status === "completed") {
            completedJobs += 1;
            if (job.payment_status === "paid") available += payout;
            else inEscrow += payout;
        } else if (job.status !== "cancelled") {
            inEscrow += payout;
        }
    }

    const { data: payouts, error: payoutsError } = await supabase
        .from("payouts")
        .select("amount, status")
        .eq("artisan_id", artisanId);
    if (payoutsError) throw payoutsError;

    const paidOut = ((payouts ?? []) as Row[])
        .filter((row) => row.status === "paid" || row.status === "success")
        .reduce((sum, row) => sum + Number(row.amount ?? 0), 0);

    return { available, inEscrow, paidOut, completedJobs };
}
