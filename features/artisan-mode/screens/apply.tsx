import { AppHeader } from "@/components/layout/header";
import { Screen } from "@/components/layout/Screen";
import { AppButton } from "@/components/ui/buttons";
import { Input } from "@/components/ui/input";
import { OptionChips } from "@/features/artisan-mode/components/OptionChips";
import { StepRail } from "@/features/artisan-mode/components/StepRail";
import { pickImage } from "@/features/artisan-mode/lib/pick-image";
import {
    DRAFT_STEPS,
    ID_TYPES,
    LANGUAGE_OPTIONS,
    WEEK_DAYS,
    draftIssues,
} from "@/features/artisan-mode/types";
import { SERVICE_CATEGORIES } from "@/constants/service.categories";
import { useArtisanModeStore } from "@/store/artisan-mode.store";
import { useUIStore } from "@/store/ui.store";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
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

const RADIUS_OPTIONS = ["5", "10", "20", "30"] as const;

const CATEGORY_LABELS = SERVICE_CATEGORIES.map((category) => category.title);
const CATEGORY_BY_LABEL = new Map(
    SERVICE_CATEGORIES.map((category) => [category.title, category.id] as const),
);

function Row({ label, value }: { label: string; value: string }) {
    const { colors, spacing, typography } = useTheme();
    return (
        <View
            style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: spacing[3],
                paddingVertical: spacing[2],
            }}
        >
            <Text style={{ ...typography.caption, color: colors.textMuted }}>{label}</Text>
            <Text
                style={{
                    ...typography.captionMedium,
                    color: colors.textPrimary,
                    flexShrink: 1,
                    textAlign: "right",
                }}
            >
                {value || "—"}
            </Text>
        </View>
    );
}

