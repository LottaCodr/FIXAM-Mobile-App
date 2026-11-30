import { verifyCheckout } from "@/features/payment/services";
import { useJobStore } from "@/store/job.store";
import { useUIStore } from "@/store/ui.store";
import { useTheme } from "@/theme/useTheme";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, Text, View } from "react-native";

export default function PaymentCallback() {
    const { colors, typography } = useTheme();
    const router = useRouter();
    const params = useLocalSearchParams<{
        reference?: string;
        trxref?: string;
        status?: string;
        job?: string;
    }>();
    const markPaid = useJobStore((s) => s.markPaid);
    const showToast = useUIStore((s) => s.showToast);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                if (params.reference || params.trxref) {
                    const res = await verifyCheckout({
                        reference: params.reference ?? params.trxref,
                    });
                    if (res.ok) {
                        const jobs = useJobStore.getState().jobs;
                        const match = jobs.find(
                            (j) =>
                                Boolean(params.reference?.includes(j.id)) ||
                                params.job === j.id,
                        );
                        if (match) markPaid(match.id);
                        showToast("Payment confirmed", "success");
                    } else {
                        showToast("Payment not confirmed", "error");
                    }
                }
            } catch (e) {
                showToast((e as Error).message, "error");
            } finally {
                if (!cancelled) router.replace("/(tabs)/jobs");
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [markPaid, params.job, params.reference, params.trxref, router, showToast]);

    return (
        <View
            style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.background,
            }}
        >
            <ActivityIndicator color={colors.primary} />
            <Text style={{ ...typography.caption, marginTop: 12, color: colors.textSecondary }}>
                Confirming Paystack payment…
            </Text>
        </View>
    );
}
