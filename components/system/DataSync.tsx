import { subscribeToNotifications } from "@/features/notifications/services";
import { isBackendConfigured } from "@/lib/env";
import { useArtisanStore } from "@/store/artisan.store";
import { useAuthStore } from "@/store/auth.store";
import { useJobStore } from "@/store/job.store";
import { useMessageStore } from "@/store/message.store";
import { useNotificationStore } from "@/store/notification.store";
import { useEffect } from "react";

/**
 * Single boot/sync point for everything that lives in Postgres.
 * Mounted once inside the root layout: keeps the stores honest instead of
 * letting each screen fetch on mount and race the others.
 */
export function DataSync() {
    const hydrated = useAuthStore((s) => s.hydrated);
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
    const userId = useAuthStore((s) => s.user?.id ?? null);

    const ensureArtisansLoaded = useArtisanStore((s) => s.ensureArtisansLoaded);
    const loadSaved = useArtisanStore((s) => s.loadSaved);
    const fetchJobs = useJobStore((s) => s.fetchJobs);
    const syncMessages = useMessageStore((s) => s.sync);
    const syncNotifications = useNotificationStore((s) => s.sync);
    const receive = useNotificationStore((s) => s.receive);

    // Catalog is public: load it once, signed in or not.
    useEffect(() => {
        void ensureArtisansLoaded();
    }, [ensureArtisansLoaded]);

    // Per-user data: only once the session is restored.
    useEffect(() => {
        if (!hydrated || !isAuthenticated) return;
        void loadSaved();
        void fetchJobs();
        void syncMessages();
        void syncNotifications();
    }, [hydrated, isAuthenticated, userId, loadSaved, fetchJobs, syncMessages, syncNotifications]);

    // Live notifications (RLS scopes the stream to this user).
    useEffect(() => {
        if (!isBackendConfigured() || !isAuthenticated) return;
        return subscribeToNotifications(receive);
    }, [isAuthenticated, userId, receive]);

    return null;
}
