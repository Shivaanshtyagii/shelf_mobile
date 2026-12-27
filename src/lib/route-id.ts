/**
 * An id from a link, or undefined when it isn't one. Links can come from anywhere, and an id such as "../account"
 * would otherwise change which API address the app calls. The website's proxy accepts the same characters.
 */
export function routeId(value: string | string[] | undefined) {
  return typeof value === "string" && /^[\w-]{1,100}$/.test(value) ? value : undefined;
}
