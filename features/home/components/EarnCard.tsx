import { useArtisanModeStore } from "@/store/artisan-mode.store";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";

/**
 * Supply-side entry point for customers. Deliberately small and low on the
 * page: it should be findable, not pushy. Hidden once the user has an artisan
 * profile loaded, so it never advertises something they already did.
 */
export function EarnCard() {
    const { colors, spacing, radius, typography } = useTheme();
    const router = useRouter();
    const profile = useArtisanModeStore((s) => s.profile);

    if (profile) return null;

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel="Register as an artisan in 60 seconds"
            onPress={() => router.push("/artisan-workspace/quick")}
            style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: spacing[3],
                backgroundColor: colors.surface,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing[4],
                marginTop: spacing[5],
                opacity: pressed ? 0.9 : 1,
            })}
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
                <Ionicons name="construct-outline" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
                <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>
                    Have a skill? Earn on FixAm
                </Text>
                <Text
                    style={{ ...typography.caption, color: colors.textSecondary, marginTop: 2 }}
                >
                    Register as an artisan in 60 seconds — add your ID later
                </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
    );
}
