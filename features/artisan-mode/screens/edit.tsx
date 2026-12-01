import { AppHeader } from "@/components/layout/header";
import { Screen } from "@/components/layout/Screen";
import { AppButton } from "@/components/ui/buttons";
import { Input } from "@/components/ui/input";
import { Loader } from "@/components/ui/loader";
import { OptionChips } from "@/features/artisan-mode/components/OptionChips";
import { pickImage } from "@/features/artisan-mode/lib/pick-image";
import { uploadArtisanAvatar } from "@/features/artisan-mode/services";
import { LANGUAGE_OPTIONS, WEEK_DAYS } from "@/features/artisan-mode/types";
import { SERVICE_CATEGORIES } from "@/constants/service.categories";
import { isBackendConfigured } from "@/lib/env";
import { useArtisanModeStore } from "@/store/artisan-mode.store";
import { useUIStore } from "@/store/ui.store";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    Switch,
    Text,
    View,
} from "react-native";

const RADIUS_OPTIONS = ["5", "10", "20", "30"] as const;

export default function ArtisanProfileEditScreen() {
    const { colors, spacing, radius, typography } = useTheme();
    const router = useRouter();
    const showToast = useUIStore((s) => s.showToast);

    const profile = useArtisanModeStore((s) => s.profile);
    const status = useArtisanModeStore((s) => s.status);
    const load = useArtisanModeStore((s) => s.load);
    const saveProfile = useArtisanModeStore((s) => s.saveProfile);

    const [name, setName] = useState("");
    const [skill, setSkill] = useState("");
    const [about, setAbout] = useState("");
    const [priceMin, setPriceMin] = useState("");
    const [priceMax, setPriceMax] = useState("");
    const [locationLabel, setLocationLabel] = useState("");
    const [phone, setPhone] = useState("");
    const [yearsExp, setYearsExp] = useState("0");
    const [radiusKm, setRadiusKm] = useState(10);
    const [days, setDays] = useState<string[]>([]);
    const [languages, setLanguages] = useState<string[]>([]);
    const [isActive, setIsActive] = useState(true);
    const [avatarUrl, setAvatarUrl] = useState("");
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        if (!profile) return;
        setName(profile.name);
        setSkill(profile.skill);
        setAbout(profile.about);
        setPriceMin(profile.priceMin ? String(profile.priceMin) : "");
        setPriceMax(profile.priceMax ? String(profile.priceMax) : "");
        setLocationLabel(profile.locationLabel);
        setPhone(profile.phone);
        setYearsExp(String(profile.yearsExp));
        setRadiusKm(profile.workRadiusKm);
        setDays(profile.availableDays);
        setLanguages(profile.languages);
        setIsActive(profile.isActive);
        setAvatarUrl(profile.avatarUrl);
    }, [profile]);

    const uploadAvatar = async () => {
        try {
            const picked = await pickImage({ quality: 0.6, aspect: [1, 1] });
            if (!picked) return;
            setUploading(true);
            if (!isBackendConfigured()) {
                setAvatarUrl(picked.uri);
                showToast("Preview mode — photo kept locally.", "info");
                return;
            }
            const url = await uploadArtisanAvatar(picked.uri);
            setAvatarUrl(url);
            const result = await saveProfile({ avatarUrl: url });
            showToast(
                result.ok ? "Photo updated" : (result.message ?? "Could not save photo"),
                result.ok ? "success" : "error",
            );
        } catch (error) {
            showToast((error as Error).message, "error");
        } finally {
            setUploading(false);
        }
    };

    const save = async () => {
        if (!name.trim() || !skill.trim()) {
            showToast("Name and skill are required.", "error");
            return;
        }
        const min = Number(priceMin) || 0;
        const max = Number(priceMax) || 0;
        if (max > 0 && max < min) {
            showToast("Upper price must be at least the starting price.", "error");
            return;
        }
        setSaving(true);
        const result = await saveProfile({
            name: name.trim(),
            skill: skill.trim(),
            about: about.trim(),
            priceMin: min,
            priceMax: max,
            locationLabel: locationLabel.trim(),
            phone: phone.trim(),
            yearsExp: Number(yearsExp) || 0,
            workRadiusKm: radiusKm,
            availableDays: days,
            languages,
            isActive,
            avatarUrl: avatarUrl || undefined,
        });
        setSaving(false);
        showToast(
            result.ok ? "Profile saved" : (result.message ?? "Could not save"),
            result.ok ? "success" : "error",
        );
        if (result.ok) router.back();
    };

    if (!profile) {
        return (
            <Screen padded={false}>
                <AppHeader title="Edit profile" />
                {status === "loading" ? (
                    <Loader label="Loading profile…" />
                ) : (
                    <View style={{ padding: spacing[6], alignItems: "center", gap: spacing[3] }}>
                        <Text
                            style={{
                                ...typography.caption,
                                color: colors.textSecondary,
                                textAlign: "center",
                            }}
                        >
                            You need an artisan profile before you can edit one.
                        </Text>
                        <AppButton
                            label="Register as an artisan"
                            onPress={() => router.replace("/artisan-workspace/become")}
                        />
                    </View>
                )}
            </Screen>
        );
    }

    return (
        <Screen padded={false}>
            <AppHeader title="Edit profile" subtitle="What customers see" />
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
                            alignItems: "center",
                            gap: spacing[4],
                            marginBottom: spacing[5],
                        }}
                    >
                        <View
                            style={{
                                width: 72,
                                height: 72,
                                borderRadius: radius.full,
                                backgroundColor: colors.primaryLight,
                                alignItems: "center",
                                justifyContent: "center",
                                overflow: "hidden",
                            }}
                        >
                            {avatarUrl ? (
                                <Image
                                    source={{ uri: avatarUrl }}
                                    style={{ width: 72, height: 72 }}
                                    contentFit="cover"
                                    accessibilityLabel="Profile photo"
                                />
                            ) : (
                                <Ionicons name="person" size={30} color={colors.primary} />
                            )}
                        </View>
                        <View style={{ flex: 1 }}>
                            <AppButton
                                label={uploading ? "Uploading…" : "Change photo"}
                                variant="secondary"
                                size="md"
                                loading={uploading}
                                onPress={() => void uploadAvatar()}
                            />
                        </View>
                    </View>

                    <Pressable
                        accessibilityRole="button"
                        onPress={() => router.push("/artisan-workspace/portfolio")}
                        style={({ pressed }) => ({
                            flexDirection: "row",
                            alignItems: "center",
                            gap: spacing[3],
                            padding: spacing[3],
                            borderRadius: radius.md,
                            backgroundColor: colors.primaryLight,
                            marginBottom: spacing[3],
                            opacity: pressed ? 0.85 : 1,
                        })}
                    >
                        <Ionicons name="images-outline" size={20} color={colors.primaryDark} />
                        <View style={{ flex: 1 }}>
                            <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>
                                Portfolio photos
                            </Text>
                            <Text style={{ ...typography.caption, color: colors.textSecondary }}>
                                Show customers the work you have finished
                            </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    </Pressable>

                    <Input label="Display name" value={name} onChangeText={setName} maxLength={60} />
                    <Input label="Main skill" value={skill} onChangeText={setSkill} maxLength={80} />
                    <Input
                        label="About your work"
                        value={about}
                        onChangeText={setAbout}
                        multiline
                        numberOfLines={4}
                        maxLength={600}
                        helperText={`${about.length}/600`}
                        style={{ height: 96, textAlignVertical: "top", paddingTop: 12 }}
                    />

                    <View style={{ flexDirection: "row", gap: spacing[3] }}>
                        <View style={{ flex: 1 }}>
                            <Input
                                label="Starting price (₦)"
                                keyboardType="number-pad"
                                value={priceMin}
                                onChangeText={(value) => setPriceMin(value.replace(/[^0-9]/g, ""))}
                            />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Input
                                label="Upper price (₦)"
                                keyboardType="number-pad"
                                value={priceMax}
                                onChangeText={(value) => setPriceMax(value.replace(/[^0-9]/g, ""))}
                            />
                        </View>
                    </View>

                    <Input
                        label="Area you cover"
                        value={locationLabel}
                        onChangeText={setLocationLabel}
                        leftIcon="location-outline"
                        maxLength={80}
                    />
                    <Input
                        label="Phone number"
                        value={phone}
                        onChangeText={setPhone}
                        keyboardType="phone-pad"
                        leftIcon="call-outline"
                        maxLength={16}
                    />
                    <Input
                        label="Years of experience"
                        value={yearsExp}
                        onChangeText={(value) => setYearsExp(value.replace(/\D/g, ""))}
                        keyboardType="number-pad"
                        maxLength={2}
                    />

                    <OptionChips
                        mode="single"
                        label="Travel radius (km)"
                        options={RADIUS_OPTIONS}
                        value={String(radiusKm)}
                        onChange={(value) => setRadiusKm(Number(value))}
                    />
                    <OptionChips
                        mode="multi"
                        label="Days you work"
                        columns={3}
                        options={WEEK_DAYS}
                        value={days}
                        onChange={setDays}
                    />
                    <OptionChips
                        mode="multi"
                        label="Languages"
                        columns={3}
                        options={LANGUAGE_OPTIONS}
                        value={languages}
                        onChange={setLanguages}
                    />

                    <View
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: radius.lg,
                            padding: spacing[4],
                            marginBottom: spacing[4],
                        }}
                    >
                        <View style={{ flex: 1, paddingRight: spacing[3] }}>
                            <Text style={{ ...typography.h4, color: colors.textPrimary }}>
                                Visible to customers
                            </Text>
                            <Text style={{ ...typography.caption, color: colors.textSecondary }}>
                                Hide your profile without deleting your account.
                            </Text>
                        </View>
                        <Switch
                            accessibilityLabel="Profile visible to customers"
                            value={isActive}
                            onValueChange={setIsActive}
                            trackColor={{ true: colors.primaryMid, false: colors.neutral[300] }}
                            thumbColor="#fff"
                        />
                    </View>

                    <View
                        style={{
                            backgroundColor: colors.neutral[100],
                            borderRadius: radius.md,
                            padding: spacing[3],
                            marginBottom: spacing[4],
                        }}
                    >
                        <Text style={{ ...typography.tiny, color: colors.textMuted, lineHeight: 16 }}>
                            Your trade is{" "}
                            {SERVICE_CATEGORIES.find((c) => c.id === profile.categoryId)?.title ??
                                "not set"}
                            . Changing trades means a new verification review — contact support.
                        </Text>
                    </View>

                    <AppButton label="Save changes" loading={saving} onPress={() => void save()} />
                </ScrollView>
            </KeyboardAvoidingView>
        </Screen>
    );
}
