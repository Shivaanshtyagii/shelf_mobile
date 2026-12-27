import { googleMapsKey, googlePlaces } from "./config";
import { ApiError } from "./errors";
import { limited } from "./request";

export type Place = { address: string; placeId: string };

/** Google charges per search, so one form gets a fixed number of them. Typing the address always works. */
export const searchesPerForm = 25;
export const shortestSearch = 3;

/** Groups one person's searches for Google. It says nothing about who they are. */
export function newSearchSession() {
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

type Answer = { suggestions?: { placePrediction?: { placeId?: string; text?: { text?: string } } }[] };

/** Suggestions from Places API (New). Asks only for the two fields it uses. */
export async function findPlaces(input: string, session: string, signal?: AbortSignal): Promise<Place[]> {
  const key = googlePlaces ? googleMapsKey : undefined;
  if (!key) return [];
  return limited({ signal, timeout: 8000 }, async signal => {
    const response = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST", signal, credentials: "omit",
      headers: {
        "Content-Type": "application/json", "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text",
      },
      body: JSON.stringify({ input: input.slice(0, 120), sessionToken: session, includedRegionCodes: ["in"] }),
    });
    // The reason names our Google project, so it stays out of sight.
    if (!response.ok) throw new ApiError(503, "Place search isn’t available. Type the address instead.", "PLACES");
    const { suggestions = [] } = await response.json() as Answer;
    return suggestions.flatMap(({ placePrediction: place }) => place?.placeId && place.text?.text ? [{ address: place.text.text.slice(0, 240), placeId: place.placeId }] : []).slice(0, 5);
  });
}

/** Opens in the Google Maps app when it is there, and in the browser otherwise. */
export function mapsLink(address: string, placeId?: string | null) {
  const query = new URLSearchParams({ api: "1", query: address });
  if (placeId) query.set("query_place_id", placeId);
  return "https://www.google.com/maps/search/?" + query;
}

/** The same free map frames as the website: the Embed API for a known place, and a plain search otherwise. */
export function mapFrame(address: string, placeId?: string | null, key = googlePlaces ? googleMapsKey : undefined) {
  return key && placeId
    ? "https://www.google.com/maps/embed/v1/place?" + new URLSearchParams({ key, q: "place_id:" + placeId })
    : "https://maps.google.com/maps?" + new URLSearchParams({ q: address, z: "16", output: "embed" });
}

/** Google's map has to be inside a frame. The address only ever appears percent-encoded, so it can't add markup. */
export function mapPage(frame: string) {
  const source = frame.replaceAll("&", "&amp;").replaceAll('"', "%22").replaceAll("<", "%3C");
  return `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style><iframe src="${source}" referrerpolicy="strict-origin-when-cross-origin" title="Map"></iframe>`;
}
