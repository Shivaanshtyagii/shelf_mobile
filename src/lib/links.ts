import * as Clipboard from "expo-clipboard";
import { Alert, Share } from "react-native";
import { showToast } from "@/ui/feedback";
import { webUrl } from "./config";

/** The website's own address for a note or for one of its comments, so a link works with and without the app. */
export function noteLink(id: string, commentId?: string) {
  return `${webUrl}/notes/${id}${commentId ? "#comment-" + commentId : ""}`;
}

/** A shared comment as this app's own route. The website keeps it behind a #, which routes here don't carry. */
export function commentRoute(link: string) {
  const [, before, id, comment] = link.match(/^(.*?)\/?notes\/([\w-]{1,100})\/?(?:\?[^#]*)?#comment-([\w-]{1,100})$/) ?? [];
  return comment === undefined ? link : `${before}/notes/${id}?comment=${comment}`;
}

/** Android shows three buttons at most, which is what this needs. */
export function shareLink(title: string, link: string, message = link) {
  Alert.alert(title, undefined, [
    { text: "Cancel", style: "cancel" },
    { text: "Copy link", onPress: () => void Clipboard.setStringAsync(link).then(() => showToast("Link copied."), () => showToast("The link couldn’t be copied.")) },
    { text: "Share", onPress: () => void Share.share({ message }).catch(() => showToast("Sharing isn’t available right now.")) },
  ], { cancelable: true });
}
