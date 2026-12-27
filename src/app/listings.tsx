import { useLocalSearchParams } from "expo-router";
import { MyListings } from "@/features/listings/my-listings";

export default function ListingsRoute() {
  return <MyListings show={useLocalSearchParams<{ show?: string }>().show} />;
}
