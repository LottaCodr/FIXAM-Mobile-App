import { AppHeader } from "@/components/layout/header";
import { Screen } from "@/components/layout/Screen";
import { EmptyState } from "@/components/feedback/empty.state";
import { AppButton } from "@/components/ui/buttons";
import { Loader } from "@/components/ui/loader";
import { StatusBanner } from "@/features/artisan-mode/components/StatusBanner";
import { pickImage } from "@/features/artisan-mode/lib/pick-image";
import {
    addPortfolioItem,
    listMyPortfolio,
    removePortfolioItem,
} from "@/features/artisan-mode/services";
import type { PortfolioItem } from "@/features/artisan-mode/types";
import { isBackendConfigured } from "@/lib/env";
import { logger } from "@/lib/logger";
import { useArtisanModeStore } from "@/store/artisan-mode.store";
import { useUIStore } from "@/store/ui.store";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
    Alert,
    Image,
    Pressable,
    RefreshControl,
    ScrollView,
    Text,
    View,
} from "react-native";

const MAX_PHOTOS = 12;

export default function ArtisanPortfolioScreen() {
    const { colors, spacing, radius, typography } = useTheme();
    const router = useRouter();
    const showToast = useUIStore((s) => s.showToast);

    const profile = useArtisanModeStore((s) => s.profile);
    const status = useArtisanModeStore((s) => s.status);
    const load = useArtisanModeStore((s) => s.load);

    const [items, setItems] = useState<PortfolioItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [adding, setAdding] = useState(false);
    const [removingId, setRemovingId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const preview = !isBackendConfigured();

    useEffect(() => {
        if (!profile) void load();
    }, [profile, load]);

    const fetchItems = useCallback(
        async (artisanId: string) => {
            try {
                setError(null);
                setItems(await listMyPortfolio(artisanId));
            } catch (err) {
                logger.error("[portfolio] load failed", { error: logger.describe(err) });
                setError("We couldn't load your photos. Pull down to try again.");
            } finally {
                setLoading(false);
            }
        },
        [],
    );

    useEffect(() => {
        if (!profile) {
            setLoading(false);
            return;
        }
        if (!isBackendConfigured()) {
            setLoading(false);
            return;
        }
        void fetchItems(profile.id);
    }, [profile, fetchItems]);

    const onRefresh = async () => {
        if (!profile) return;
        setRefreshing(true);
        await fetchItems(profile.id);
        setRefreshing(false);
    };

    const addPhoto = async () => {
        if (!profile) return;
        if (preview) {
            showToast("Photo uploads need the FixAm backend — this build is in preview mode.", "info");
            return;
        }
        if (items.length >= MAX_PHOTOS) {
            showToast(`You can show up to ${MAX_PHOTOS} photos.`, "info");
            return;
        }

        const picked = await pickImage({ fromCamera: false, quality: 0.7 });
        if (!picked) return;

        setAdding(true);
        try {
            const item = await addPortfolioItem(profile.id, picked.uri);
            setItems((current) => [...current, item]);
            showToast("Photo added to your portfolio", "success");
        } catch (err) {
            logger.error("[portfolio] upload failed", { error: logger.describe(err) });
            showToast("Upload failed — check your connection and try again.", "error");
        } finally {
            setAdding(false);
        }
    };

    const confirmRemove = (item: PortfolioItem) => {
        Alert.alert("Remove this photo?", "Customers will no longer see it on your profile.", [
            { text: "Keep", style: "cancel" },
            {
                text: "Remove",
                style: "destructive",
                onPress: async () => {
                    setRemovingId(item.id);
                    try {
                        await removePortfolioItem(item);
                        setItems((current) => current.filter((row) => row.id !== item.id));
                        showToast("Photo removed", "info");
                    } catch (err) {
                        logger.error("[portfolio] remove failed", { error: logger.describe(err) });
                        showToast("Couldn't remove that photo. Try again.", "error");
                    } finally {
                        setRemovingId(null);
                    }
                },
            },
        ]);
    };

    if (status === "loading" && !profile) {
        return (
            <Screen padded={false}>
                <AppHeader title="Portfolio" subtitle="Pictures of your finished work" />
                <Loader label="Loading your workspace…" />
            </Screen>
        );
    }

    if (!profile) {
        return (
            <Screen padded={false}>
                <AppHeader title="Portfolio" subtitle="Pictures of your finished work" />
                <EmptyState
                    icon="construct-outline"
                    title="Register as an artisan first"
                    subtitle="Your portfolio lives on your artisan profile. Register, then add photos of finished jobs."
                    actionLabel="Become an artisan"
                    onAction={() => router.push("/artisan-workspace/become")}
                />
            </Screen>
        );
    }

    return (
        <Screen padded={false}>
            <AppHeader
                title="Portfolio"
                subtitle={`${items.length} of ${MAX_PHOTOS} photos`}
                right={
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Add a portfolio photo"
                        onPress={addPhoto}
                        disabled={adding}
                        hitSlop={10}
                        style={({ pressed }) => ({
                            width: 40,
                            height: 40,
                            borderRadius: radius.full,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: colors.primaryLight,
                            opacity: pressed || adding ? 0.7 : 1,
                        })}
                    >
                        <Ionicons name="add" size={22} color={colors.primary} />
                    </Pressable>
                }
            />

            <ScrollView
                contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[10] }}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
                }
            >
                {preview ? (
                    <View style={{ marginBottom: spacing[4] }}>
                        <StatusBanner
                            tone="info"
                            title="Preview mode"
                            body="This build has no Supabase keys, so photo uploads are off. Everything else on this screen is the real layout."
                        />
                    </View>
                ) : null}

                {loading ? (
                    <Loader label="Loading photos…" />
                ) : error ? (
                    <View
                        style={{
                            backgroundColor: colors.errorSoft,
                            borderRadius: radius.md,
                            padding: spacing[4],
                            gap: spacing[2],
                        }}
                    >
                        <Text style={{ ...typography.bodyMedium, color: colors.error }}>{error}</Text>
                        <AppButton
                            label="Try again"
                            variant="outline"
                            size="sm"
                            onPress={() => void fetchItems(profile.id)}
                        />
                    </View>
                ) : items.length === 0 ? (
                    <EmptyState
                        icon="images-outline"
                        title="No photos yet"
                        subtitle="Artisans with photos win more jobs. Show a finished installation, a before/after, or your tools laid out."
                        actionLabel={adding ? "Uploading…" : "Add your first photo"}
                        onAction={addPhoto}
                    />
                ) : (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing[3] }}>
                        {items.map((item) => (
                            <View
                                key={item.id}
                                style={{
                                    width: "47.5%",
                                    aspectRatio: 1,
                                    borderRadius: radius.lg,
                                    overflow: "hidden",
                                    backgroundColor: colors.neutral[100],
                                }}
                            >
                                <Image
                                    source={{ uri: item.imageUrl }}
                                    style={{ width: "100%", height: "100%" }}
                                    resizeMode="cover"
                                    accessibilityLabel={item.caption || "Portfolio photo"}
                                />
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Remove photo"
                                    onPress={() => confirmRemove(item)}
                                    disabled={removingId === item.id}
                                    hitSlop={8}
                                    style={{
                                        position: "absolute",
                                        top: 6,
                                        right: 6,
                                        width: 28,
                                        height: 28,
                                        borderRadius: 14,
                                        alignItems: "center",
                                        justifyContent: "center",
                                        backgroundColor: "rgba(11,18,32,0.72)",
                                        opacity: removingId === item.id ? 0.5 : 1,
                                    }}
                                >
                                    <Ionicons name="close" size={16} color="#fff" />
                                </Pressable>
                            </View>
                        ))}
                    </View>
                )}

                {!loading && !error ? (
                    <>
                        <AppButton
                            label={adding ? "Uploading…" : "Add another photo"}
                            variant="secondary"
                            fullWidth
                            loading={adding}
                            disabled={adding || items.length >= MAX_PHOTOS}
                            icon={<Ionicons name="camera-outline" size={18} color={colors.primaryDark} />}
                            onPress={addPhoto}
                            style={{ marginTop: spacing[4] }}
                        />
                        <Text
                            style={{
                                ...typography.caption,
                                color: colors.textMuted,
                                marginTop: spacing[3],
                                lineHeight: 18,
                            }}
                        >
                            Photos are public. Don't include customers' faces, licence plates or
                            anything that identifies a home. Clear, well-lit shots of finished work
                            convert best.
                        </Text>
                    </>
                ) : null}
            </ScrollView>
        </Screen>
    );
}
