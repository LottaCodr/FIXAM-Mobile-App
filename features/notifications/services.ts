import type { AppNotification } from "@/data/mock";
import { isBackendConfigured } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapRow(row: Record<string, unknown>): AppNotification {
    return {
        id: String(row.id),
        title: String(row.title ?? ""),
        body: String(row.body ?? ""),
        createdAt: String(row.created_at ?? new Date().toISOString()),
        read: Boolean(row.read),
        type: (row.type as AppNotification["type"]) ?? "system",
        href: row.href ? String(row.href) : undefined,
    };
}

export async function listMyNotifications(): Promise<AppNotification[]> {
    if (!isBackendConfigured()) return [];
    const supabase = getSupabase()!;
    const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
    if (error) throw error;
    return (data ?? []).map((row) => mapRow(row as Record<string, unknown>));
}

export async function markNotificationRead(id: string) {
    if (!isBackendConfigured() || !UUID_RE.test(id)) return;
    const supabase = getSupabase()!;
    const { error } = await supabase.from("notifications").update({ read: true }).eq("id", id);
    if (error) throw error;
}

export async function markAllNotificationsRead() {
    if (!isBackendConfigured()) return;
    const supabase = getSupabase()!;
    const { error } = await supabase.from("notifications").update({ read: true }).eq("read", false);
    if (error) throw error;
}

/** Streams new notifications (RLS scopes rows to the signed-in user). */
export function subscribeToNotifications(onInsert: (item: AppNotification) => void) {
    if (!isBackendConfigured()) return () => {};
    const supabase = getSupabase()!;
    const channel = supabase
        .channel("fixam-notifications")
        .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "notifications" },
            (payload) => onInsert(mapRow(payload.new as Record<string, unknown>)),
        )
        .subscribe();

    return () => {
        void supabase.removeChannel(channel);
    };
}
