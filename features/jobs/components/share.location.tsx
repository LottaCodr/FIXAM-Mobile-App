import type { Job } from "@/features/jobs/types";
import { useShareLocation } from "@/features/jobs/use-share-location";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Text, View } from "react-native";

/**
 * Artisan-side status strip. The broadcast itself runs from `useShareLocation`;
 * this only tells the artisan whether the customer can see them right now —
 * silently failing location is the kind of thing that turns into a phone call.
 */
export function ShareLocationCard({ job }: { job: Job }) {
    const { colors, spacing, radius, typography } = useTheme();
    const { state, lastSentAt } = useShareLocation(job);

    const config = {
        idle: {
            icon: "location-outline" as const,
            tint: colors.textSecondary,
            title: "Location sharing starts when you set off",
            body: "The customer sees you move on their screen once the job is live.",
        },
        requesting: {
            icon: "navigate-outline" as const,
            tint: colors.primary,
            title: "Starting location sharing…",
            body: "Allow location access so the customer can follow your approach.",
        },
        sharing: {
            icon: "navigate" as const,
            tint: colors.success,
            title: "Sharing your live location",
            body: lastSentAt
                ? "The customer can see you approaching. Updates stop when the job closes."
                : "Waiting for the first position fix…",
        },
        denied: {
            icon: "alert-circle-outline" as const,
            tint: colors.error,
            title: "Location is off",
            body: "Customers can't see you approach. Turn on location for FixAm in Settings, then reopen this job.",
        },
        error: {
            icon: "cloud-offline-outline" as const,
            tint: colors.warning,
            title: "Location isn't reaching the customer",
            body: "Check your connection. We'll keep retrying while this job is open.",
        },
        unavailable: {
            icon: "construct-outline" as const,
            tint: colors.textSecondary,
            title: "Live location is off in preview builds",
            body: "Connect Supabase keys to see the real thing.",
        },
    }[state];

    return (
        <View
            style={{
                flexDirection: "row",
                gap: spacing[3],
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
                    width: 36,
                    height: 36,
                    borderRadius: radius.full,
                    backgroundColor: colors.primaryLight,
                    alignItems: "center",
                    justifyContent: "center",
                }}
            >
                {state === "requesting" ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                    <Ionicons name={config.icon} size={18} color={config.tint} />
                )}
            </View>
            <View style={{ flex: 1 }}>
                <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>
                    {config.title}
                </Text>
                <Text
                    style={{
                        ...typography.caption,
                        color: colors.textSecondary,
                        marginTop: 2,
                        lineHeight: 17,
                    }}
                >
                    {config.body}
                </Text>
            </View>
        </View>
    );
}
