import type { ViewStyle } from "react-native";

/**
 * FixAm uses a flat, shadow-free surface language: separation comes from
 * borders, background tints and spacing instead of drop shadows / elevation.
 *
 * These tokens are intentionally empty so every `...theme.shadow.*` spread in
 * the app is a no-op. Keeping the keys means existing call sites stay valid.
 */
const flat: ViewStyle = {};

export const shadow = {
    none: flat,
    sm: flat,
    md: flat,
    lg: flat,
};

export type Shadow = typeof shadow;
