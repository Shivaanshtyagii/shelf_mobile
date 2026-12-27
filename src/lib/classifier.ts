import { useSyncExternalStore } from "react";
import { Cancelled } from "./errors";

/** Asks the image classifier for one score at a time. The classifier itself lives in features/moderation. */
export type Job = { id: number; image: string };
type Waiting = Job & { resolve: (score: number) => void; reject: (error: Error) => void };

let queue: Waiting[] = [];
let last = 0;
const listeners = new Set<() => void>();

function change(next: Waiting[]) {
  queue = next;
  listeners.forEach(listener => listener());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const currentJob = (): Job | undefined => queue[0];
export const useJob = () => useSyncExternalStore(subscribe, currentJob);

/** The classifier's answer. Without a score, it couldn't look at this picture. */
export function settle(id: number, score?: number) {
  const job = queue.find(waiting => waiting.id === id);
  if (!job) return;
  change(queue.filter(waiting => waiting !== job));
  if (score === undefined || !(score >= 0 && score <= 1)) job.reject(new Error("The picture couldn't be checked."));
  else job.resolve(score);
}

/** How likely a picture is to be explicit, from 0 to 1. `image` is a JPEG or PNG data address. */
export function classify(image: string, { signal, timeout = 45_000 }: { signal?: AbortSignal; timeout?: number } = {}): Promise<number> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Cancelled());
    const id = ++last;
    // Counted from the start, so a classifier that never loads can't hold an upload for ever.
    const timer = setTimeout(() => settle(id), timeout);
    const stop = () => {
      change(queue.filter(waiting => waiting.id !== id));
      finish();
      reject(new Cancelled());
    };
    const finish = () => { clearTimeout(timer); signal?.removeEventListener("abort", stop); };
    signal?.addEventListener("abort", stop, { once: true });
    change([...queue, { id, image, resolve: score => { finish(); resolve(score); }, reject: error => { finish(); reject(error); } }]);
  });
}
