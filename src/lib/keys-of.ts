/** Object.keys that keeps the key type, for label tables such as `sorts`. */
export function keysOf<T extends string>(labels: Record<T, unknown>) {
  return Object.keys(labels) as T[];
}
