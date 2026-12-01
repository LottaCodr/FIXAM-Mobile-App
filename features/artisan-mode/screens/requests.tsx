import { AppHeader } from "@/components/layout/header";
import { Screen } from "@/components/layout/Screen";
import { AppButton } from "@/components/ui/buttons";
import { EmptyState } from "@/components/feedback/empty.state";
import { Loader } from "@/components/ui/loader";
import { StatusBanner } from "@/features/artisan-mode/components/StatusBanner";
import { transitionJob } from "@/features/jobs/services";
import { JOB_STATUS_META } from "@/features/jobs/status";
import type { Job, JobStatus } from "@/features/jobs/types";
import { isBackendConfigured } from "@/lib/env";
import { useArtisanModeStore } from "@/store/artisan-mode.store";
import { useUIStore } from "@/store/ui.store";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

const NEXT_ACTION: Partial<Record<JobStatus, { label: string; next: JobStatus }>> = {
    accepted: { label: "I'm on my way", next: "en_route" },
    en_route: { label: "I've arrived", next: "arrived" },
    arrived: { label: "Start the work", next: "in_progress" },
    in_progress: { label: "Mark complete", next: "completed" },
};

function naira(value: number) {
    return `₦${Math.round(value).toLocaleString("en-NG")}`;
}

