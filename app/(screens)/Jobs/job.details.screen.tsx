import { Screen } from "@/components/layout/Screen";
import ArtisanSummary from "@/features/artisans/components/artisan.summary";
import JobIdPill from "@/features/jobs/components/job.id.pill";
import JobPhoto from "@/features/jobs/components/job.photo";
import { PaymentCard } from "@/features/jobs/components/payment.card";
import { Section } from "@/features/jobs/components/section";
import StatusPills from "@/features/jobs/components/status.pills";
import { StickyActions } from "@/features/jobs/components/sticky.actions";
import { useArtisan } from "@/lib/use-artisan";
import { useJobStore } from "@/store/job.store";
import { useMessageStore } from "@/store/message.store";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";

export default function JobDetailsScreen() {
    const theme = useTheme();
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id?: string }>();
    const jobId = Array.isArray(id) ? id[0] : id;
    const job = useJobStore((s) => s.jobs.find((j) => j.id === jobId));
    const artisan = useArtisan(job?.artisanId);
    const ensureConversation = useMessageStore((s) => s.ensureConversation);

    if (!job || !artisan) {
        return (
            <Screen padded={false}>
                <View
                    style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: theme.spacing[4],
                        padding: theme.spacing[4],
                    }}
                >
                    <Pressable onPress={() => router.back()} hitSlop={12}>
                        <Ionicons name="arrow-back" size={24} color={theme.colors.textPrimary} />
                    </Pressable>
                    <Text style={{ ...theme.typography.h3 }}>Job Details</Text>
                </View>
                <View style={{ padding: 24 }}>
                    <Text style={{ color: theme.colors.textSecondary }}>
                        We couldn’t find that job.
                    </Text>
                </View>
            </Screen>
        );
    }

    return (
        <Screen padded={false}>
            <View
                style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: theme.spacing[4],
                }}
            >
                <Pressable onPress={() => router.back()} hitSlop={12}>
                    <Ionicons name="arrow-back" size={24} color={theme.colors.textPrimary} />
                </Pressable>
                <Text style={{ ...theme.typography.h3 }}>Job Details</Text>
                <Pressable
                    onPress={() => router.push(`/job/${job.id}`)}
                    hitSlop={12}
                    accessibilityLabel="Open live tracking"
                >
                    <Ionicons
                        name="navigate-outline"
                        size={22}
                        color={theme.colors.textPrimary}
                    />
                </Pressable>
            </View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingHorizontal: theme.spacing[4],
                    paddingBottom: 180,
                }}
            >
                <View
                    style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: theme.spacing[3],
                        marginBottom: theme.spacing[5],
                    }}
                >
                    <StatusPills status={job.status} />
                    <JobIdPill id={job.id} />
                </View>

                <ArtisanSummary artisan={artisan} />

                <Section title="Service Provided">{job.description}</Section>

                <Section title="Location">{job.address}</Section>

                {job.photos.length > 0 ? (
                    <>
                        <Text
                            style={{
                                ...theme.typography.h4,
                                marginTop: theme.spacing[6],
                                marginBottom: theme.spacing[3],
                            }}
                        >
                            Job Photos
                        </Text>
                        <View style={{ flexDirection: "row", gap: theme.spacing[3] }}>
                            {job.photos.map((uri) => (
                                <JobPhoto key={uri} uri={uri} />
                            ))}
                        </View>
                    </>
                ) : null}

                <PaymentCard
                    serviceFee={job.amount}
                    partsAmount={job.partsAmount}
                    date={job.createdAt}
                />
            </ScrollView>

            <StickyActions
                primaryLabel="Track job"
                onPrimary={() => router.push(`/job/${job.id}`)}
                secondaryLabel="Message artisan"
                onSecondary={() => {
                    void ensureConversation(artisan.id)
                        .then((conversationId) => router.push(`/chat/${conversationId}`))
                        .catch(() => console.warn("Could not open conversation"));
                }}
                hint={job.scheduledLabel}
            />
        </Screen>
    );
}
