export function price(minor: number) {
  if (minor === 0) return "Free";
  return "₹" + (minor / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function compact(value: number) {
  if (value < 1000) return String(value);
  const [scaled, unit] = value < 999_950 ? [value / 1000, "k"] : [value / 1_000_000, "M"];
  return scaled.toFixed(1).replace(/\.0$/, "") + unit;
}

export function count(value: number, noun: string) {
  return compact(value) + " " + noun + (value === 1 ? "" : "s");
}

export function fileSize(bytes: number) {
  return bytes >= 1_000_000 ? (bytes / 1_000_000).toFixed(1).replace(/\.0$/, "") + " MB" : Math.max(1, Math.round(bytes / 1000)) + " KB";
}

// Hermes has no Intl.RelativeTimeFormat on iOS.
export function relative(date: string, now = Date.now()) {
  const seconds = Math.max(0, (now - Date.parse(date)) / 1000);
  for (const [unit, size] of [["y", 31536000], ["mo", 2592000], ["w", 604800], ["d", 86400], ["h", 3600], ["m", 60]] as const) {
    if (seconds >= size) return Math.floor(seconds / size) + unit;
  }
  return "Just now";
}