function timeAgo(iso: string) {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.max(1, Math.round(diff / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.round(hours / 24)}d ago`;
}

function JobRow({
    job,
    busy,
    onAccept,
    onDecline,
    onAdvance,
}: {
    job: Job;
    busy: boolean;
    onAccept: () => void;
    onDecline: () => void;
    onAdvance: () => void;
}) {
    const { colors, spacing, radius, typography } = useTheme();
    const meta = JOB_STATUS_META[job.status];
    const action = NEXT_ACTION[job.status];

    return (
        <View
            style={{
                backgroundColor: colors.surface,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing[4],
                marginBottom: spacing[3],
            }}
        >
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing[2] }}>
                <Text
                    style={{ ...typography.bodyMedium, color: colors.textPrimary, flex: 1 }}
                    numberOfLines={2}
                >
                    {job.service}
                </Text>
                <Text
                    style={{
                        ...typography.tiny,
                        color: meta.color,
                        backgroundColor: meta.soft,
                        paddingHorizontal: spacing[2],
                        paddingVertical: 2,
                        borderRadius: radius.full,
                        overflow: "hidden",
                        alignSelf: "flex-start",
                    }}
                >
                    {meta.label}
                </Text>
            </View>

            <Text
                style={{
                    ...typography.caption,
                    color: colors.textSecondary,
                    marginTop: spacing[1],
                    lineHeight: 18,
                }}
                numberOfLines={2}
            >
                {job.description}
            </Text>

            <View
                style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing[2],
                    marginTop: spacing[2],
                }}
            >
                <Ionicons name="location-outline" size={14} color={colors.textMuted} />
                <Text
                    style={{ ...typography.caption, color: colors.textSecondary, flex: 1 }}
                    numberOfLines={1}
                >
                    {job.address}
                </Text>
                <Text style={{ ...typography.tiny, color: colors.textMuted }}>
                    {timeAgo(job.createdAt)}
                </Text>
            </View>

            <View
                style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    marginTop: spacing[3],
                    paddingTop: spacing[3],
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                }}
            >
                <View>
                    <Text style={{ ...typography.tiny, color: colors.textMuted }}>Job value</Text>
                    <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}>
                        {naira(job.amount)}
                    </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ ...typography.tiny, color: colors.textMuted }}>You earn</Text>
                    <Text style={{ ...typography.captionMedium, color: colors.primaryDark }}>
                        {naira(job.artisanPayout ?? 0)}
                    </Text>
                </View>
            </View>

            {job.status === "requested" ? (
                <View style={{ flexDirection: "row", gap: spacing[3], marginTop: spacing[3] }}>
                    <View style={{ flex: 1 }}>
                        <AppButton
                            label="Decline"
                            variant="outline"
                            size="md"
                            disabled={busy}
                            onPress={onDecline}
                        />
                    </View>
                    <View style={{ flex: 1 }}>
                        <AppButton
                            label="Accept"
                            size="md"
                            loading={busy}
                            onPress={onAccept}
                        />
                    </View>
                </View>
            ) : null}

            {action ? (
                <View style={{ marginTop: spacing[3] }}>
                    <AppButton
                        label={action.label}
                        size="md"
                        loading={busy}
                        onPress={onAdvance}
                    />
                </View>
            ) : null}
        </View>
    );
}

export default function ArtisanRequestsScreen() {
    const { colors, spacing, typography } = useTheme();
    const router = useRouter();
    const showToast = useUIStore((s) => s.showToast);

    const profile = useArtisanModeStore((s) => s.profile);
    const jobs = useArtisanModeStore((s) => s.jobs);
    const loading = useArtisanModeStore((s) => s.jobsLoading);
    const load = useArtisanModeStore((s) => s.load);
    const refreshJobs = useArtisanModeStore((s) => s.refreshJobs);

    const [busyId, setBusyId] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        if (profile) void refreshJobs();
    }, [profile, refreshJobs]);

    const { incoming, active, history } = useMemo(() => {
        return {
            incoming: jobs.filter((job) => job.status === "requested"),
            active: jobs.filter((job) =>
                ["accepted", "en_route", "arrived", "in_progress"].includes(job.status),
            ),
            history: jobs.filter((job) => ["completed", "cancelled"].includes(job.status)),
        };
    }, [jobs]);

    const move = async (job: Job, status: JobStatus, reason?: string) => {
        setBusyId(job.id);
        try {
            if (!isBackendConfigured()) {
                showToast("Preview mode — job status was not changed.", "info");
                return;
            }
            const result = await transitionJob(job.id, status, { cancelReason: reason });
            if (!result.ok) {
                showToast(result.error ?? "Could not update this job.", "error");
                return;
            }
            await refreshJobs();
            showToast(
                status === "cancelled"
                    ? "Job declined"
                    : status === "completed"
                      ? "Job completed — payout released"
                      : "Job updated",
                "success",
            );
        } catch (error) {
            showToast((error as Error).message, "error");
        } finally {
            setBusyId(null);
        }
    };

    const onRefresh = async () => {
        setRefreshing(true);
        await refreshJobs();
        setRefreshing(false);
    };

    if (!profile) {
        return (
            <Screen padded={false}>
                <AppHeader title="Job requests" />
                <View style={{ padding: spacing[6] }}>
                    <StatusBanner
                        tone="info"
                        title="No artisan profile yet"
                        body="Register as an artisan to start receiving job requests in your area."
                        actionLabel="Become an artisan"
                        onAction={() => router.push("/artisan-workspace/become")}
                    />
                </View>
            </Screen>
        );
    }

    if (loading && !jobs.length) {
        return (
            <Screen padded={false}>
                <AppHeader title="Job requests" />
                <Loader label="Loading requests…" />
            </Screen>
        );
    }

    return (
        <Screen padded={false}>
            <AppHeader
                title="Job requests"
                subtitle={`${incoming.length} new · ${active.length} in progress`}
            />
            <ScrollView
                contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[10] }}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />
                }
            >
                {!isBackendConfigured() ? (
                    <StatusBanner
                        tone="info"
                        title="Preview mode"
                        body="Job requests need the Supabase backend. Statuses below are read-only."
                    />
                ) : null}

                <Text
                    style={{
                        ...typography.h4,
                        color: colors.textPrimary,
                        marginBottom: spacing[3],
                    }}
                >
                    New requests
                </Text>

                {incoming.length === 0 ? (
                    <EmptyState
                        icon="mail-open-outline"
                        title="No new requests"
                        subtitle="Stay available and complete your profile — customers filter by verified artisans nearby."
                    />
                ) : (
                    incoming.map((job) => (
                        <JobRow
                            key={job.id}
                            job={job}
                            busy={busyId === job.id}
                            onAccept={() => void move(job, "accepted")}
                            onDecline={() => void move(job, "cancelled", "Declined by artisan")}
                            onAdvance={() => undefined}
                        />
                    ))
                )}

                {active.length ? (
                    <>
                        <Text
                            style={{
                                ...typography.h4,
                                color: colors.textPrimary,
                                marginTop: spacing[4],
                                marginBottom: spacing[3],
                            }}
                        >
                            In progress
                        </Text>
                        {active.map((job) => (
                            <JobRow
                                key={job.id}
                                job={job}
                                busy={busyId === job.id}
                                onAccept={() => undefined}
                                onDecline={() => undefined}
                                onAdvance={() => {
                                    const action = NEXT_ACTION[job.status];
                                    if (action) void move(job, action.next);
                                }}
                            />
                        ))}
                    </>
                ) : null}

                {history.length ? (
                    <>
                        <Text
                            style={{
                                ...typography.h4,
                                color: colors.textPrimary,
                                marginTop: spacing[4],
                                marginBottom: spacing[3],
                            }}
                        >
                            History
                        </Text>
                        {history.slice(0, 10).map((job) => (
                            <Pressable
                                key={job.id}
                                accessibilityRole="button"
                                onPress={() => router.push(`/job/${job.id}`)}
                                style={{
                                    flexDirection: "row",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    gap: spacing[3],
                                    paddingVertical: spacing[3],
                                    borderBottomWidth: 1,
                                    borderBottomColor: colors.border,
                                }}
                            >
                                <View style={{ flex: 1 }}>
                                    <Text
                                        style={{
                                            ...typography.captionMedium,
                                            color: colors.textPrimary,
                                        }}
                                        numberOfLines={1}
                                    >
                                        {job.service}
                                    </Text>
                                    <Text style={{ ...typography.tiny, color: colors.textMuted }}>
                                        {timeAgo(job.createdAt)} · {JOB_STATUS_META[job.status].label}
                                    </Text>
                                </View>
                                <Text
                                    style={{
                                        ...typography.captionMedium,
                                        color:
                                            job.status === "completed"
                                                ? colors.success
                                                : colors.textMuted,
                                    }}
                                >
                                    {naira(job.artisanPayout ?? 0)}
                                </Text>
                            </Pressable>
                        ))}
                    </>
                ) : null}
            </ScrollView>
        </Screen>
    );
}
