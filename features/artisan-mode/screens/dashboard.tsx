import { AppHeader } from "@/components/layout/header";
import { Screen } from "@/components/layout/Screen";
import { AppButton } from "@/components/ui/buttons";
import { Loader } from "@/components/ui/loader";
import { StatusBanner } from "@/features/artisan-mode/components/StatusBanner";
import { profileCompleteness, verificationCopy } from "@/features/artisan-mode/types";
import { JOB_STATUS_META } from "@/features/jobs/status";
import { isBackendConfigured } from "@/lib/env";
import { useArtisanModeStore } from "@/store/artisan-mode.store";
import { useAuthStore } from "@/store/auth.store";
import { useUIStore } from "@/store/ui.store";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Switch, Text, View } from "react-native";

function naira(value: number) {
    return `₦${Math.round(value).toLocaleString("en-NG")}`;
}

export default function ArtisanDashboardScreen() {
    const { colors, spacing, radius, typography } = useTheme();
    const router = useRouter();
    const showToast = useUIStore((s) => s.showToast);
    const user = useAuthStore((s) => s.user);

    const profile = useArtisanModeStore((s) => s.profile);
    const status = useArtisanModeStore((s) => s.status);
    const error = useArtisanModeStore((s) => s.error);
    const jobs = useArtisanModeStore((s) => s.jobs);
    const earnings = useArtisanModeStore((s) => s.earnings);
    const togglingOnline = useArtisanModeStore((s) => s.togglingOnline);
    const load = useArtisanModeStore((s) => s.load);
    const toggleOnline = useArtisanModeStore((s) => s.toggleOnline);
    const submitForVerification = useArtisanModeStore((s) => s.submitForVerification);
    const refreshJobs = useArtisanModeStore((s) => s.refreshJobs);
    const refreshEarnings = useArtisanModeStore((s) => s.refreshEarnings);

    const [refreshing, setRefreshing] = useState(false);
    const [submittingReview, setSubmittingReview] = useState(false);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        if (!profile) return;
        void refreshJobs();
        void refreshEarnings();
    }, [profile, refreshJobs, refreshEarnings]);

    const onRefresh = async () => {
        setRefreshing(true);
        await load({ force: true });
        await Promise.all([refreshJobs(), refreshEarnings()]);
        setRefreshing(false);
    };

    const askForReview = async () => {
        setSubmittingReview(true);
        const result = await submitForVerification();
        setSubmittingReview(false);
        showToast(
            result.ok ? "Sent for review — usually under 48 hours." : (result.message ?? "Failed"),
            result.ok ? "success" : "error",
        );
    };

    if (status === "loading" && !profile) {
        return (
            <Screen padded={false}>
                <AppHeader title="Artisan workspace" />
                <Loader label="Loading your artisan profile…" />
            </Screen>
        );
    }

    if (!profile) {
        return (
            <Screen padded={false}>
                <AppHeader title="Artisan workspace" />
                <ScrollView contentContainerStyle={{ padding: spacing[4] }}>
                    {error ? (
                        <StatusBanner
                            tone="error"
                            title="We couldn't load your profile"
                            body={error}
                            actionLabel="Try again"
                            onAction={() => void load({ force: true })}
                        />
                    ) : null}

                    <View
                        style={{
                            backgroundColor: colors.surface,
                            borderRadius: radius.xl,
                            padding: spacing[6],
                            borderWidth: 1,
                            borderColor: colors.border,
                            alignItems: "center",
                        }}
                    >
                        <View
                            style={{
                                width: 64,
                                height: 64,
                                borderRadius: radius.full,
                                backgroundColor: colors.primaryLight,
                                alignItems: "center",
                                justifyContent: "center",
                                marginBottom: spacing[4],
                            }}
                        >
                            <Ionicons name="hammer-outline" size={28} color={colors.primary} />
                        </View>
                        <Text
                            style={{
                                ...typography.h3,
                                color: colors.textPrimary,
                                textAlign: "center",
                            }}
                        >
                            {user?.name ? `Hello ${user.name.split(" ")[0]}` : "Hello"}
                        </Text>
                        <Text
                            style={{
                                ...typography.caption,
                                color: colors.textSecondary,
                                textAlign: "center",
                                marginTop: spacing[2],
                                marginBottom: spacing[5],
                                lineHeight: 18,
                            }}
                        >
                            You don't have an artisan profile yet. Register once, get verified, and
                            start receiving paid job requests in your area.
                        </Text>
                        <AppButton
                            label="Register in 60 seconds"
                            onPress={() => router.push("/artisan-workspace/quick")}
                        />
                        <View style={{ height: spacing[3] }} />
                        <AppButton
                            label="What being an artisan involves"
                            variant="outline"
                            onPress={() => router.push("/artisan-workspace/become")}
                        />
                    </View>
                </ScrollView>
            </Screen>
        );
    }

    const copy = verificationCopy(profile.verificationStatus);
    const completeness = profileCompleteness(profile);
    const incoming = jobs.filter((job) => job.status === "requested");
    const active = jobs.filter((job) =>
        ["accepted", "en_route", "arrived", "in_progress"].includes(job.status),
    );
    const recent = jobs.slice(0, 3);

    return (
        <Screen padded={false}>
            <AppHeader
                title="Artisan workspace"
                subtitle={`${profile.name} · ${profile.isActive ? "Visible" : "Hidden"}`}
                right={
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Edit profile"
                        onPress={() => router.push("/artisan-workspace/edit")}
                        style={{
                            width: 40,
                            height: 40,
                            borderRadius: 20,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: colors.neutral[100],
                        }}
                    >
                        <Ionicons name="create-outline" size={20} color={colors.textPrimary} />
                    </Pressable>
                }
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
                        body="No Supabase keys are configured, so this workspace is showing local data. Registrations will not be saved."
                    />
                ) : null}

                <StatusBanner
                    tone={copy.tone}
                    title={copy.label}
                    body={
                        profile.verificationStatus === "rejected" && profile.verificationNote
                            ? `${copy.body} Reviewer note: ${profile.verificationNote}`
                            : copy.body
                    }
                    actionLabel={
                        profile.verificationStatus === "unsubmitted" ||
                        profile.verificationStatus === "rejected"
                            ? "Submit for review"
                            : undefined
                    }
                    onAction={askForReview}
                    loading={submittingReview}
                />

                <View
                    style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        backgroundColor: colors.surface,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        paddingVertical: spacing[3],
                        paddingHorizontal: spacing[4],
                        marginBottom: spacing[4],
                    }}
                >
                    <View style={{ flex: 1, paddingRight: spacing[3] }}>
                        <Text style={{ ...typography.h4, color: colors.textPrimary }}>
                            {profile.online ? "You're available" : "You're offline"}
                        </Text>
                        <Text style={{ ...typography.caption, color: colors.textSecondary }}>
                            {profile.online
                                ? "New job requests can reach you now."
                                : "Turn this on when you can take work today."}
                        </Text>
                    </View>
                    <Switch
                        accessibilityLabel="Available for jobs"
                        value={profile.online}
                        disabled={togglingOnline}
                        onValueChange={() => {
                            void toggleOnline().then((result) => {
                                if (!result.ok) {
                                    showToast(result.message ?? "Could not update", "error");
                                }
                            });
                        }}
                        trackColor={{ true: colors.primaryMid, false: colors.neutral[300] }}
                        thumbColor="#fff"
                    />
                </View>

                <View style={{ flexDirection: "row", gap: spacing[3], marginBottom: spacing[4] }}>
                    {[
                        { label: "Available", value: earnings ? naira(earnings.available) : "—" },
                        { label: "In escrow", value: earnings ? naira(earnings.inEscrow) : "—" },
                        { label: "Jobs done", value: String(profile.jobsDone) },
                    ].map((tile) => (
                        <View
                            key={tile.label}
                            style={{
                                flex: 1,
                                backgroundColor: colors.surface,
                                borderRadius: radius.lg,
                                borderWidth: 1,
                                borderColor: colors.border,
                                padding: spacing[3],
                            }}
                        >
                            <Text style={{ ...typography.tiny, color: colors.textMuted }}>
                                {tile.label}
                            </Text>
                            <Text
                                style={{
                                    ...typography.h4,
                                    color: colors.textPrimary,
                                    marginTop: spacing[1],
                                }}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                            >
                                {tile.value}
                            </Text>
                        </View>
                    ))}
                </View>

                <View
                    style={{
                        backgroundColor: colors.surface,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        padding: spacing[4],
                        marginBottom: spacing[4],
                    }}
                >
                    <View
                        style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            marginBottom: spacing[2],
                        }}
                    >
                        <Text style={{ ...typography.h4, color: colors.textPrimary }}>
                            Profile strength
                        </Text>
                        <Text style={{ ...typography.captionMedium, color: colors.primaryDark }}>
                            {completeness}%
                        </Text>
                    </View>
                    <View
                        accessibilityRole="progressbar"
                        accessibilityValue={{ min: 0, max: 100, now: completeness }}
                        style={{
                            height: 8,
                            borderRadius: radius.full,
                            backgroundColor: colors.neutral[100],
                            overflow: "hidden",
                        }}
                    >
                        <View
                            style={{
                                width: `${completeness}%`,
                                height: "100%",
                                backgroundColor:
                                    completeness > 79 ? colors.success : colors.primaryMid,
                            }}
                        />
                    </View>
                    <Text
                        style={{
                            ...typography.caption,
                            color: colors.textSecondary,
                            marginTop: spacing[2],
                            lineHeight: 18,
                        }}
                    >
                        Complete profiles rank higher in search. Add a photo, an ID and a payout
                        account to reach 100%.
                    </Text>
                    <View style={{ height: spacing[3] }} />
                    <AppButton
                        label="Improve my profile"
                        variant="secondary"
                        size="md"
                        onPress={() => router.push("/artisan-workspace/edit")}
                    />
                </View>

                <View style={{ flexDirection: "row", gap: spacing[3], marginBottom: spacing[4] }}>
                    <View style={{ flex: 1 }}>
                        <AppButton
                            label={`Requests${incoming.length ? ` (${incoming.length})` : ""}`}
                            variant="primary"
                            size="md"
                            onPress={() => router.push("/artisan-workspace/requests")}
                        />
                    </View>
                    <View style={{ flex: 1 }}>
                        <AppButton
                            label="Payout account"
                            variant="outline"
                            size="md"
                            onPress={() => router.push("/payout-account")}
                        />
                    </View>
                </View>

                <AppButton
                    label="Portfolio photos"
                    variant="outline"
                    size="md"
                    icon={<Ionicons name="images-outline" size={18} color={colors.textPrimary} />}
                    onPress={() => router.push("/artisan-workspace/portfolio")}
                    style={{ marginBottom: spacing[4] }}
                />

                <Text
                    style={{
                        ...typography.h4,
                        color: colors.textPrimary,
                        marginBottom: spacing[3],
                    }}
                >
                    Recent jobs
                </Text>

                {recent.length === 0 ? (
                    <View
                        style={{
                            backgroundColor: colors.surface,
                            borderRadius: radius.lg,
                            borderWidth: 1,
                            borderColor: colors.border,
                            padding: spacing[5],
                            alignItems: "center",
                        }}
                    >
                        <Ionicons name="briefcase-outline" size={24} color={colors.textMuted} />
                        <Text
                            style={{
                                ...typography.caption,
                                color: colors.textSecondary,
                                textAlign: "center",
                                marginTop: spacing[2],
                            }}
                        >
                            No jobs yet. Go available and keep your profile complete — requests come
                            from customers searching your trade in your area.
                        </Text>
                    </View>
                ) : (
                    recent.map((job) => {
                        const meta = JOB_STATUS_META[job.status];
                        return (
                            <Pressable
                                key={job.id}
                                accessibilityRole="button"
                                onPress={() => router.push(`/job/${job.id}`)}
                                style={{
                                    backgroundColor: colors.surface,
                                    borderRadius: radius.lg,
                                    borderWidth: 1,
                                    borderColor: colors.border,
                                    padding: spacing[4],
                                    marginBottom: spacing[3],
                                }}
                            >
                                <View
                                    style={{
                                        flexDirection: "row",
                                        justifyContent: "space-between",
                                        gap: spacing[2],
                                    }}
                                >
                                    <Text
                                        style={{
                                            ...typography.bodyMedium,
                                            color: colors.textPrimary,
                                            flex: 1,
                                        }}
                                        numberOfLines={1}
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
                                    }}
                                    numberOfLines={1}
                                >
                                    {job.address}
                                </Text>
                                <Text
                                    style={{
                                        ...typography.captionMedium,
                                        color: colors.primaryDark,
                                        marginTop: spacing[2],
                                    }}
                                >
                                    You earn {naira(job.artisanPayout ?? 0)}
                                </Text>
                            </Pressable>
                        );
                    })
                )}

                {active.length ? (
                    <Text
                        style={{
                            ...typography.caption,
                            color: colors.textMuted,
                            textAlign: "center",
                            marginTop: spacing[2],
                        }}
                    >
                        {active.length} job{active.length === 1 ? "" : "s"} in progress
                    </Text>
                ) : null}
            </ScrollView>
        </Screen>
    );
}
