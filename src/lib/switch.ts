import type { QueryClient, UseMutationOptions } from "@tanstack/react-query";
import { showToast } from "@/ui/feedback";
import { message } from "./errors";
import { accountSignal } from "./session";

/** Something a member turns on or off, such as following `id`. */
export type Change = { id: string; on: boolean };
/** Shared by taps on the same thing that are on their way together. `server` is what the server last confirmed. */
type Run = { server: boolean; account: AbortSignal };
const runs = new Map<string, Run>();

const all = (client: QueryClient, name: string, id: string) =>
  client.getMutationCache().findAll({ mutationKey: [name] }).filter(mutation => (mutation.state.variables as Change | undefined)?.id === id);

/**
 * A mutation that shows the change at once in every copy, and goes back to what the server holds if it fails.
 * `show` has to be safe to repeat. Taps are sent in order, and the last one decides what is shown.
 */
export function switchOptions(client: QueryClient, name: string, { send, show, done }: {
  send: (change: Change) => Promise<unknown>; show: (change: Change) => void; done: () => void;
}): UseMutationOptions<unknown, Error, Change, Run> {
  const isLast = (id: string) => all(client, name, id).filter(mutation => mutation.state.status === "pending").length === 1;
  const key = (id: string) => name + " " + id;
  return {
    mutationKey: [name], scope: { id: name }, mutationFn: send,
    onMutate: change => {
      const running = runs.get(key(change.id));
      const run = running && !running.account.aborted ? running : { server: !change.on, account: accountSignal() };
      runs.set(key(change.id), run);
      show(change);
      return run;
    },
    onSuccess: (_answer, { on }, run) => {
      run.server = on;
      if (!run.account.aborted) done();
    },
    onError: (error, { id }, run) => {
      // The next person on this phone has their own state.
      if (!run || run.account.aborted) return;
      if (isLast(id)) show({ id, on: run.server });
      showToast(message(error));
    },
    onSettled: (_answer, _error, { id }, run) => {
      if (isLast(id) && runs.get(key(id)) === run) runs.delete(key(id));
    },
  };
}

/**
 * Call this before a request whose answer holds such a state. What it returns gives the state for an id
 * if a tap was running or finished meanwhile, because the answer may have missed it.
 */
export function watchSwitch(client: QueryClient, name: string) {
  const settled = new Set(client.getMutationCache().findAll({ mutationKey: [name] }).filter(mutation => mutation.state.status !== "pending"));
  return (id: string) => {
    const latest = all(client, name, id).filter(mutation => !settled.has(mutation) && mutation.state.status !== "error").at(-1);
    return (latest?.state.variables as Change | undefined)?.on;
  };
}
