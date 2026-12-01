import Constants from "expo-constants";

function extra(key: string): string {
    const fromEnv = process.env[key];
    if (fromEnv) return fromEnv;
    const extras = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;
    return extras[key] ?? "";
}

export const env = {
    supabaseUrl: extra("EXPO_PUBLIC_SUPABASE_URL"),
    supabaseAnonKey: extra("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
    paystackPublicKey: extra("EXPO_PUBLIC_PAYSTACK_PUBLIC_KEY"),
    paymentRedirect: extra("EXPO_PUBLIC_PAYMENT_REDIRECT") || "fixam://payment/callback",
};

export function isBackendConfigured() {
    return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

/**
 * Payments can only be taken when the public key is present. The app degrades
 * to "request a job, pay on completion" rather than failing at checkout.
 */
export function isPaymentsConfigured() {
    return Boolean(env.paystackPublicKey);
}

export function isProductionBuild() {
    return typeof __DEV__ !== "undefined" ? !__DEV__ : true;
}

export type ConfigIssue = {
    key: string;
    severity: "fatal" | "warning";
    message: string;
};

/**
 * Configuration problems that must be visible to whoever is running the build.
 * `fatal` means the app cannot talk to the backend at all; `warning` means one
 * feature degrades.
 */
export function configIssues(): ConfigIssue[] {
    const issues: ConfigIssue[] = [];

    if (!env.supabaseUrl) {
        issues.push({
            key: "EXPO_PUBLIC_SUPABASE_URL",
            severity: "fatal",
            message: "Supabase URL is missing — accounts, jobs and artisan registration are off.",
        });
    } else if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(env.supabaseUrl)) {
        issues.push({
            key: "EXPO_PUBLIC_SUPABASE_URL",
            severity: "warning",
            message: "Supabase URL does not look like https://<ref>.supabase.co.",
        });
    }

    if (!env.supabaseAnonKey) {
        issues.push({
            key: "EXPO_PUBLIC_SUPABASE_ANON_KEY",
            severity: "fatal",
            message: "Supabase anon key is missing — the API will reject every request.",
        });
    } else if (!env.supabaseAnonKey.startsWith("eyJ")) {
        issues.push({
            key: "EXPO_PUBLIC_SUPABASE_ANON_KEY",
            severity: "warning",
            message: "Supabase key does not look like a JWT (expected to start with 'eyJ').",
        });
    }

    if (!env.paystackPublicKey) {
        issues.push({
            key: "EXPO_PUBLIC_PAYSTACK_PUBLIC_KEY",
            severity: "warning",
            message: "Paystack public key is missing — checkout cannot take card payments.",
        });
    }

    return issues;
}

export function fatalConfigIssues() {
    return configIssues().filter((issue) => issue.severity === "fatal");
}
