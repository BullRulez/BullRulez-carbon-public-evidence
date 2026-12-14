// verify.mjs — One-command cryptographic & live subprocess verification for CARBON° Series III (36-Candidate JVR).
// Zero external dependencies (Node 22 native). Re-executes s3_harness.mjs in isolated subprocesses and verifies
// every SHA-256 digest and per-worker score against the sealed S3_BENCHMARK_RECEIPT.json.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const harnessPath = path.join(__dirname, "s3_harness.mjs");
const receiptPath = path.join(__dirname, "S3_BENCHMARK_RECEIPT.json");
const workersDir = path.join(__dirname, "workers");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// 1. Load sealed receipt & verify internal receiptSha256
const receiptRaw = fs.readFileSync(receiptPath, "utf8");
const sealedReceipt = JSON.parse(receiptRaw);
const { receiptSha256: recordedReceiptSha, ...receiptBody } = sealedReceipt;
const recomputedReceiptSha = sha256(JSON.stringify(receiptBody, null, 2) + "\n");
assert.equal(
  recomputedReceiptSha,
  recordedReceiptSha,
  `Receipt SHA-256 mismatch: expected ${recordedReceiptSha}, got ${recomputedReceiptSha}`
);

// 2. Verify s3_harness.mjs digest matches sealed receipt
const actualHarnessSha = sha256(fs.readFileSync(harnessPath, "utf8"));
assert.equal(
  actualHarnessSha,
  sealedReceipt.harnessSha256,
  `Harness SHA-256 mismatch: expected ${sealedReceipt.harnessSha256}, got ${actualHarnessSha}`
);

// 3. Verify every worker file digest matches sealed receipt & build CLI args
const cliArgs = [harnessPath];
for (const entry of sealedReceipt.workers) {
  const workerPath = path.join(workersDir, `${entry.worker}.mjs`);
  assert.ok(fs.existsSync(workerPath), `Missing worker file: ${workerPath}`);
  const actualWorkerSha = sha256(fs.readFileSync(workerPath, "utf8"));
  assert.equal(
    actualWorkerSha,
    entry.fileSha256,
    `Worker ${entry.worker} SHA-256 mismatch: expected ${entry.fileSha256}, got ${actualWorkerSha}`
  );
  cliArgs.push("--worker", `${entry.worker}=${workerPath}`);
}

// 4. Re-execute s3_harness.mjs in isolated subprocesses and assert exact match
const stdout = execFileSync(process.execPath, cliArgs, {
  encoding: "utf8",
  maxBuffer: 10 * 1024 * 1024,
});
const liveReceipt = JSON.parse(stdout);

assert.equal(liveReceipt.schemaVersion, sealedReceipt.schemaVersion);
assert.equal(liveReceipt.harnessSha256, sealedReceipt.harnessSha256);
assert.deepEqual(liveReceipt.corpusCounts, sealedReceipt.corpusCounts);
assert.equal(liveReceipt.workers.length, sealedReceipt.workers.length);

const rows = [];
for (let i = 0; i < sealedReceipt.workers.length; i += 1) {
  const expected = sealedReceipt.workers[i];
  const actual = liveReceipt.workers[i];
  assert.deepEqual(actual, expected, `Live result drift for worker ${expected.worker}`);
  rows.push({
    worker: actual.worker,
    failClosedPass: actual.failClosedPass,
    jvrScore: actual.jvrScore,
    gold: actual.gold,
    base: actual.base,
    mutants: actual.mutants,
  });
}

console.table(rows);
console.log(`RECEIPT_SHA256_VERIFIED: ${recordedReceiptSha}`);
console.log(`HARNESS_SHA256_VERIFIED: ${actualHarnessSha}`);
console.log(`WORKERS_REPRODUCED: ${rows.length}/${sealedReceipt.workers.length}`);
console.log("SERIES3_JVR_VERIFICATION: PASS");
