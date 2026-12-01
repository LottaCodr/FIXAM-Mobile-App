import { configIssues } from "@/lib/env";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

/**
 * Visible only when the build is missing configuration that breaks the app.
 * A demo build without Supabase keys is a support ticket waiting to happen —
 * better to say so on screen than to fail silently on every request.
 */
export function ConfigBanner() {
    const { colors, spacing, radius, typography } = useTheme();
    const [expanded, setExpanded] = useState(false);
    const [dismissed, setDismissed] = useState(false);

    const issues = configIssues().filter((issue) => issue.severity === "fatal");
    if (!issues.length || dismissed) return null;

    return (
        <View
            style={{
                backgroundColor: colors.warningSoft,
                borderBottomWidth: 1,
                borderBottomColor: colors.warning,
                paddingHorizontal: spacing[4],
                paddingVertical: spacing[2],
            }}
        >
            <Pressable
                accessibilityRole="button"
                accessibilityLabel="Show configuration details"
                onPress={() => setExpanded((value) => !value)}
                style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}
            >
                <Ionicons name="warning-outline" size={16} color={colors.accentDark} />
                <Text
                    style={{ ...typography.captionMedium, color: colors.accentDark, flex: 1 }}
                    numberOfLines={expanded ? undefined : 2}
                >
                    {expanded
                        ? `${issues.length} configuration issue${issues.length > 1 ? "s" : ""}: ${issues
                              .map((issue) => issue.key)
                              .join(", ")}`
                        : "FixAm is not connected to a backend in this build — running in preview mode."}
                </Text>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss configuration warning"
                    hitSlop={10}
                    onPress={() => setDismissed(true)}
                >
                    <Ionicons name="close" size={16} color={colors.accentDark} />
                </Pressable>
            </Pressable>

            {expanded ? (
                <View
                    style={{
                        marginTop: spacing[2],
                        backgroundColor: colors.surface,
                        borderRadius: radius.sm,
                        padding: spacing[3],
                        gap: spacing[1],
                    }}
                >
                    {issues.map((issue) => (
                        <Text
                            key={issue.key}
                            style={{ ...typography.tiny, color: colors.textSecondary, lineHeight: 16 }}
                        >
                            {issue.key} — {issue.message}
                        </Text>
                    ))}
                </View>
            ) : null}
        </View>
    );
}
