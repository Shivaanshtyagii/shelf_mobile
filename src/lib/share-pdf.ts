import * as Sharing from "expo-sharing";

/** Opens the share sheet for a PDF on this phone. Android reads the MIME type and iOS the UTI. */
export function sharePdf(uri: string) {
  return Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
}
