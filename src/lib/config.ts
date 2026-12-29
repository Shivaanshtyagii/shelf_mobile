import { readEnvironment } from "./environment";

// Expo inlines these only when each name is written out in full. See .env.example.
const { environment, problems } = readEnvironment({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_AUTH_URL: process.env.EXPO_PUBLIC_AUTH_URL,
  EXPO_PUBLIC_WEB_URL: process.env.EXPO_PUBLIC_WEB_URL,
  EXPO_PUBLIC_PROXY_BEARER: process.env.EXPO_PUBLIC_PROXY_BEARER,
  EXPO_PUBLIC_GOOGLE_AUTH: process.env.EXPO_PUBLIC_GOOGLE_AUTH,
  EXPO_PUBLIC_GOOGLE_PLACES: process.env.EXPO_PUBLIC_GOOGLE_PLACES,
  EXPO_PUBLIC_GOOGLE_MAPS_KEY: process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY,
}, __DEV__);

// Refuse to start rather than send an account or a file to the wrong place. `npm run check-env` finds this before a build.
if (problems.length) throw new Error("ShelfHub settings need fixing. " + problems.join(" "));

export const { apiUrl, authUrl, authRelayUrl, webUrl, memberGap, googleAuth, googlePlaces, googleMapsKey } = environment;

/** What to tell someone who can't sign in, in words that don't blame them. */
export const memberGapText = memberGap === "auth-url"
  ? "This build isn’t connected to ShelfHub accounts. You can still find and read notes."
  : memberGap === "proxy-bearer"
    ? "Accounts aren’t available in the app yet. You can still find and read notes here, and sign in on the website."
    : undefined;
