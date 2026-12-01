/**
 * Tiny logging facade.
 *
 * Debug noise is suppressed in release builds so a production log only carries
 * things worth acting on. Swap the sink here when a crash reporter is added.
 */

const isDev = typeof __DEV__ !== "undefined" ? __DEV__ : false;

type Meta = Record<string, unknown>;

function emit(level: "debug" | "info" | "warn" | "error", message: string, meta?: Meta) {
    const line = `[FixAm] ${message}`;
    if (level === "debug") {
        if (isDev) console.log(line, meta ?? "");
        return;
    }
    if (level === "info") {
        console.info(line, meta ?? "");
        return;
    }
    if (level === "warn") {
        console.warn(line, meta ?? "");
        return;
    }
    console.error(line, meta ?? "");
}

export const logger = {
    debug: (message: string, meta?: Meta) => emit("debug", message, meta),
    info: (message: string, meta?: Meta) => emit("info", message, meta),
    warn: (message: string, meta?: Meta) => emit("warn", message, meta),
    error: (message: string, meta?: Meta) => emit("error", message, meta),

    /** Normalise an unknown thrown value into a message worth logging. */
    describe: (error: unknown) =>
        error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown error",
};
