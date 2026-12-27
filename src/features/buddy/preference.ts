/** On shows tips, Quiet lets the owl sleep, and Hide removes it. The website offers the same three. */
export type Mode = "On" | "Quiet" | "Hide";
export const modes: Record<Mode, string> = { On: "Show tips", Quiet: "Asleep", Hide: "Hidden" };
export const introDuration = 90_000;

/**
 * What to start with: a choice, or the moment a first visit's introduction ends.
 * Same rules as the website's buddyPreference.ts, without its older format.
 */
export function initialPreference(saved: string | undefined, guest: boolean, now: number): Mode | number {
  if (saved === "Hide" || saved === "On" || saved === "Quiet") return saved;
  if (!guest) return "Quiet";
  if (saved === undefined) return now + introDuration;
  const deadline = Number(saved);
  return deadline > now && deadline <= now + introDuration ? deadline : "Quiet";
}

export function modeAt(value: Mode | number, now: number): Mode {
  return typeof value === "number" ? now < value ? "On" : "Quiet" : value;
}
