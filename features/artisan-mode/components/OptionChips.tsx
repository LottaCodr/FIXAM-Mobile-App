import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

type BaseProps = {
    options: readonly string[];
    label?: string;
    error?: string;
    columns?: 2 | 3;
};

type SingleProps = BaseProps & {
    mode: "single";
    value: string | null;
    onChange: (value: string) => void;
};

type MultiProps = BaseProps & {
    mode: "multi";
    value: string[];
    onChange: (value: string[]) => void;
};

export function OptionChips(props: SingleProps | MultiProps) {
    const { colors, spacing, radius, typography } = useTheme();
    const { options, label, error, columns = 2 } = props;

    const isSelected = (option: string) =>
        props.mode === "single" ? props.value === option : props.value.includes(option);

    const toggle = (option: string) => {
        if (props.mode === "single") {
            props.onChange(option);
            return;
        }
        props.onChange(
            props.value.includes(option)
                ? props.value.filter((value) => value !== option)
                : [...props.value, option],
        );
    };

    return (
        <View style={{ marginBottom: spacing[4] }}>
            {label ? (
                <Text
                    style={{
                        ...typography.captionMedium,
                        color: colors.textPrimary,
                        marginBottom: spacing[2],
                    }}
                >
                    {label}
                </Text>
            ) : null}

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing[2] }}>
                {options.map((option) => {
                    const selected = isSelected(option);
                    return (
                        <Pressable
                            key={option}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            accessibilityLabel={option}
                            onPress={() => toggle(option)}
                            style={({ pressed }) => ({
                                width: columns === 3 ? "31.5%" : "48.5%",
                                minHeight: 44,
                                paddingHorizontal: spacing[3],
                                paddingVertical: spacing[2],
                                borderRadius: radius.md,
                                borderWidth: 1.5,
                                borderColor: selected ? colors.primary : colors.border,
                                backgroundColor: selected ? colors.primaryLight : colors.surface,
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: spacing[2],
                                opacity: pressed ? 0.85 : 1,
                            })}
                        >
                            <Text
                                style={{
                                    flex: 1,
                                    ...typography.captionMedium,
                                    color: selected ? colors.primaryDark : colors.textPrimary,
                                }}
                                numberOfLines={2}
                            >
                                {option}
                            </Text>
                            {selected ? (
                                <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                            ) : null}
                        </Pressable>
                    );
                })}
            </View>

            {error ? (
                <Text style={{ ...typography.caption, color: colors.error, marginTop: spacing[1] }}>
                    {error}
                </Text>
            ) : null}
        </View>
    );
}
