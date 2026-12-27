import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { ApiError } from "./errors";
import { limits, type Attachment } from "./uploads";

/** Both system pickers copy what was chosen into the app's cache, so no storage or photo permission is needed. */
function attachment(uri: string, name: string, type: string | undefined, size: number | undefined): Attachment {
  if (type !== "application/pdf" && type !== "image/jpeg" && type !== "image/png") throw new ApiError(400, "Choose a PDF, JPEG or PNG file.");
  const bytes = size || new File(uri).size;
  if (!bytes) throw new ApiError(400, "That file is empty. Choose another one.");
  if (type !== "application/pdf" && bytes > limits.photo) throw new ApiError(400, "Choose photos up to 8 MB each.");
  // The server allows 180 characters in a message's file name.
  return { uri, name: name.slice(-180), size: bytes, type };
}

export async function pickDocument(types: readonly Attachment["type"][], largest: number): Promise<Attachment | undefined> {
  const { assets, canceled } = await DocumentPicker.getDocumentAsync({ type: [...types], copyToCacheDirectory: true });
  if (canceled) return undefined;
  const [{ uri, name, mimeType, size }] = assets;
  const file = attachment(uri, name, mimeType ?? (/\.pdf$/i.test(name) ? "application/pdf" : undefined), size);
  if (file.size > largest) throw new ApiError(400, `Choose a file up to ${Math.floor(largest / 1_000_000)} MB.`);
  return file;
}

export async function pickPhotos(limit: number): Promise<Attachment[]> {
  const { assets, canceled } = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"], allowsMultipleSelection: limit > 1, selectionLimit: limit, quality: 0.8, exif: false,
    // iPhones store HEIC, which the server doesn't take.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (canceled) return [];
  // Android ignores the limit on some versions.
  return assets.slice(0, limit).map((asset, index) => attachment(asset.uri, asset.fileName ?? `Photo ${index + 1}.jpg`, asset.mimeType, asset.fileSize));
}
