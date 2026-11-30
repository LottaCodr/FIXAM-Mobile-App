import {
    INITIAL_CONVERSATIONS,
    INITIAL_MESSAGES,
    type ChatMessage,
    type Conversation,
} from "@/data/mock";
import {
    ensureConversationWith,
    insertMessage,
    listMyConversations,
    markMessagesRead,
} from "@/features/messages/services";
import { isBackendConfigured } from "@/lib/env";
import { create } from "zustand";

type MessageState = {
    conversations: Conversation[];
    messages: ChatMessage[];
    synced: boolean;

    getConversation: (id: string) => Conversation | undefined;
    unreadCount: () => number;
    sync: () => Promise<void>;
    markRead: (conversationId: string) => void;
    sendMessage: (conversationId: string, text: string) => void;
    ensureConversation: (artisanId: string) => Promise<string>;
    ingest: (message: ChatMessage) => void;
};

function bumpConversation(
    conversations: Conversation[],
    conversationId: string,
    patch: Partial<Conversation>,
) {
    return conversations.map((c) => (c.id === conversationId ? { ...c, ...patch } : c));
}

export const useMessageStore = create<MessageState>((set, get) => ({
    conversations: INITIAL_CONVERSATIONS,
    messages: INITIAL_MESSAGES,
    synced: false,

    getConversation: (id) => get().conversations.find((c) => c.id === id),

    // NOTE: never add a `messagesFor()` helper and call it inside a Zustand
    // selector. It would return a brand-new array on every render, so the
    // subscription would notify forever ("Maximum update depth exceeded").
    // Components select `messages` (stable reference) and filter with useMemo.

    unreadCount: () => get().conversations.reduce((sum, c) => sum + c.unread, 0),

    sync: async () => {
        if (!isBackendConfigured()) {
            set({ synced: true });
            return;
        }
        try {
            const { conversations, messages } = await listMyConversations();
            set({ conversations, messages, synced: true });
        } catch (error) {
            console.warn("Could not load conversations", error);
            set({ synced: true });
        }
    },

    markRead: (conversationId) => {
        set((state) => {
            const target = state.conversations.find((c) => c.id === conversationId);
            if (!target || target.unread === 0) return state;
            return {
                conversations: bumpConversation(state.conversations, conversationId, {
                    unread: 0,
                }),
            };
        });
        if (isBackendConfigured()) {
            void markMessagesRead(conversationId).catch((error) =>
                console.warn("Could not mark messages read", error),
            );
        }
    },

    sendMessage: (conversationId, text) => {
        const trimmed = text.trim();
        if (!trimmed) return;

        if (!isBackendConfigured()) {
            const msg: ChatMessage = {
                id: `m-${Date.now()}`,
                conversationId,
                from: "user",
                text: trimmed,
                createdAt: new Date().toISOString(),
            };
            set((state) => ({
                messages: [...state.messages, msg],
                conversations: bumpConversation(state.conversations, conversationId, {
                    lastMessage: trimmed,
                    lastAt: msg.createdAt,
                    unread: 0,
                }),
            }));
            return;
        }

        // Optimistic: show immediately, then swap in the stored row.
        const tempId = `temp-${Date.now()}`;
        const optimistic: ChatMessage = {
            id: tempId,
            conversationId,
            from: "user",
            text: trimmed,
            createdAt: new Date().toISOString(),
        };
        set((state) => ({
            messages: [...state.messages, optimistic],
            conversations: bumpConversation(state.conversations, conversationId, {
                lastMessage: trimmed,
                lastAt: optimistic.createdAt,
                unread: 0,
            }),
        }));

        void insertMessage(conversationId, trimmed)
            .then((saved) => {
                set((state) => ({
                    messages: state.messages.map((m) => (m.id === tempId ? saved : m)),
                }));
            })
            .catch((error) => {
                console.warn("Could not send message", error);
                set((state) => ({
                    messages: state.messages.filter((m) => m.id !== tempId),
                }));
            });
    },

    ensureConversation: async (artisanId) => {
        const existing = get().conversations.find((c) => c.artisanId === artisanId);
        if (existing) return existing.id;

        if (isBackendConfigured()) {
            const id = await ensureConversationWith(artisanId);
            set((state) => ({
                conversations: [
                    {
                        id,
                        artisanId,
                        lastMessage: "New conversation",
                        lastAt: new Date().toISOString(),
                        unread: 0,
                    },
                    ...state.conversations.filter((c) => c.id !== id),
                ],
            }));
            return id;
        }

        const id = `c-${artisanId}`;
        const convo: Conversation = {
            id,
            artisanId,
            lastMessage: "New conversation",
            lastAt: new Date().toISOString(),
            unread: 0,
        };
        set((state) => ({ conversations: [convo, ...state.conversations] }));
        return id;
    },

    ingest: (message) =>
        set((state) => {
            if (state.messages.some((m) => m.id === message.id)) return state;
            const mine = message.from === "user";
            return {
                messages: [...state.messages, message],
                conversations: bumpConversation(state.conversations, message.conversationId, {
                    lastMessage: message.text,
                    lastAt: message.createdAt,
                    unread: mine
                        ? 0
                        : (state.conversations.find((c) => c.id === message.conversationId)
                              ?.unread ?? 0) + 1,
                }),
            };
        }),
}));