export default function ArtisanApplyScreen() {
    const { colors, spacing, radius, typography } = useTheme();
    const router = useRouter();
    const showToast = useUIStore((s) => s.showToast);

    const draft = useArtisanModeStore((s) => s.draft);
    const stepIndex = useArtisanModeStore((s) => s.stepIndex);
    const submitting = useArtisanModeStore((s) => s.submitting);
    const profile = useArtisanModeStore((s) => s.profile);
    const updateDraft = useArtisanModeStore((s) => s.updateDraft);
    const nextStep = useArtisanModeStore((s) => s.nextStep);
    const previousStep = useArtisanModeStore((s) => s.previousStep);
    const submitApplication = useArtisanModeStore((s) => s.submitApplication);

    const [picking, setPicking] = useState(false);
    const step = DRAFT_STEPS[stepIndex];
    const issues = useMemo(() => draftIssues(draft, step), [draft, step]);
    const canContinue = issues.length === 0;

    const attachId = async (fromCamera: boolean) => {
        setPicking(true);
        try {
            const picked = await pickImage({ fromCamera, quality: 0.65 });
            if (picked) updateDraft({ idDocUri: picked.uri });
        } catch (error) {
            showToast((error as Error).message, "error");
        } finally {
            setPicking(false);
        }
    };

    const submit = async () => {
        const result = await submitApplication();
        if (!result.ok) {
            showToast(result.message ?? "Could not submit your application.", "error");
            return;
        }
        showToast(result.message ?? "Application submitted", "success");
        router.replace("/artisan-workspace");
    };

    if (profile) {
        return (
            <Screen padded={false}>
                <AppHeader title="Artisan application" />
                <View style={{ padding: spacing[5], alignItems: "center", gap: spacing[3] }}>
                    <Ionicons name="checkmark-circle" size={44} color={colors.success} />
                    <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                        You already have a profile
                    </Text>
                    <Text
                        style={{
                            ...typography.caption,
                            color: colors.textSecondary,
                            textAlign: "center",
                        }}
                    >
                        Manage your public profile, availability and verification from the artisan
                        workspace.
                    </Text>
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
                title="Become an artisan"
                subtitle={`Step ${stepIndex + 1} of ${DRAFT_STEPS.length}`}
            />
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <ScrollView
                    contentContainerStyle={{
                        padding: spacing[4],
                        paddingBottom: spacing[8],
                    }}
                    keyboardShouldPersistTaps="handled"
                >
                    <StepRail index={stepIndex} />

                    {step === "Trade" ? (
                        <>
                            <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                                What do you do?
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
                                Pick the trade customers will find you under. You can add more
                                detail — skills, brands you service — on the next step.
                            </Text>
                            <OptionChips
                                mode="single"
                                options={CATEGORY_LABELS}
                                value={
                                    draft.categoryId
                                        ? (SERVICE_CATEGORIES.find(
                                              (category) => category.id === draft.categoryId,
                                          )?.title ?? null)
                                        : null
                                }
                                onChange={(label) => {
                                    const id = CATEGORY_BY_LABEL.get(label);
                                    if (id) updateDraft({ categoryId: id });
                                }}
                            />
                        </>
                    ) : null}

                    {step === "Profile" ? (
                        <>
                            <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                                Your public profile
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
                                This is what a customer reads before they book you. Plain language
                                beats marketing language.
                            </Text>

                            <Input
                                label="Display name"
                                placeholder="e.g. Emeka O. — Plumber"
                                value={draft.name}
                                onChangeText={(name) => updateDraft({ name })}
                                autoCapitalize="words"
                                maxLength={60}
                            />
                            <Input
                                label="Main skill"
                                placeholder="e.g. Pipe repairs, water heaters, leaks"
                                value={draft.skill}
                                onChangeText={(skill) => updateDraft({ skill })}
                                maxLength={80}
                            />
                            <Input
                                label="About your work"
                                placeholder="Where you trained, what you specialise in, jobs you're proud of."
                                value={draft.about}
                                onChangeText={(about) => updateDraft({ about })}
                                multiline
                                numberOfLines={4}
                                maxLength={600}
                                helperText={`${draft.about.length}/600 · at least 30 characters`}
                                style={{ height: 96, textAlignVertical: "top", paddingTop: 12 }}
                            />
                            <Input
                                label="Years of experience"
                                placeholder="0"
                                keyboardType="number-pad"
                                value={draft.yearsExp}
                                onChangeText={(yearsExp) =>
                                    updateDraft({ yearsExp: yearsExp.replace(/\D/g, "") })
                                }
                                maxLength={2}
                            />
                            <View style={{ flexDirection: "row", gap: spacing[3] }}>
                                <View style={{ flex: 1 }}>
                                    <Input
                                        label="Starting price (₦)"
                                        placeholder="5000"
                                        keyboardType="number-pad"
                                        value={draft.priceMin}
                                        onChangeText={(priceMin) =>
                                            updateDraft({ priceMin: priceMin.replace(/[^0-9]/g, "") })
                                        }
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Input
                                        label="Upper price (₦)"
                                        placeholder="25000"
                                        keyboardType="number-pad"
                                        value={draft.priceMax}
                                        onChangeText={(priceMax) =>
                                            updateDraft({ priceMax: priceMax.replace(/[^0-9]/g, "") })
                                        }
                                    />
                                </View>
                            </View>
                            <Text
                                style={{
                                    ...typography.tiny,
                                    color: colors.textMuted,
                                    marginTop: -spacing[2],
                                    lineHeight: 16,
                                }}
                            >
                                Customers see a range, never a fixed price. FixAm takes 10% of the
                                final job value.
                            </Text>
                        </>
                    ) : null}

                    {step === "Coverage" ? (
                        <>
                            <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                                Where and when you work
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
                                You'll only see job requests inside this area and on these days.
                            </Text>
                            <Input
                                label="Area you cover"
                                placeholder="e.g. Lekki Phase 1, Lagos"
                                value={draft.locationLabel}
                                onChangeText={(locationLabel) => updateDraft({ locationLabel })}
                                leftIcon="location-outline"
                                maxLength={80}
                            />
                            <Input
                                label="Phone number"
                                placeholder="0803 000 0000"
                                keyboardType="phone-pad"
                                value={draft.phone}
                                onChangeText={(phone) => updateDraft({ phone })}
                                leftIcon="call-outline"
                                maxLength={16}
                                helperText="Shown to customers only after a job is accepted."
                            />
                            <OptionChips
                                mode="single"
                                label="Travel radius (km)"
                                columns={2}
                                options={RADIUS_OPTIONS}
                                value={String(draft.workRadiusKm)}
                                onChange={(value) =>
                                    updateDraft({ workRadiusKm: Number(value) })
                                }
                            />
                            <OptionChips
                                mode="multi"
                                label="Days you work"
                                columns={3}
                                options={WEEK_DAYS}
                                value={draft.availableDays}
                                onChange={(availableDays) => updateDraft({ availableDays })}
                            />
                            <OptionChips
                                mode="multi"
                                label="Languages you speak"
                                columns={3}
                                options={LANGUAGE_OPTIONS}
                                value={draft.languages}
                                onChange={(languages) => updateDraft({ languages })}
                            />
                        </>
                    ) : null}

                    {step === "Identity" ? (
                        <>
                            <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                                Verify your identity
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
                                One government ID is enough. We store the photo privately, off your
                                public profile, and only the review team can open it.
                            </Text>
                            <OptionChips
                                mode="single"
                                label="ID type"
                                options={ID_TYPES}
                                value={draft.idType}
                                onChange={(idType) => updateDraft({ idType })}
                            />
                            <Input
                                label="ID number"
                                placeholder="NIN, licence or document number"
                                value={draft.idNumber}
                                onChangeText={(idNumber) =>
                                    updateDraft({ idNumber: idNumber.replace(/[^0-9A-Za-z-]/g, "") })
                                }
                                maxLength={20}
                                helperText="We keep only the last four digits after review."
                            />

                            <Text
                                style={{
                                    ...typography.captionMedium,
                                    color: colors.textPrimary,
                                    marginBottom: spacing[2],
                                }}
                            >
                                Photo of the ID
                            </Text>
                            {draft.idDocUri ? (
                                <View style={{ marginBottom: spacing[3] }}>
                                    <Image
                                        source={{ uri: draft.idDocUri }}
                                        contentFit="cover"
                                        style={{
                                            width: "100%",
                                            height: 160,
                                            borderRadius: radius.md,
                                            backgroundColor: colors.neutral[100],
                                        }}
                                        accessibilityLabel="Attached ID photo"
                                    />
                                    <Pressable
                                        accessibilityRole="button"
                                        onPress={() => updateDraft({ idDocUri: null })}
                                        style={{ paddingVertical: spacing[2] }}
                                    >
                                        <Text
                                            style={{
                                                ...typography.caption,
                                                color: colors.error,
                                                textAlign: "center",
                                            }}
                                        >
                                            Remove photo
                                        </Text>
                                    </Pressable>
                                </View>
                            ) : (
                                <View style={{ flexDirection: "row", gap: spacing[3] }}>
                                    <View style={{ flex: 1 }}>
                                        <AppButton
                                            label="Take photo"
                                            variant="secondary"
                                            size="md"
                                            loading={picking}
                                            onPress={() => void attachId(true)}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <AppButton
                                            label="Choose file"
                                            variant="outline"
                                            size="md"
                                            loading={picking}
                                            onPress={() => void attachId(false)}
                                        />
                                    </View>
                                </View>
                            )}
                        </>
                    ) : null}

                    {step === "Review" ? (
                        <>
                            <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                                Check and submit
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
                                Your profile goes live immediately. The verified badge is added
                                after our team checks the ID — usually within 48 hours.
                            </Text>

                            <View
                                style={{
                                    backgroundColor: colors.surface,
                                    borderRadius: radius.lg,
                                    borderWidth: 1,
                                    borderColor: colors.border,
                                    padding: spacing[4],
                                    marginBottom: spacing[4],
                                }}
                            >
                                <Row
                                    label="Trade"
                                    value={
                                        SERVICE_CATEGORIES.find((c) => c.id === draft.categoryId)
                                            ?.title ?? ""
                                    }
                                />
                                <Row label="Name" value={draft.name} />
                                <Row label="Skill" value={draft.skill} />
                                <Row
                                    label="Price range"
                                    value={
                                        draft.priceMin && draft.priceMax
                                            ? `₦${Number(draft.priceMin).toLocaleString()} – ₦${Number(
                                                  draft.priceMax,
                                              ).toLocaleString()}`
                                            : ""
                                    }
                                />
                                <Row label="Area" value={draft.locationLabel} />
                                <Row label="Phone" value={draft.phone} />
                                <Row label="Days" value={draft.availableDays.join(", ")} />
                                <Row label="ID" value={draft.idType} />
                                <Row label="ID photo" value={draft.idDocUri ? "Attached" : "Missing"} />
                            </View>

                            <Pressable
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: draft.acceptedTerms }}
                                onPress={() =>
                                    updateDraft({ acceptedTerms: !draft.acceptedTerms })
                                }
                                style={{
                                    flexDirection: "row",
                                    gap: spacing[2],
                                    alignItems: "flex-start",
                                    marginBottom: spacing[4],
                                }}
                            >
                                <Ionicons
                                    name={
                                        draft.acceptedTerms
                                            ? "checkbox"
                                            : "square-outline"
                                    }
                                    size={20}
                                    color={draft.acceptedTerms ? colors.primary : colors.textMuted}
                                />
                                <Text
                                    style={{
                                        ...typography.caption,
                                        color: colors.textSecondary,
                                        flex: 1,
                                        lineHeight: 18,
                                    }}
                                >
                                    I confirm the details are mine, I'll honour the price range I
                                    set, and I accept the FixAm artisan terms (10% platform fee on
                                    completed jobs).
                                </Text>
                            </Pressable>
                        </>
                    ) : null}

                    {issues.length ? (
                        <View
                            style={{
                                backgroundColor: colors.surface,
                                borderRadius: radius.md,
                                borderWidth: 1,
                                borderColor: colors.border,
                                padding: spacing[3],
                                marginTop: spacing[2],
                            }}
                        >
                            {issues.map((issue) => (
                                <Text
                                    key={issue}
                                    style={{
                                        ...typography.caption,
                                        color: colors.textSecondary,
                                        lineHeight: 18,
                                    }}
                                >
                                    • {issue}
                                </Text>
                            ))}
                        </View>
                    ) : null}
                </ScrollView>

                <View
                    style={{
                        flexDirection: "row",
                        gap: spacing[3],
                        padding: spacing[4],
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                        backgroundColor: colors.surface,
                    }}
                >
                    {stepIndex > 0 ? (
                        <View style={{ flex: 1 }}>
                            <AppButton
                                label="Back"
                                variant="outline"
                                onPress={previousStep}
                                disabled={submitting}
                            />
                        </View>
                    ) : null}
                    <View style={{ flex: 1.6 }}>
                        <AppButton
                            label={step === "Review" ? "Submit application" : "Continue"}
                            onPress={
                                step === "Review" ? () => void submit() : nextStep
                            }
                            disabled={!canContinue}
                            loading={submitting}
                        />
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Screen>
    );
}
