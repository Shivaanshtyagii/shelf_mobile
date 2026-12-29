// Pure, so the app and scripts/check-env.mjs apply the same rules. Messages name the setting and never print its value.
export type PublicEnv = {
  EXPO_PUBLIC_API_URL?: string;
  EXPO_PUBLIC_AUTH_URL?: string;
  EXPO_PUBLIC_WEB_URL?: string;
  EXPO_PUBLIC_PROXY_BEARER?: string;
  EXPO_PUBLIC_GOOGLE_AUTH?: string;
  EXPO_PUBLIC_GOOGLE_PLACES?: string;
  EXPO_PUBLIC_GOOGLE_MAPS_KEY?: string;
};

export type Environment = {
  apiUrl: string;
  authUrl: string | undefined;
  webUrl: string;
  /** The website's way to Neon Auth. Some mobile networks can't reach Neon itself. Release builds only. */
  authRelayUrl: string | undefined;
  /** Why member actions are off in this build, or undefined when they work. */
  memberGap: "auth-url" | "proxy-bearer" | undefined;
  googleAuth: boolean;
  /** Address suggestions. Off unless they are switched on and have a key, because Google charges for them. */
  googlePlaces: boolean;
  googleMapsKey: string | undefined;
};

const productionHost = "shelfhub.in";

export function isLocalHost(host: string) {
  return host === "localhost" || host.endsWith(".local")
    || /^(127|10)\.\d+\.\d+\.\d+$/.test(host) || /^192\.168\.\d+\.\d+$/.test(host) || /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host);
}

function isProduction(host: string) {
  return host === productionHost || host.endsWith("." + productionHost);
}

/** Checks one address and returns it without a trailing slash. Problems are added to `problems`. */
function address(name: string, value: string, development: boolean, problems: string[]) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    problems.push(`${name} is not a full URL.`);
    return value;
  }
  const local = isLocalHost(url.hostname);
  if (url.username || url.password || url.search || url.hash) problems.push(`${name} must not contain credentials, a query or a fragment.`);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) problems.push(`${name} must use HTTPS. Plain HTTP is only for this computer or its local network.`);
  if (!development && local) problems.push(`${name} points to a local address, which a release build can't use.`);
  return value.replace(/\/+$/, "");
}

export function readEnvironment(env: PublicEnv, development: boolean): { environment: Environment; problems: string[] } {
  const problems: string[] = [];
  const read = (name: "EXPO_PUBLIC_API_URL" | "EXPO_PUBLIC_WEB_URL", fallback: string) =>
    address(name, env[name]?.trim() || fallback, development, problems);

  const apiUrl = read("EXPO_PUBLIC_API_URL", development ? "http://localhost:8080/api" : `https://${productionHost}/api/shelf`);
  const webUrl = read("EXPO_PUBLIC_WEB_URL", development ? "http://localhost:3000" : `https://${productionHost}`);
  const rawAuthUrl = env.EXPO_PUBLIC_AUTH_URL?.trim();
  const authUrl = rawAuthUrl ? address("EXPO_PUBLIC_AUTH_URL", rawAuthUrl, development, problems) : undefined;

  for (const name of ["EXPO_PUBLIC_PROXY_BEARER", "EXPO_PUBLIC_GOOGLE_AUTH", "EXPO_PUBLIC_GOOGLE_PLACES"] as const) {
    if (env[name] && env[name] !== "true" && env[name] !== "false") problems.push(`${name} must be true or false.`);
  }

  const googlePlaces = env.EXPO_PUBLIC_GOOGLE_PLACES === "true";
  const googleMapsKey = env.EXPO_PUBLIC_GOOGLE_MAPS_KEY?.trim() || undefined;
  if (googlePlaces && !googleMapsKey) problems.push("EXPO_PUBLIC_GOOGLE_PLACES needs EXPO_PUBLIC_GOOGLE_MAPS_KEY.");
  if (googleMapsKey && !/^AIza[\w-]{35}$/.test(googleMapsKey)) problems.push("EXPO_PUBLIC_GOOGLE_MAPS_KEY is not a Google Maps browser or app key.");

  let proxied = false;
  if (!problems.length) {
    const api = new URL(apiUrl), web = new URL(webUrl);
    if (web.pathname !== "/") problems.push("EXPO_PUBLIC_WEB_URL must be an origin, without a path.");
    // Stops a development build from writing to live data.
    if (development && isProduction(api.hostname)) problems.push("EXPO_PUBLIC_API_URL points to production. Use a development API.");
    // The Origin sent to Neon Auth comes from the website address, so both must belong to one environment.
    if (!development && isProduction(api.hostname) !== isProduction(web.hostname)) problems.push("EXPO_PUBLIC_API_URL and EXPO_PUBLIC_WEB_URL belong to different environments.");
    proxied = api.pathname.endsWith("/api/shelf");
  }

  const memberGap = !authUrl ? "auth-url" : proxied && env.EXPO_PUBLIC_PROXY_BEARER !== "true" ? "proxy-bearer" : undefined;
  return {
    environment: { apiUrl, authUrl, webUrl, authRelayUrl: !development && proxied && authUrl ? new URL(webUrl).origin + "/api/mobile-auth" : undefined, memberGap, googleAuth: !memberGap && env.EXPO_PUBLIC_GOOGLE_AUTH === "true", googlePlaces, googleMapsKey },
    problems,
  };
}
