import { AppHeader } from "@/components/layout/header";
import { Screen } from "@/components/layout/Screen";
import { AppButton } from "@/components/ui/buttons";
import { useArtisanModeStore } from "@/store/artisan-mode.store";
import { useAuthStore } from "@/store/auth.store";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ScrollView, Text, View } from "react-native";

const BENEFITS: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }[] = [
    {
        icon: "shield-checkmark-outline",
        title: "A profile customers trust",
        body: "We verify your ID once, then your tier is earned from finished jobs — not from how loud you advertise.",
    },
    {
        icon: "lock-closed-outline",
        title: "Paid through escrow",
        body: "The customer pays FixAm before the work starts. The money is yours the moment they sign off — no chasing cash.",
    },
    {
        icon: "calendar-outline",
        title: "Bookings that fit your week",
        body: "Set the days you work and how far you travel. You only see job requests that match.",
    },
];

const REQUIREMENTS = [
    "A government ID (NIN slip, driver's licence, voter's card or passport)",
    "A phone number customers can reach you on",
    "The area you cover and how far you'll travel",
    "A price range for the jobs you take",
    "A bank account for payouts (you can add it after registering)",
];

export default function BecomeArtisanScreen() {
    const { colors, spacing, radius, typography, shadow } = useTheme();
    const router = useRouter();
    const user = useAuthStore((s) => s.user);
    const startApplication = useArtisanModeStore((s) => s.startApplication);

    const begin = () => {
        startApplication({
            name: user?.name ?? "",
            phone: user?.phone ?? "",
            location: user?.location ?? "",
        });
        router.push("/artisan-workspace/apply");
    };

    return (
        <Screen padded={false}>
            <AppHeader title="Work with FixAm" subtitle="Artisan registration" />
            <ScrollView contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[10] }}>
                <View
                    style={[
                        {
                            backgroundColor: colors.primary,
                            borderRadius: radius.xl,
                            padding: spacing[5],
                            marginBottom: spacing[5],
                        },
                        shadow.md,
                    ]}
                >
                    <Ionicons name="construct-outline" size={28} color="#fff" />
                    <Text
                        style={{
                            ...typography.h2,
                            color: "#fff",
                            marginTop: spacing[3],
                            marginBottom: spacing[2],
                        }}
                    >
                        Get paid for work you already do.
                    </Text>
                    <Text style={{ ...typography.body, color: "rgba(255,255,255,0.86)" }}>
                        Five short steps, about four minutes. You can save your profile and finish
                        verification later.
                    </Text>
                </View>

                {BENEFITS.map((benefit) => (
                    <View
                        key={benefit.title}
                        style={{
                            flexDirection: "row",
                            gap: spacing[3],
                            backgroundColor: colors.surface,
                            borderRadius: radius.lg,
                            padding: spacing[4],
                            marginBottom: spacing[3],
                            borderWidth: 1,
                            borderColor: colors.border,
                        }}
                    >
                        <View
                            style={{
                                width: 40,
                                height: 40,
                                borderRadius: radius.full,
                                backgroundColor: colors.primaryLight,
                                alignItems: "center",
                                justifyContent: "center",
                            }}
                        >
                            <Ionicons name={benefit.icon} size={20} color={colors.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={{ ...typography.h4, color: colors.textPrimary }}>
                                {benefit.title}
                            </Text>
                            <Text
                                style={{
                                    ...typography.caption,
                                    color: colors.textSecondary,
                                    marginTop: spacing[1],
                                    lineHeight: 18,
                                }}
                            >
                                {benefit.body}
                            </Text>
                        </View>
                    </View>
                ))}

                <Text
                    style={{
                        ...typography.h3,
                        color: colors.textPrimary,
                        marginTop: spacing[3],
                        marginBottom: spacing[3],
                    }}
                >
                    What you'll need
                </Text>

                <View
                    style={{
                        backgroundColor: colors.surface,
                        borderRadius: radius.lg,
                        padding: spacing[4],
                        borderWidth: 1,
                        borderColor: colors.border,
                        marginBottom: spacing[5],
                    }}
                >
                    <Text
                        style={{
                            ...typography.captionMedium,
                            color: colors.textPrimary,
                            marginBottom: spacing[3],
                        }}
                    >
                        Helpful, not mandatory — you can add these from your workspace
                    </Text>
                    {REQUIREMENTS.map((item, index) => (
                        <View
                            key={item}
                            style={{
                                flexDirection: "row",
                                gap: spacing[2],
                                marginBottom: index === REQUIREMENTS.length - 1 ? 0 : spacing[3],
                            }}
                        >
                            <Ionicons
                                name="checkmark-circle-outline"
                                size={18}
                                color={colors.primaryMid}
                                style={{ marginTop: 1 }}
                            />
                            <Text
                                style={{
                                    ...typography.caption,
                                    color: colors.textSecondary,
                                    flex: 1,
                                    lineHeight: 18,
                                }}
                            >
                                {item}
                            </Text>
                        </View>
                    ))}
                </View>

                <View
                    style={{
                        backgroundColor: colors.accentSoft,
                        borderRadius: radius.lg,
                        padding: spacing[4],
                        marginBottom: spacing[5],
                    }}
                >
                    <Text style={{ ...typography.captionMedium, color: colors.accentDark }}>
                        What the money looks like
                    </Text>
                    <Text
                        style={{
                            ...typography.caption,
                            color: colors.textSecondary,
                            marginTop: spacing[1],
                            lineHeight: 18,
                        }}
                    >
                        FixAm takes 10% of a completed job. On a ₦7,500 repair you keep about
                        ₦6,700 after payment processing — released from escrow as soon as the
                        customer signs off.
                    </Text>
                </View>

                <AppButton
                    label="Register in 60 seconds"
                    onPress={() => router.push("/artisan-workspace/quick")}
                />
                <View style={{ height: spacing[3] }} />
                <AppButton
                    label="Answer the full 5-step application"
                    variant="secondary"
                    onPress={begin}
                />
                <View style={{ height: spacing[3] }} />
                <AppButton
                    label="I already have an artisan profile"
                    variant="outline"
                    onPress={() => router.replace("/artisan-workspace")}
                />

                <Text
                    style={{
                        ...typography.tiny,
                        color: colors.textMuted,
                        textAlign: "center",
                        marginTop: spacing[5],
                        lineHeight: 16,
                    }}
                >
                    Your ID is stored privately and seen only by the FixAm review team. Customers
                    only ever see your public profile.
                </Text>
            </ScrollView>
        </Screen>
    );
}
