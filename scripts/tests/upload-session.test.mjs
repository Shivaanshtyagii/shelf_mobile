// node --import ./scripts/test-setup.mjs --test scripts/tests/upload-session.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { load, pdfFile, startApp } from "./app.mjs";

test("signing out between parts stops further transfers to signed URLs", async t => {
  const { mock: server, session, Cancelled } = await startApp({ polls: 0 });
  t.after(() => server.close());
  const { uploadFile, limits } = await load("lib/uploads.ts");
  await session.signIn("upload-test@example.com", "shelfhub");
  const file = pdfFile(limits.part + 128);
  const receipt = {};
  let logout;
  const result = uploadFile(file, receipt, {
    onProgress(sent) {
      if (sent === limits.part && !logout) logout = session.signOut();
    },
  }).catch(error => error);
  const outcome = await result;
  await logout;
  assert.ok(logout, "first part was sent");
  assert.equal([...server.documents.values()][0].parts.length, 1);
  assert.ok(outcome instanceof Cancelled);
  assert.deepEqual(receipt, {});

  // A subsequent account must get a new document and transfer its own complete file.
  await session.signIn("second@example.com", "shelfhub");
  const id = await uploadFile(file, receipt);
  assert.equal(server.documents.size, 2);
  assert.equal(server.documents.get(id).status, "READY");
  assert.equal(server.documents.get(id).data.length, file.size);
  await session.signOut();

  // Reusing a completed form after logout cannot return the old account's file id.
  await session.signIn("upload-test@example.com", "shelfhub");
  const fresh = await uploadFile(file, receipt);
  assert.notEqual(fresh, id);
  assert.equal(server.documents.size, 3);
  await session.signOut();
});
