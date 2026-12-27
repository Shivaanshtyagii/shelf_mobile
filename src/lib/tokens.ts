/** The session cookie as `name=value`, ready to send back in a Cookie header. */
export function sessionCookie(setCookie: string | null): string | undefined {
  return setCookie?.match(/(?:__Secure-)?neon-auth\.session_token=[^;,\s]+/)?.[0];
}

/** Ties a Google sign-in to the app that started it. Neon has shipped this cookie under both spellings. */
export function challengeCookie(setCookie: string | null): string | undefined {
  return setCookie?.match(/(?:__Secure-)?neon-auth\.session_chall[ae]nge=[^;,\s]+/)?.[0];
}

function claims(token: string): { exp?: number; iss?: string } {
  try {
    const payload = token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/");
    return JSON.parse(atob(payload)) as { exp?: number; iss?: string };
  } catch {
    return {};
  }
}

/** Expiry in epoch milliseconds, or 0 when the token cannot be read. */
export function jwtExpiry(token: string): number {
  return (claims(token).exp ?? 0) * 1000;
}

/** Only for spotting a wrong setting early. The server is what verifies tokens. */
export function jwtIssuer(token: string) {
  return claims(token).iss;
}
