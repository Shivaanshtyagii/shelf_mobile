import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, Cancelled } from "./errors.ts";
import { limited, pause } from "./request.ts";

test("an already cancelled operation never starts", async () => {
  const caller = new AbortController();
  caller.abort();
  let started = false;
  await assert.rejects(limited({ signal: caller.signal }, async () => { started = true; }), Cancelled);
  assert.equal(started, false);
});

test("discard a late success even when a native operation ignores cancellation", async () => {
  for (const key of ["signal", "ended"] as const) {
    const caller = new AbortController();
    await assert.rejects(limited({ [key]: caller.signal }, async () => {
      caller.abort();
      return "obsolete";
    }), Cancelled);
  }
});

test("a response that resolves after the deadline is a timeout", async () => {
  await assert.rejects(limited({ timeout: 5 }, signal => new Promise(resolve => {
    signal.addEventListener("abort", () => resolve("too late"), { once: true });
  })), (error: unknown) => error instanceof ApiError && error.code === "TIMEOUT" && error.status === 504);
});

test("sign-out interrupts an upload wait and preserves a normal response", async () => {
  const account = new AbortController();
  assert.equal(await limited({ ended: account.signal }, async () => 42), 42);
  const pending = limited({ ended: account.signal }, signal => pause(5000, signal));
  account.abort();
  await assert.rejects(pending, Cancelled);
});
