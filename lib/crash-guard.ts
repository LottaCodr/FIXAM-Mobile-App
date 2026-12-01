import { logger } from "@/lib/logger";

type GlobalErrorHandler = (error: unknown, isFatal?: boolean) => void;

let installed = false;

/**
 * Keeps a release build from dying silently on an unhandled promise rejection.
 *
 * React Native's ErrorUtils handler is chained rather than replaced so the
 * default red-box / crash behaviour still applies in development.
 */
export function installCrashGuard() {
    if (installed) return;
    installed = true;

    const globalScope = globalThis as unknown as {
        ErrorUtils?: {
            getGlobalHandler?: () => GlobalErrorHandler;
            setGlobalHandler?: (handler: GlobalErrorHandler) => void;
        };
    };

    const errorUtils = globalScope.ErrorUtils;
    if (errorUtils?.setGlobalHandler) {
        const previous = errorUtils.getGlobalHandler?.();
        errorUtils.setGlobalHandler((error, isFatal) => {
            logger.error("Unhandled JS error", {
                fatal: Boolean(isFatal),
                message: logger.describe(error),
            });
            previous?.(error, isFatal);
        });
    }

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
        window.addEventListener("unhandledrejection", (event) => {
            logger.error("Unhandled promise rejection", {
                reason: logger.describe((event as PromiseRejectionEvent).reason),
            });
        });
    }
}
