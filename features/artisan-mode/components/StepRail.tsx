import { DRAFT_STEPS } from "@/features/artisan-mode/types";
import { useTheme } from "@/theme/useTheme";
import { Text, View } from "react-native";

/**
 * Horizontal progress rail for the 5-step artisan application.
 * Purely presentational — navigation lives in the screen.
 */
export function StepRail({ index }: { index: number }) {
    const { colors, spacing, radius, typography } = useTheme();

    return (
        <View style={{ marginBottom: spacing[4] }}>
            <View style={{ flexDirection: "row", gap: spacing[1] }}>
                {DRAFT_STEPS.map((step, i) => (
                    <View
                        key={step}
                        style={{
                            flex: 1,
                            height: 6,
                            borderRadius: radius.full,
                            backgroundColor:
                                i < index
                                    ? colors.primaryMid
                                    : i === index
                                      ? colors.primary
                                      : colors.border,
                        }}
                    />
                ))}
            </View>
            <View
                style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    marginTop: spacing[2],
                }}
            >
                <Text
                    style={{
                        ...typography.captionMedium,
                        color: colors.primaryDark,
                    }}
                    accessibilityLabel={`Step ${index + 1} of ${DRAFT_STEPS.length}`}
                >
                    Step {index + 1} of {DRAFT_STEPS.length} · {DRAFT_STEPS[index]}
                </Text>
                <Text style={{ ...typography.caption, color: colors.textMuted }}>
                    {Math.round(((index + 1) / DRAFT_STEPS.length) * 100)}%
                </Text>
            </View>
        </View>
    );
}
