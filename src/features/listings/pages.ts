/** The same list with one entry somewhere else. A move past either end changes nothing. */
export function moved<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Turns one page a quarter clockwise. */
export function turned<T extends { turns: number }>(list: T[], index: number) {
  return list.map((page, at) => at === index ? { ...page, turns: (page.turns + 1) % 4 } : page);
}
