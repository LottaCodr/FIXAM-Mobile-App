import type { CategoryId } from "@/features/artisans/types";
import type { Job, JobSchedule, JobStatus } from "@/features/jobs/types";
import { isBackendConfigured } from "@/lib/env";
import { getSupabase, invokeFunction } from "@/lib/supabase";

type JobRow = Record<string, unknown>;

export function mapJobRow(row: JobRow): Job {
    return {
        id: String(row.id),
        artisanId: String(row.artisan_id),
        categoryId: row.category_id as CategoryId,
        service: String(row.service ?? ""),
        description: String(row.description ?? ""),
        status: row.status as JobStatus,
        address: String(row.address ?? ""),
        lat: row.lat != null ? Number(row.lat) : undefined,
        lng: row.lng != null ? Number(row.lng) : undefined,
        schedule: (row.schedule as JobSchedule) ?? "asap",
        scheduledLabel: String(row.scheduled_label ?? "ASAP"),
        createdAt: String(row.created_at ?? new Date().toISOString()),
        updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
        amount: Number(row.amount ?? 0),
        partsAmount: Number(row.parts_amount ?? 0),
        platformFee: Number(row.platform_fee ?? 0),
        artisanPayout: Number(row.artisan_payout ?? 0),
        paymentStatus:
            (row.payment_status as Job["paymentStatus"]) ?? "initialized",
        etaMins: row.eta_mins != null ? Number(row.eta_mins) : undefined,
        rating: row.rating != null ? Number(row.rating) : undefined,
        review: row.review ? String(row.review) : undefined,
        photos: Array.isArray(row.photos) ? (row.photos as string[]) : [],
    };
}

/** Every job the signed-in customer owns (RLS limits this to them). */
export async function listMyJobs(): Promise<Job[]> {
    if (!isBackendConfigured()) return [];
    const supabase = getSupabase()!;
    const { data, error } = await supabase
        .from("jobs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
    if (error) throw error;
    return (data ?? []).map((row) => mapJobRow(row as JobRow));
}

export async function fetchJob(id: string): Promise<Job | null> {
    if (!isBackendConfigured()) return null;
    const supabase = getSupabase()!;
    const { data, error } = await supabase.from("jobs").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? mapJobRow(data as JobRow) : null;
}

/** Server-validated state machine (jobs-transition enforces the flow). */
export async function transitionJob(
    jobId: string,
    status: JobStatus,
    options: { note?: string; cancelReason?: string } = {},
): Promise<{ ok: boolean; job?: Record<string, unknown>; error?: string }> {
    return invokeFunction<{ ok: boolean; job?: Record<string, unknown>; error?: string }>(
        "jobs-transition",
        {
            jobId,
            status,
            ...options,
        },
    );
}

export async function createReview(input: {
    jobId: string;
    artisanId: string;
    rating: number;
    comment: string;
}): Promise<void> {
    if (!isBackendConfigured()) return;
    const supabase = getSupabase()!;
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id ?? null;
    if (!userId) return;

    const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, avatar_url")
        .eq("id", userId)
        .maybeSingle();

    const { error } = await supabase.from("reviews").insert({
        job_id: input.jobId,
        artisan_id: input.artisanId,
        customer_id: userId,
        customer_name: profile?.full_name ?? "FixAm customer",
        customer_avatar: profile?.avatar_url ?? null,
        rating: input.rating,
        comment: input.comment,
    });
    if (error) throw error;
}
