import { Ionicons } from "@expo/vector-icons";
import { tokens } from "@/theme/tokens";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

type Props = {
    children: ReactNode;
    /** Shown in the fallback so support can ask for it. */
    screenName?: string;
};

type State = {
    error: Error | null;
    info: ErrorInfo | null;
};

/**
 * Last line of defence for render-time crashes.
 *
 * Expo Router already catches route-level errors in development, but a release
 * build shows a white screen — which reads as "the app is broken" to a customer
 * mid-job. This boundary shows a recovery path instead, and keeps the error
 * text copyable so it can be sent to support without a debugger.
 */
export class ErrorBoundary extends Component<Props, State> {
    state: State = { error: null, info: null };

    static getDerivedStateFromError(error: Error): State {
        return { error, info: null };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        this.setState({ info });
        // Console is the only sink that survives a release build without a
        // third-party crash reporter wired in. Keep it structured.
        console.error("[FixAm] render error", {
            screen: this.props.screenName ?? "unknown",
            message: error.message,
            stack: error.stack?.split("\n").slice(0, 8).join("\n"),
            componentStack: info.componentStack?.split("\n").slice(0, 8).join("\n"),
        });
    }

    private reset = () => this.setState({ error: null, info: null });

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;

        const { colors, spacing, radius, typography } = tokens;

        return (
            <View
                style={{
                    flex: 1,
                    backgroundColor: colors.background,
                    paddingTop: spacing[16],
                    paddingHorizontal: spacing[5],
                }}
            >
                <ScrollView contentContainerStyle={{ paddingBottom: spacing[10] }}>
                    <View
                        style={{
                            width: 56,
                            height: 56,
                            borderRadius: radius.full,
                            backgroundColor: colors.errorSoft,
                            alignItems: "center",
                            justifyContent: "center",
                            marginBottom: spacing[4],
                        }}
                    >
                        <Ionicons name="alert-circle" size={28} color={colors.error} />
                    </View>

                    <Text style={{ ...typography.h2, color: colors.textPrimary }}>
                        Something went wrong
                    </Text>
                    <Text
                        style={{
                            ...typography.body,
                            color: colors.textSecondary,
                            marginTop: spacing[2],
                        }}
                    >
                        Your data is safe. Try again — if it keeps happening, send this message to
                        support and we will fix it.
                    </Text>

                    <Pressable
                        accessibilityRole="button"
                        onPress={this.reset}
                        style={({ pressed }) => ({
                            marginTop: spacing[5],
                            height: 54,
                            borderRadius: radius.md,
                            backgroundColor: colors.primary,
                            alignItems: "center",
                            justifyContent: "center",
                            opacity: pressed ? 0.88 : 1,
                        })}
                    >
                        <Text style={{ ...typography.button, color: "#fff" }}>Try again</Text>
                    </Pressable>

                    <View
                        style={{
                            marginTop: spacing[4],
                            padding: spacing[3],
                            borderRadius: radius.md,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: colors.border,
                        }}
                    >
                        <Text
                            selectable
                            style={{ ...typography.tiny, color: colors.textMuted, lineHeight: 16 }}
                        >
                            {this.props.screenName ? `Screen: ${this.props.screenName}\n` : ""}
                            {error.message}
                        </Text>
                    </View>
                </ScrollView>
            </View>
        );
    }
}
