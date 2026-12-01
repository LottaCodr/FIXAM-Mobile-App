import * as ImagePicker from "expo-image-picker";

export type PickedImage = {
    uri: string;
    mimeType?: string;
    fileName?: string;
};

/**
 * One place for every artisan image pick (ID document, avatar, portfolio) so
 * permission handling, compression and error copy stay consistent.
 *
 * Returns null when the person cancels — cancelling is not an error.
 */
export async function pickImage(options?: {
    fromCamera?: boolean;
    aspect?: [number, number];
    quality?: number;
}): Promise<PickedImage | null> {
    const fromCamera = options?.fromCamera ?? false;

    const permission = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
        throw new Error(
            fromCamera
                ? "FixAm needs camera access to photograph your ID. Enable it in Settings."
                : "FixAm needs photo access to attach your ID. Enable it in Settings.",
        );
    }

    const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              quality: options?.quality ?? 0.7,
          })
        : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              allowsEditing: Boolean(options?.aspect),
              aspect: options?.aspect,
              quality: options?.quality ?? 0.7,
          });

    if (result.canceled || !result.assets?.length) return null;

    const asset = result.assets[0];
    return {
        uri: asset.uri,
        mimeType: asset.mimeType ?? undefined,
        fileName: asset.fileName ?? undefined,
    };
}
