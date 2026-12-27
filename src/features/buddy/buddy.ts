import { File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { initialPreference, type Mode } from "./preference";

/** One tip for each screen. The wording follows the website's buddyTips.ts, for fingers instead of a pointer. */
export const buddyTips = {
  discover: "Pick an exam to narrow your search. Tap the sliders for subjects and topics.",
  campus: "Tap the sliders to filter by branch and semester.",
  marketplace: "Clear filters to see more listings. Tap a photo to look closer.",
  upload: "Save a draft before you publish. Paper notes? Turn photos into a PDF here.",
  account: "New here? Check your inbox for the verification code after you create an account.",
} as const;
export type BuddyScreen = keyof typeof buddyTips;

// A choice about this phone, not about anyone's account data, so a plain file is enough.
type Saved = Record<string, string>;
let saved: Saved | undefined;
const chosen = new Map<string, Mode | number>();
let reaction: { mood: "happy" | "alert"; id: number } | undefined;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

const settings = () => new File(Paths.document, "study-buddy.json");

function load(): Saved {
  if (saved) return saved;
  try {
    const file = settings();
    const value: unknown = file.exists ? JSON.parse(file.textSync()) : {};
    saved = value && typeof value === "object" ? value as Saved : {};
  } catch {
    saved = {};
  }
  return saved;
}

function keep(key: string, value: Mode | number) {
  chosen.set(key, value);
  saved = { ...load(), [key]: String(value) };
  try {
    settings().write(JSON.stringify(saved));
  } catch {
    // The choice still holds until the app closes.
  }
}

/**
 * The preference of this member, or of guests on this phone. The first one asked for as a guest starts the introduction.
 * Null is a member who isn't known yet.
 */
export function buddyPreference(memberId?: string | null): Mode | number {
  if (memberId === null) return "Quiet";
  const key = memberId ?? "guest";
  if (!chosen.has(key)) {
    const value = initialPreference(load()[key], !memberId, Date.now());
    keep(key, value);
  }
  return chosen.get(key)!;
}

export function setBuddyMode(mode: Mode, memberId?: string) {
  keep(memberId ?? "guest", mode);
  tell();
}

export function useBuddyPreference(memberId?: string | null) {
  return useSyncExternalStore(subscribe, () => buddyPreference(memberId));
}

/** Lets the owl share a success or notice a problem for a moment. */
export function buddyReact(mood: "happy" | "alert") {
  const own = reaction = { mood, id: (reaction?.id ?? 0) + 1 };
  tell();
  setTimeout(() => { if (reaction === own) { reaction = undefined; tell(); } }, 3500);
}

export const useBuddyReaction = () => useSyncExternalStore(subscribe, () => reaction);
