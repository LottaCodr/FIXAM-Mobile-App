import { AppHeader } from "@/components/layout/header";
import { Screen } from "@/components/layout/Screen";
import { AppButton } from "@/components/ui/buttons";
import { Input } from "@/components/ui/input";
import { OptionChips } from "@/features/artisan-mode/components/OptionChips";
import { StatusBanner } from "@/features/artisan-mode/components/StatusBanner";
import { SERVICE_CATEGORIES } from "@/constants/service.categories";
import type { CategoryId } from "@/features/artisans/types";
import { useArtisanModeStore } from "@/store/artisan-mode.store";
import { useAuthStore } from "@/store/auth.store";
import { useUIStore } from "@/store/ui.store";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    Text,
    View,
} from "react-native";

const CATEGORY_LABELS = SERVICE_CATEGORIES.map((category) => category.title);

function normalizePhone(value: string) {
    return value.replace(/[^\d]/g, "");
}

/**
 * Express registration for people who are not artisans yet — including people
 * who are not on FixAm at all. Three answers (trade, name, area) create a live
 * artisan profile; the ID, portfolio and price detail can come later from the
 * workspace. The full five-step wizard stays for anyone who wants it.
 */
export default function QuickArtisanScreen() {
    const { colors, spacing, radius, typography } = useTheme();
    const router = useRouter();
    const showToast = useUIStore((s) => s.showToast);

    const profile = useArtisanModeStore((s) => s.profile);
    const quickRegister = useArtisanModeStore((s) => s.quickRegister);
    const submitting = useArtisanModeStore((s) => s.submitting);

    const user = useAuthStore((s) => s.user);
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
    const requestPhoneOtp = useAuthStore((s) => s.requestPhoneOtp);
    const verifyOtp = useAuthStore((s) => s.verifyOtp);

    const [phone, setPhone] = useState(user?.phone ?? "");
    const [code, setCode] = useState("");
    const [stage, setStage] = useState<"phone" | "code" | "details">(
        isAuthenticated ? "details" : "phone",
    );
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");

    const [categoryId, setCategoryId] = useState<CategoryId | null>(null);
    const [name, setName] = useState(user?.name ?? "");
    const [area, setArea] = useState(user?.location ?? "");
    const [priceMin, setPriceMin] = useState("");
    const [priceMax, setPriceMax] = useState("");

    const categoryTitle = useMemo(
        () => SERVICE_CATEGORIES.find((category) => category.id === categoryId)?.title ?? null,
        [categoryId],
    );

    const detailsReady = Boolean(categoryId && name.trim().length >= 2 && area.trim().length >= 3);

    const sendCode = async () => {
        const digits = normalizePhone(phone);
        if (digits.length < 10) {
            setError("Enter a valid Nigerian phone number.");
            return;
        }
        const formatted = digits.startsWith("0") ? digits : `0${digits}`;
        setError("");
        setSending(true);
        const result = await requestPhoneOtp(formatted);
        setSending(false);
        if (!result.ok) {
            setError(result.message ?? "Could not send the code.");
            return;
        }
        setPhone(formatted);
        setStage("code");
    };

    const confirmCode = async () => {
        setError("");
        setSending(true);
        const result = await verifyOtp(code);
        setSending(false);
        if (!result.ok) {
            setError(result.message ?? "That code did not work.");
            return;
        }
        setStage("details");
    };

    const submit = async () => {
        if (!categoryId || !detailsReady) return;
        setError("");
        const result = await quickRegister({
            categoryId,
            name: name.trim(),
            locationLabel: area.trim(),
            phone,
            priceMin: Number(priceMin.replace(/[^\d]/g, "")) || undefined,
            priceMax: Number(priceMax.replace(/[^\d]/g, "")) || undefined,
        });
        if (!result.ok) {
            showToast(result.message ?? "Could not create your profile.", "error");
            if (result.message?.includes("already has an artisan profile")) {
                router.replace("/artisan-workspace");
            }
            return;
        }
        showToast("You're registered. Add your ID to get the verified badge.", "success");
        router.replace("/artisan-workspace");
    };

    if (profile) {
        return (
            <Screen padded={false}>
                <AppHeader title="Quick registration" />
                <View style={{ padding: spacing[4] }}>
                    <StatusBanner
                        tone="success"
                        title="You already have an artisan profile"
                        body="Head to your workspace to set your prices, upload an ID and take jobs."
                    />
                    <View style={{ height: spacing[4] }} />
                    <AppButton
                        label="Open workspace"
                        onPress={() => router.replace("/artisan-workspace")}
                    />
                </View>
            </Screen>
        );
    }

    return (
        <Screen padded={false}>
            <AppHeader
                title="Register as an artisan"
                subtitle={stage === "details" ? "Last step" : "About a minute"}
            />
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <ScrollView
                    contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[10] }}
                    keyboardShouldPersistTaps="handled"
                >
                    <View
                        style={{
                            flexDirection: "row",
                            gap: spacing[3],
                            backgroundColor: colors.primaryLight,
                            borderRadius: radius.md,
                            padding: spacing[3],
                            marginBottom: spacing[5],
                        }}
                    >
                        <Ionicons name="flash-outline" size={20} color={colors.primaryDark} />
                        <Text
                            style={{
                                ...typography.caption,
                                color: colors.primaryDark,
                                flex: 1,
                                lineHeight: 18,
                            }}
                        >
                            Three answers and you're in. Add your ID, portfolio and exact prices
                            later — nothing here blocks you from getting jobs.
                        </Text>
                    </View>

                    {stage === "phone" ? (
                        <>
                            <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                                First, your number
                            </Text>
                            <Text
                                style={{
                                    ...typography.caption,
                                    color: colors.textSecondary,
                                    marginTop: spacing[1],
                                    marginBottom: spacing[4],
                                    lineHeight: 18,
                                }}
                            >
                                We send a one-time code. If you already have a FixAm account, this
                                signs you in.
                            </Text>
                            <Input
                                label="Phone number"
                                placeholder="0801 234 5678"
                                keyboardType="phone-pad"
                                value={phone}
                                onChangeText={(value) => {
                                    setPhone(value);
                                    setError("");
                                }}
                                error={error || undefined}
                            />
                            <View style={{ height: spacing[3] }} />
                            <AppButton
                                label="Send code"
                                loading={sending}
                                onPress={() => void sendCode()}
                            />
                            <Pressable
                                accessibilityRole="button"
                                onPress={() => router.push("/(auth)/login")}
                                style={{ marginTop: spacing[4], alignItems: "center" }}
                            >
                                <Text style={{ ...typography.caption, color: colors.textSecondary }}>
                                    I'd rather use the normal sign-in
                                </Text>
                            </Pressable>
                        </>
                    ) : null}

                    {stage === "code" ? (
                        <>
                            <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                                Enter the code
                            </Text>
                            <Text
                                style={{
                                    ...typography.caption,
                                    color: colors.textSecondary,
                                    marginTop: spacing[1],
                                    marginBottom: spacing[4],
                                    lineHeight: 18,
                                }}
                            >
                                Sent to {phone}. Didn't get it? You can resend in a moment.
                            </Text>
                            <Input
                                label="6-digit code"
                                placeholder="123456"
                                keyboardType="number-pad"
                                maxLength={6}
                                value={code}
                                onChangeText={(value) => {
                                    setCode(value);
                                    setError("");
                                }}
                                error={error || undefined}
                            />
                            <View style={{ height: spacing[3] }} />
                            <AppButton
                                label="Verify and continue"
                                loading={sending}
                                onPress={() => void confirmCode()}
                            />
                            <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                    setStage("phone");
                                    setCode("");
                                    setError("");
                                }}
                                style={{ marginTop: spacing[4], alignItems: "center" }}
                            >
                                <Text style={{ ...typography.caption, color: colors.textSecondary }}>
                                    Change number
                                </Text>
                            </Pressable>
                        </>
                    ) : null}

                    {stage === "details" ? (
                        <>
                            <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                                What do you do?
                            </Text>
                            <Text
                                style={{
                                    ...typography.caption,
                                    color: colors.textSecondary,
                                    marginTop: spacing[1],
                                    marginBottom: spacing[3],
                                    lineHeight: 18,
                                }}
                            >
                                Pick the trade customers will find you under.
                            </Text>
                            <OptionChips
                                mode="single"
                                options={CATEGORY_LABELS}
                                value={categoryTitle}
                                onChange={(value) => {
                                    const match = SERVICE_CATEGORIES.find(
                                        (category) => category.title === value,
                                    );
                                    if (match) setCategoryId(match.id);
                                }}
                            />

                            <View style={{ height: spacing[4] }} />
                            <Input
                                label="Name customers will see"
                                placeholder="e.g. Musa Ibrahim"
                                value={name}
                                onChangeText={setName}
                                maxLength={60}
                            />
                            <Input
                                label="Where do you work?"
                                placeholder="Area and city, e.g. Nasarawa, Kano"
                                value={area}
                                onChangeText={setArea}
                                maxLength={80}
                                helperText="Customers search by area. Use the one you can reach fastest."
                            />

                            <Text
                                style={{
                                    ...typography.h4,
                                    color: colors.textPrimary,
                                    marginTop: spacing[2],
                                }}
                            >
                                Your price range (optional)
                            </Text>
                            <Text
                                style={{
                                    ...typography.caption,
                                    color: colors.textSecondary,
                                    marginTop: spacing[1],
                                    marginBottom: spacing[3],
                                    lineHeight: 18,
                                }}
                            >
                                Leave it blank to start with ₦5,000–₦25,000. You can change it any
                                time from your workspace.
                            </Text>
                            <View style={{ flexDirection: "row", gap: spacing[3] }}>
                                <View style={{ flex: 1 }}>
                                    <Input
                                        label="From (₦)"
                                        placeholder="5000"
                                        keyboardType="number-pad"
                                        value={priceMin}
                                        onChangeText={setPriceMin}
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Input
                                        label="Up to (₦)"
                                        placeholder="25000"
                                        keyboardType="number-pad"
                                        value={priceMax}
                                        onChangeText={setPriceMax}
                                    />
                                </View>
                            </View>

                            {error ? (
                                <Text
                                    style={{
                                        ...typography.caption,
                                        color: colors.error,
                                        marginBottom: spacing[2],
                                    }}
                                >
                                    {error}
                                </Text>
                            ) : null}

                            <View style={{ height: spacing[3] }} />
                            <AppButton
                                label="Create my artisan profile"
                                loading={submitting}
                                disabled={!detailsReady}
                                onPress={() => void submit()}
                            />

                            <Text
                                style={{
                                    ...typography.tiny,
                                    color: colors.textMuted,
                                    marginTop: spacing[3],
                                    lineHeight: 16,
                                }}
                            >
                                By registering you agree to FixAm's terms, including the
                                10% platform fee on completed jobs. Your profile shows as
                                unverified until our team checks your ID.
                            </Text>

                            <Pressable
                                accessibilityRole="button"
                                onPress={() => router.push("/artisan-workspace/apply")}
                                style={{ marginTop: spacing[4], alignItems: "center" }}
                            >
                                <Text style={{ ...typography.caption, color: colors.primary }}>
                                    I'd rather fill the full application
                                </Text>
                            </Pressable>
                        </>
                    ) : null}
                </ScrollView>
            </KeyboardAvoidingView>
        </Screen>
    );
}
