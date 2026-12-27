import assert from "node:assert/strict";
import test from "node:test";
import { maxDocumentBytes, partBytes, storageDestination, validPdfPlan, type UploadPlan } from "./storage-plan.ts";

const local = "http://localhost:8787/api";
const endpoint = "https://fixture.r2.cloudflarestorage.com";
const allow = (url: string) => storageDestination(url, local, false);

function plan(size: number): UploadPlan {
  return {
    contentType: "application/pdf", expiresInSeconds: 300, multipart: size > partBytes,
    targets: Array.from({ length: Math.ceil(size / partBytes) }, (_, i) => ({
      partNumber: i + 1, offset: i * partBytes, sizeBytes: Math.min(size - i * partBytes, partBytes),
      url: endpoint + "/test/file?partNumber=" + (i + 1),
    })),
  };
}

test("accept Spring PDF boundaries and a partial final part", () => {
  for (const size of [partBytes, partBytes + 1, partBytes * 2, maxDocumentBytes]) {
    assert.ok(validPdfPlan(plan(size), size, allow));
  }
  assert.equal(validPdfPlan(plan(maxDocumentBytes + 1), maxDocumentBytes + 1, allow), false);
});

test("reject swapped, missing, duplicated or overlapping parts before PUT", () => {
  const size = partBytes + 4;
  const faults: ((p: UploadPlan) => void)[] = [
    p => p.targets.pop(), p => p.targets.reverse(), p => p.targets[1].partNumber = 1,
    p => p.targets[1].offset--, p => p.targets[1].url = p.targets[0].url,
    p => p.targets[1].sizeBytes++, p => p.multipart = false, p => p.contentType = "image/png",
    p => p.expiresInSeconds = 0, p => p.targets[0].url = "https://example.com/part",
  ];
  for (const fault of faults) {
    const candidate = plan(size);
    fault(candidate);
    assert.equal(validPdfPlan(candidate, size, allow), false);
  }
});

test("only allow the configured storage service format for release transfers", () => {
  for (const bad of ["https://example.com/file", endpoint + ".example.com/file",
    endpoint + ":8443/file", endpoint.replace("https", "http") + "/file",
    endpoint + "/file#fragment", "http://localhost:8787/storage/file"]) {
    assert.equal(allow(bad), false);
  }
});

test("the local demo serves files separately from authenticated API routes", () => {
  assert.ok(storageDestination("http://localhost:8787/storage/file", local, true));
  for (const path of ["http://localhost:8080/storage/file", local, local + "/notes/1"]) {
    assert.equal(storageDestination(path, local, true), false);
  }
});
