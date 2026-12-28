/**
 * A password reset link. The email opens a page on the website, which hands the one-time token to
 * shelfhub://reset-password. The token stays out of routes, history and logs, and is used once.
 */
const address = /^(?:shelfhub:\/\/|exp:\/\/127\.0\.0\.1:8081\/--\/|\/)?\/?reset-password(?:\/)?(?:\?(.*))?$/;

let held: string | undefined;

export function resetRoute(link: string) {
  const match = link.match(address);
  if (!match || (link.startsWith("exp:") && !__DEV__)) return link;
  const values = new URLSearchParams(match[1] ?? "").getAll("token");
  held = values.length === 1 && /^[\w.~-]{8,512}$/.test(values[0]) ? values[0] : undefined;
  return "/reset-password";
}

/** The token from the last link, once. */
export function takeResetToken() {
  const token = held;
  held = undefined;
  return token;
}
