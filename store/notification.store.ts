import { INITIAL_NOTIFICATIONS, type AppNotification } from "@/data/mock";
import {
    listMyNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from "@/features/notifications/services";
import { isBackendConfigured } from "@/lib/env";
import { create } from "zustand";

type NotificationState = {
    items: AppNotification[];
    synced: boolean;
    unreadCount: () => number;
    sync: () => Promise<void>;
    markAllRead: () => void;
    markRead: (id: string) => void;
    receive: (item: AppNotification) => void;
};

export const useNotificationStore = create<NotificationState>((set, get) => ({
    items: INITIAL_NOTIFICATIONS,
    synced: false,

    unreadCount: () => get().items.filter((n) => !n.read).length,

    sync: async () => {
        if (!isBackendConfigured()) {
            set({ synced: true });
            return;
        }
        try {
            const items = await listMyNotifications();
            set({ items, synced: true });
        } catch (error) {
            console.warn("Could not load notifications", error);
            set({ synced: true });
        }
    },

    markAllRead: () => {
        set((state) => ({ items: state.items.map((n) => ({ ...n, read: true })) }));
        void markAllNotificationsRead().catch((error) =>
            console.warn("Could not mark notifications read", error),
        );
    },

    markRead: (id) => {
        set((state) => ({
            items: state.items.map((n) => (n.id === id ? { ...n, read: true } : n)),
        }));
        void markNotificationRead(id).catch((error) =>
            console.warn("Could not mark notification read", error),
        );
    },

    receive: (item) =>
        set((state) => ({
            items: [item, ...state.items.filter((n) => n.id !== item.id)],
        })),
}));
