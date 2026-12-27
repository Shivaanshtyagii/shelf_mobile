import { ApiError, Cancelled } from "./errors.ts";

export type Limits = { signal?: AbortSignal; ended?: AbortSignal; timeout?: number };

/**
 * Runs one request with a deadline and up to two ways to stop it.
 * `signal` belongs to the caller. `ended` fires when the account signs out.
 */
export async function limited<T>({ signal, ended, timeout = 20_000 }: Limits, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let expired = false;
  const stop = () => controller.abort();
  const timer = setTimeout(() => { expired = true; stop(); }, timeout);
  if (signal?.aborted || ended?.aborted) stop();
  signal?.addEventListener("abort", stop);
  ended?.addEventListener("abort", stop);
  try {
    if (controller.signal.aborted) throw new Cancelled();
    const result = await run(controller.signal);
    // Some native calls resolve even after abort. Apply the same rules as a rejected request.
    if (controller.signal.aborted) throw new Cancelled();
    return result;
  } catch (error) {
    if (signal?.aborted || ended?.aborted) throw new Cancelled();
    if (expired) throw new ApiError(504, "ShelfHub took too long to answer. Try again.", "TIMEOUT");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
    ended?.removeEventListener("abort", stop);
  }
}

/** Waits, unless the work is cancelled first. */
export function pause(milliseconds: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new Cancelled());
    const stop = () => { clearTimeout(timer); reject(new Cancelled()); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", stop); resolve(); }, milliseconds);
    signal?.addEventListener("abort", stop, { once: true });
  });
}
