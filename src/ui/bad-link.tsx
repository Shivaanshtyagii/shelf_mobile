import { useRouter } from "expo-router";
import { Notice } from "./feedback";
import { Page } from "./page";

export function BadLink() {
  const router = useRouter();
  return <Page><Notice title="This link doesn’t lead anywhere" action="Find notes" onAction={() => router.replace("/")}>It may be incomplete, or what it pointed to is gone.</Notice></Page>;
}
