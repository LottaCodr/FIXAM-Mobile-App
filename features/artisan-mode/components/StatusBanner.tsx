import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

type Tone = "success" | "warning" | "error" | "info";

const ICONS: Record<Tone, keyof typeof Ionicons.glyphMap> = {
    success: "shield-checkmark",
    warning: "time-outline",
    error: "alert-circle-outline",
    info: "information-circle-outline",
};

export function StatusBanner({
    tone,
    title,
    body,
    actionLabel,
    onAction,
    loading,
}: {
    tone: Tone;
    title: string;
    body: string;
    actionLabel?: string;
    onAction?: () => void;
    loading?: boolean;
}) {
    const { colors, spacing, radius, typography } = useTheme();

    const palette = {
        success: { bg: colors.successSoft, fg: colors.success },
        warning: { bg: colors.warningSoft, fg: colors.accentDark },
        error: { bg: colors.errorSoft, fg: colors.error },
        info: { bg: colors.infoSoft, fg: colors.info },
    }[tone];

    return (
        <View
            accessibilityRole="summary"
            accessibilityLabel={`${title}. ${body}`}
            style={{
                backgroundColor: palette.bg,
                borderRadius: radius.lg,
                padding: spacing[4],
                marginBottom: spacing[4],
            }}
        >
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
                <Ionicons name={ICONS[tone]} size={20} color={palette.fg} />
                <Text style={{ ...typography.h4, color: palette.fg, flex: 1 }}>{title}</Text>
            </View>
            <Text
                style={{
                    ...typography.caption,
                    color: colors.textSecondary,
                    marginTop: spacing[2],
                    lineHeight: 18,
                }}
            >
                {body}
            </Text>
            {actionLabel && onAction ? (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={actionLabel}
                    disabled={loading}
                    onPress={onAction}
                    style={({ pressed }) => ({
                        marginTop: spacing[3],
                        alignSelf: "flex-start",
                        paddingVertical: spacing[2],
                        paddingHorizontal: spacing[4],
                        borderRadius: radius.full,
                        backgroundColor: palette.fg,
                        opacity: loading ? 0.6 : pressed ? 0.85 : 1,
                    })}
                >
                    <Text style={{ ...typography.captionMedium, color: "#fff" }}>
                        {loading ? "Submitting…" : actionLabel}
                    </Text>
                </Pressable>
            ) : null}
        </View>
    );
}
