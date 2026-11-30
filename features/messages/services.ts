import type { ChatMessage, Conversation } from "@/data/mock";
import { isBackendConfigured } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";

type MessageRow = {
    id: string;
    conversation_id: string;
    sender_id: string;
    body: string;
    read_at: string | null;
    created_at: string;
};

export function mapMessageRow(row: MessageRow, userId: string | null): ChatMessage {
    return {
        id: String(row.id),
        conversationId: String(row.conversation_id),
        from: userId && String(row.sender_id) === userId ? "user" : "artisan",
        text: String(row.body ?? ""),
        createdAt: String(row.created_at ?? new Date().toISOString()),
    };
}

async function currentUserId(): Promise<string | null> {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
}

/** Conversations + messages for the signed-in user (RLS enforces membership). */
export async function listMyConversations(): Promise<{
    conversations: Conversation[];
    messages: ChatMessage[];
}> {
    if (!isBackendConfigured()) return { conversations: [], messages: [] };

    const supabase = getSupabase()!;
    const userId = await currentUserId();
    if (!userId) return { conversations: [], messages: [] };

    const { data: convos, error } = await supabase
        .from("conversations")
        .select("id, artisan_id, last_message, last_at")
        .order("last_at", { ascending: false });
    if (error) throw error;

    const ids = (convos ?? []).map((c) => String(c.id));
    let rows: MessageRow[] = [];
    if (ids.length) {
        const { data, error: msgError } = await supabase
            .from("messages")
            .select("id, conversation_id, sender_id, body, read_at, created_at")
            .in("conversation_id", ids)
            .order("created_at", { ascending: true });
        if (msgError) throw msgError;
        rows = (data ?? []) as MessageRow[];
    }

    const messages = rows.map((row) => mapMessageRow(row, userId));

    const conversations: Conversation[] = (convos ?? []).map((c) => {
        const related = rows.filter((m) => String(m.conversation_id) === String(c.id));
        const last = related[related.length - 1];
        return {
            id: String(c.id),
            artisanId: String(c.artisan_id),
            lastMessage: String(c.last_message ?? last?.body ?? "New conversation"),
            lastAt: String(c.last_at ?? last?.created_at ?? new Date().toISOString()),
            unread: related.filter(
                (m) => m.read_at == null && String(m.sender_id) !== userId,
            ).length,
        };
    });

    return { conversations, messages };
}

/** Returns the conversation id, creating it if the customer has never chatted. */
export async function ensureConversationWith(artisanId: string): Promise<string> {
    const supabase = getSupabase()!;
    const userId = await currentUserId();
    if (!userId) throw new Error("Not signed in");

    const { data, error } = await supabase
        .from("conversations")
        .upsert(
            { customer_id: userId, artisan_id: artisanId },
            { onConflict: "customer_id,artisan_id" },
        )
        .select("id")
        .single();
    if (error || !data) throw error ?? new Error("Could not open conversation");
    return String(data.id);
}

export async function insertMessage(conversationId: string, body: string): Promise<ChatMessage> {
    const supabase = getSupabase()!;
    const userId = await currentUserId();
    if (!userId) throw new Error("Not signed in");

    const { data, error } = await supabase
        .from("messages")
        .insert({ conversation_id: conversationId, sender_id: userId, body })
        .select("id, conversation_id, sender_id, body, read_at, created_at")
        .single();
    if (error || !data) throw error ?? new Error("Could not send message");
    return mapMessageRow(data as MessageRow, userId);
}

export async function markMessagesRead(conversationId: string) {
    const supabase = getSupabase()!;
    const userId = await currentUserId();
    if (!userId) return;
    const { error } = await supabase
        .from("messages")
        .update({ read_at: new Date().toISOString() })
        .eq("conversation_id", conversationId)
        .is("read_at", null)
        .neq("sender_id", userId);
    if (error) throw error;
}

/** Live inserts for one conversation (used by the chat screen). */
export function subscribeToConversation(
    conversationId: string,
    onInsert: (message: ChatMessage) => void,
) {
    if (!isBackendConfigured()) return () => {};
    const supabase = getSupabase()!;
    const channel = supabase
        .channel(`fixam-chat-${conversationId}`)
        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "messages",
                filter: `conversation_id=eq.${conversationId}`,
            },
            (payload) => {
                void currentUserId().then((userId) =>
                    onInsert(mapMessageRow(payload.new as MessageRow, userId)),
                );
            },
        )
        .subscribe();

    return () => {
        void supabase.removeChannel(channel);
    };
}
