import { INITIAL_JOBS } from "@/data/mock";
import type { Job } from "@/features/jobs/types";
import { isBackendConfigured } from "@/lib/env";
import { getSupabase, invokeFunction } from "@/lib/supabase";
import { sleep } from "@/utils/debounce";

/**
 * Postgres returns snake_case rows; the UI expects `Job`. Without this mapping
 * every field would silently be undefined, so keep it in sync with the schema.
 */
export function mapJobRow(row: Record<string, unknown>): Job {
    return {
        id: String(row.id),
        artisanId: String(row.artisan_id),
        categoryId: row.category_id as Job["categoryId"],
        service: String(row.service ?? ""),
        description: String(row.description ?? ""),
        status: (row.status as Job["status"]) ?? "requested",
        address: String(row.address ?? ""),
        schedule: (row.schedule as Job["schedule"]) ?? "asap",
        scheduledLabel: String(row.scheduled_label ?? "ASAP"),
        createdAt: String(row.created_at ?? new Date().toISOString()),
        updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
        amount: Number(row.amount ?? 0),
        partsAmount: Number(row.parts_amount ?? 0),
        platformFee: Number(row.platform_fee ?? 0),
        artisanPayout: Number(row.artisan_payout ?? 0),
        paymentStatus: (row.payment_status as Job["paymentStatus"]) ?? "initialized",
        etaMins: row.eta_mins != null ? Number(row.eta_mins) : undefined,
        rating: row.rating != null ? Number(row.rating) : undefined,
        review: row.review != null ? String(row.review) : undefined,
        photos: Array.isArray(row.photos) ? (row.photos as string[]) : [],
    };
}

export async function listJobs(): Promise<Job[]> {
    if (!isBackendConfigured()) {
        await sleep(200);
        return INITIAL_JOBS;
    }
    const supabase = getSupabase()!;
    const { data, error } = await supabase
        .from("jobs")
        .select("*")
        .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row) => mapJobRow(row as Record<string, unknown>));
}

export async function fetchJob(id: string): Promise<Job | null> {
    if (!isBackendConfigured()) {
        await sleep(150);
        return INITIAL_JOBS.find((j) => j.id === id) ?? null;
    }
    const supabase = getSupabase()!;
    const { data, error } = await supabase.from("jobs").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? mapJobRow(data as Record<string, unknown>) : null;
}

export async function transitionJob(jobId: string, status: string, note?: string) {
    return invokeFunction("jobs-transition", { jobId, status, note });
}
