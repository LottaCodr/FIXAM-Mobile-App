import type { Job } from "@/features/jobs/types";
import { TRACKING_STATUSES } from "@/features/jobs/tracking";
import { bearingDegrees } from "@/features/jobs/tracking";
import { formatDistance } from "@/features/jobs/tracking";
import { useLiveTracking } from "@/features/jobs/use-live-tracking";
import { useTheme } from "@/theme/useTheme";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Text, View } from "react-native";

type Props = {
    job: Job;
    artisanName: string;
};

const toRad = (deg: number) => (deg * Math.PI) / 180;

function statusLine(status: Job["status"], firstName: string) {
    switch (status) {
        case "accepted":
            return `${firstName} accepted and is getting ready`;
        case "en_route":
            return `${firstName} is on the way to you`;
        case "arrived":
            return `${firstName} has arrived`;
        case "in_progress":
            return `${firstName} is working on your job`;
        default:
            return `${firstName} is on the case`;
    }
}

/**
 * Bolt-style live card: ETA up front, position on a radar behind it.
 *
 * No map tiles are involved — the radar is drawn from the two coordinates we
 * actually have, so it works offline, on web, and without a maps SDK key.
 */
export function LiveTrackCard({ job, artisanName }: Props) {
    const { colors, spacing, radius, typography } = useTheme();
    const { fix, distanceMeters, etaMins, ageSeconds, stale, demo } = useLiveTracking(job);

    const [size, setSize] = useState({ width: 0, height: 196 });
    const marker = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
    const pulse = useRef(new Animated.Value(0)).current;

    const firstName = artisanName.split(" ")[0] || "Your artisan";
    const hasDestination = typeof job.lat === "number" && typeof job.lng === "number";
    // Older jobs may predate the pin; fall back to the job's own ETA rather
    // than showing a dash where the countdown belongs.
    const etaDisplay = etaMins ?? job.etaMins ?? null;
    const arrived = job.status === "arrived" || job.status === "in_progress";

    useEffect(() => {
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, {
                    toValue: 1,
                    duration: 1100,
                    easing: Easing.out(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(pulse, {
                    toValue: 0,
                    duration: 0,
                    useNativeDriver: true,
                }),
            ]),
        );
        loop.start();
        return () => loop.stop();
    }, [pulse]);

    const centre = { x: size.width / 2, y: size.height / 2 };
    const radarRadius = Math.max(48, Math.min(centre.x, centre.y) - 28);
    const range = Math.max(600, (distanceMeters ?? 600) * 1.35);

    useEffect(() => {
        if (!fix || !job || !centre.x) return;
        const destination = { lat: job.lat ?? fix.lat, lng: job.lng ?? fix.lng };
        // Direction from the destination out to the artisan.
        const outward = bearingDegrees(destination, { lat: fix.lat, lng: fix.lng });
        const ratio = !hasDestination
            ? 0
            : distanceMeters != null
              ? Math.min(1, distanceMeters / range)
              : 1;
        const r = ratio * radarRadius;

        const x = centre.x + r * Math.sin(toRad(outward));
        const y = centre.y - r * Math.cos(toRad(outward));

        Animated.spring(marker, {
            toValue: { x, y },
            useNativeDriver: true,
            speed: 6,
            bounciness: 0,
        }).start();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fix?.lat, fix?.lng, distanceMeters, radarRadius, centre.x, centre.y, range]);

    const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] });
    const haloOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });

    return (
        <View
            style={{
                backgroundColor: "#0F1A16",
                borderRadius: radius.xl,
                overflow: "hidden",
                marginBottom: spacing[4],
            }}
        >
            {/* Header: live dot + freshness */}
            <View
                style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: spacing[4],
                    paddingTop: spacing[4],
                }}
            >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View
                        style={{
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: stale ? "#F59E0B" : "#22C55E",
                        }}
                    />
                    <Text
                        style={{
                            ...typography.overline,
                            color: "rgba(255,255,255,0.72)",
                            letterSpacing: 1.2,
                        }}
                    >
                        {demo ? "DEMO MOVEMENT" : "LIVE"}
                    </Text>
                </View>
                <Text style={{ ...typography.tiny, color: "rgba(255,255,255,0.55)" }}>
                    {ageSeconds == null
                        ? "waiting for signal"
                        : ageSeconds < 5
                          ? "updated just now"
                          : `updated ${ageSeconds}s ago`}
                </Text>
            </View>

            {/* ETA block */}
            <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[2] }}>
                {arrived ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                        <Ionicons name="checkmark-circle" size={30} color="#22C55E" />
                        <Text style={{ color: "#fff", fontSize: 24, fontWeight: "700" }}>
                            Arrived
                        </Text>
                    </View>
                ) : (
                    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
                        <Text style={{ color: "#fff", fontSize: 40, fontWeight: "800", lineHeight: 44 }}>
                            {etaDisplay ?? "On the way"}
                        </Text>
                        {etaDisplay != null ? (
                            <Text
                                style={{
                                    color: "rgba(255,255,255,0.7)",
                                    fontSize: 15,
                                    fontWeight: "600",
                                    marginBottom: 6,
                                }}
                            >
                                min away
                            </Text>
                        ) : null}
                        {distanceMeters != null ? (
                            <Text
                                style={{
                                    color: "rgba(255,255,255,0.45)",
                                    fontSize: 13,
                                    marginBottom: 8,
                                    marginLeft: "auto",
                                }}
                            >
                                {formatDistance(distanceMeters)}
                            </Text>
                        ) : null}
                    </View>
                )}
                <Text
                    style={{
                        color: "rgba(255,255,255,0.78)",
                        ...typography.caption,
                        marginTop: 2,
                    }}
                >
                    {statusLine(job.status, firstName)}
                </Text>
                {stale ? (
                    <Text
                        style={{
                            color: "#F59E0B",
                            ...typography.tiny,
                            marginTop: 6,
                        }}
                    >
                        Their phone stopped reporting — the position may be behind. Call or chat
                        to confirm.
                    </Text>
                ) : null}
            </View>

            {/* Radar */}
            <View
                onLayout={(event) => {
                    const { width, height } = event.nativeEvent.layout;
                    setSize({ width, height: Math.max(180, height) });
                }}
                style={{ height: 196, marginTop: spacing[2] }}
            >
                {!fix ? (
                    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10 }}>
                        <ActivityIndicator color="#22C55E" />
                        <Text style={{ color: "rgba(255,255,255,0.6)", ...typography.caption }}>
                            Waiting for {firstName} to share their location…
                        </Text>
                    </View>
                ) : (
                    <>
                        {[1, 0.7, 0.4].map((scale) => (
                            <View
                                key={scale}
                                pointerEvents="none"
                                style={{
                                    position: "absolute",
                                    left: centre.x - radarRadius * scale,
                                    top: centre.y - radarRadius * scale,
                                    width: radarRadius * scale * 2,
                                    height: radarRadius * scale * 2,
                                    borderRadius: radarRadius * scale,
                                    borderWidth: 1,
                                    borderColor: "rgba(255,255,255,0.08)",
                                }}
                            />
                        ))}

                        {/* faint crosshair */}
                        <View
                            pointerEvents="none"
                            style={{
                                position: "absolute",
                                left: centre.x - radarRadius,
                                top: centre.y,
                                width: radarRadius * 2,
                                height: 1,
                                backgroundColor: "rgba(255,255,255,0.05)",
                            }}
                        />

                        {/* destination */}
                        {hasDestination ? (
                        <View
                            style={{
                                position: "absolute",
                                left: centre.x - 15,
                                top: centre.y - 15,
                                width: 30,
                                height: 30,
                                borderRadius: 15,
                                backgroundColor: "rgba(34,197,94,0.18)",
                                alignItems: "center",
                                justifyContent: "center",
                            }}
                        >
                            <View
                                style={{
                                    width: 10,
                                    height: 10,
                                    borderRadius: 5,
                                    backgroundColor: "#22C55E",
                                }}
                            />
                        </View>
                        ) : null}

                        {/* artisan marker */}
                        <Animated.View
                            style={{
                                position: "absolute",
                                left: -12,
                                top: -12,
                                width: 24,
                                height: 24,
                                alignItems: "center",
                                justifyContent: "center",
                                transform: [
                                    { translateX: marker.x },
                                    { translateY: marker.y },
                                ],
                            }}
                        >
                            <Animated.View
                                style={{
                                    position: "absolute",
                                    width: 24,
                                    height: 24,
                                    borderRadius: 12,
                                    backgroundColor: "#F7931E",
                                    opacity: haloOpacity,
                                    transform: [{ scale: haloScale }],
                                }}
                            />
                            <View
                                style={{
                                    width: 22,
                                    height: 22,
                                    borderRadius: 11,
                                    backgroundColor: "#F7931E",
                                    borderWidth: 2.5,
                                    borderColor: "#0F1A16",
                                    alignItems: "center",
                                    justifyContent: "center",
                                }}
                            >
                                <Ionicons name="construct" size={11} color="#0F1A16" />
                            </View>
                        </Animated.View>
                    </>
                )}
            </View>

            {/* Address */}
            <View
                style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: spacing[4],
                    paddingBottom: spacing[4],
                    paddingTop: spacing[1],
                }}
            >
                <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.55)" />
                <Text
                    numberOfLines={1}
                    style={{ color: "rgba(255,255,255,0.55)", ...typography.tiny, flex: 1 }}
                >
                    {job.address || "Your address"}
                </Text>
            </View>
        </View>
    );
}

export const LIVE_TRACKED_STATUSES = TRACKING_STATUSES;
