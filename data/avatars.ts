import type { ImageSourcePropType } from "react-native";

/**
 * Demo portraits are bundled in the app (assets/avatars) so they render
 * instantly and offline. Anywhere a profile picture is expected we keep using
 * a plain string, which is either:
 *   - "avatar:<slug>"  -> a bundled portrait
 *   - "https://..."    -> a remote image (real users, backend data)
 *   - ""               -> no picture, the Avatar shows branded initials
 */
export const AVATARS: Record<string, ImageSourcePropType> = {
    "avatar:chinedu-okonkwo": require("../assets/avatars/chinedu-okonkwo.jpg"),
    "avatar:aisha-bello": require("../assets/avatars/aisha-bello.jpg"),
    "avatar:tunde-adebayo": require("../assets/avatars/tunde-adebayo.jpg"),
    "avatar:ngozi-eze": require("../assets/avatars/ngozi-eze.jpg"),
    "avatar:ibrahim-musa": require("../assets/avatars/ibrahim-musa.jpg"),
    "avatar:funke-adeyemi": require("../assets/avatars/funke-adeyemi.jpg"),
    "avatar:emeka-obi": require("../assets/avatars/emeka-obi.jpg"),
    "avatar:segun-adewale": require("../assets/avatars/segun-adewale.jpg"),
    "avatar:fatima-yusuf": require("../assets/avatars/fatima-yusuf.jpg"),
    "avatar:ifeanyi-nwosu": require("../assets/avatars/ifeanyi-nwosu.jpg"),
    "avatar:blessing-okoro": require("../assets/avatars/blessing-okoro.jpg"),
    "avatar:amaka-chukwu": require("../assets/avatars/amaka-chukwu.jpg"),
    "avatar:lotanna-okeke": require("../assets/avatars/lotanna-okeke.jpg"),
    "avatar:amina-yusuf": require("../assets/avatars/amina-yusuf.jpg"),
    "avatar:chioma-ade": require("../assets/avatars/chioma-ade.jpg"),
    "avatar:kemi-balogun": require("../assets/avatars/kemi-balogun.jpg"),
    "avatar:david-banjo": require("../assets/avatars/david-banjo.jpg"),
};

export function resolveAvatarSource(uri?: string | null): ImageSourcePropType | undefined {
    if (!uri) return undefined;
    const bundled = AVATARS[uri];
    if (bundled) return bundled;
    // Unknown seeded key: fall back to initials rather than a broken image.
    if (uri.startsWith("avatar:")) return undefined;
    return { uri };
}
