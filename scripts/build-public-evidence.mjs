import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BLIND_TASKS, RUNTIME_TEST_SUITES } from "../jvr/2026-11-25/jvr_blind_clean.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const childPath = path.join(root, "scripts/verify-public-evidence-child.mjs");
const suitePath = path.join(root, "jvr/2026-11-25/jvr_blind_clean.mjs");
const referencePath = path.join(root, "jvr/2026-11-25/reference_implementations.mjs");

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function stableStringify(value) {
  if (Array.isArray(value)) {
    return "[" + value.map(stableStringify).join(",") + "]";
  }
  if (value !== null && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((key) =>
      JSON.stringify(key) + ":" + stableStringify(value[key])
    ).join(",") + "}";
  }
  return JSON.stringify(value);
}

function runIsolated(taskId, mode) {
  const result = spawnSync(process.execPath, [childPath, taskId, mode], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 1024 * 1024
  });

  if (result.error) {
    throw new Error("Could not launch isolated " + mode + " process for " + taskId + ": " + result.error.message);
  }
  if (result.status !== 0) {
    throw new Error(
      "Isolated " + mode + " process failed for " + taskId +
      " (exit " + result.status + "): " + (result.stderr || result.stdout).trim()
    );
  }

  const output = result.stdout.trim().split("\n").at(-1);
  let parsed;
  try {
    parsed = JSON.parse(output);
  } catch {
    throw new Error("Invalid JSON result from isolated " + mode + " process for " + taskId);
  }
  assert.equal(parsed.taskId, taskId);
  assert.equal(parsed.mode, mode);
  return parsed;
}

const sourceCommitSha = process.env.GITHUB_SHA ||
  execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
assert.match(sourceCommitSha, /^[0-9a-f]{40}$/i, "source commit SHA must be a full Git SHA");

const suiteSource = Object.entries(RUNTIME_TEST_SUITES)
  .map(([key, fn]) => key + ":" + fn.toString())
  .join("\n");
const suiteSha256 = sha256(suiteSource);
const expectedSuiteSha256 = "5943052940a1f57ea85d39dd1b7a46fa8c987e7b35f92e5eca4705fa2a19214b";
assert.equal(suiteSha256, expectedSuiteSha256, "Locked JVR suite digest changed");

const taskResults = [];
for (const task of BLIND_TASKS) {
  const base = runIsolated(task.id, "BASE");
  const reference = runIsolated(task.id, "REFERENCE");
  assert.equal(base.outcome, "EXPECTED_ASSERTION_FAILURE");
  assert.equal(reference.outcome, "PASS");
  taskResults.push({
    suite: task.id,
    base: base.outcome,
    reference: reference.outcome,
    isolation: "separate-fresh-node-processes"
  });
}

const [suiteBytes, referenceBytes, childBytes, runnerBytes] = await Promise.all([
  readFile(suitePath),
  readFile(referencePath),
  readFile(childPath),
  readFile(fileURLToPath(import.meta.url))
]);

const aliases = [
  "gen333",
  "forx_forensics",
  "anomaly_4nom4l3",
  "governance_librarian"
];

const leaderboardBody = {
  schemaVersion: 1,
  board: "USER_WORKERS_ONLY",
  sourceCommitSha,
  rankingStatus: "UNRANKED_NO_VERIFIED_SUBMISSIONS",
  entries: aliases.map((alias) => ({
    alias,
    status: "NOT_YET_VERIFIED",
    verifiedRuns: 0,
    score: null,
    rank: null
  })),
  futureOptInGhostRunAliases: [],
  exclusions: [
    "internal controls",
    "private adversarial mutants",
    "hidden GOLD or validation implementations"
  ],
  rule: "An alias is ranked only after explicit opt-in and a separately verifiable run receipt."
};
const leaderboardSha256 = sha256(stableStringify(leaderboardBody));
const leaderboard = {
  ...leaderboardBody,
  contentSha256: leaderboardSha256
};

const receiptBody = {
  schemaVersion: 1,
  evidenceType: "CARBON_PUBLIC_JVR_VERIFICATION_RECEIPT",
  source: {
    repository: "BullRulez/BullRulez-carbon-public-evidence",
    commitSha: sourceCommitSha,
    runtime: process.version
  },
  verifier: {
    isolatedProcessesPerCase: true,
    caseCount: taskResults.length * 2,
    taskCount: taskResults.length,
    suiteSha256,
    suiteFileSha256: sha256(suiteBytes),
    referenceImplementationsFileSha256: sha256(referenceBytes),
    childRunnerFileSha256: sha256(childBytes),
    orchestratorFileSha256: sha256(runnerBytes)
  },
  results: taskResults,
  summary: {
    expectedBaseFailures: taskResults.filter((item) => item.base === "EXPECTED_ASSERTION_FAILURE").length,
    referencePasses: taskResults.filter((item) => item.reference === "PASS").length,
    totalSuites: taskResults.length,
    status: "PASS"
  },
  userWorkerLeaderboard: {
    path: "public/leaderboard/user-workers-only.json",
    sha256: leaderboardSha256,
    rankingStatus: leaderboardBody.rankingStatus
  },
  limitations: [
    "Tests only the supplied BASE fixtures and the included visible-specification reference implementations.",
    "Does not evaluate hidden GOLD, M1, M2, or M3 candidates.",
    "Does not prove a production repair, deployment, customer outcome, or revenue.",
    "Does not establish an industry-wide success rate."
  ]
};

assert.equal(receiptBody.summary.expectedBaseFailures, taskResults.length);
assert.equal(receiptBody.summary.referencePasses, taskResults.length);
const receiptSha256 = sha256(stableStringify(receiptBody));
const receipt = {
  ...receiptBody,
  receiptSha256
};

const receiptsDir = path.join(root, "public/receipts");
const leaderboardDir = path.join(root, "public/leaderboard");
await mkdir(receiptsDir, { recursive: true });
await mkdir(leaderboardDir, { recursive: true });

const json = (value) => JSON.stringify(value, null, 2) + "\n";
const receiptText = json(receipt);
const leaderboardText = json(leaderboard);
await writeFile(path.join(receiptsDir, "latest.json"), receiptText);
await writeFile(path.join(receiptsDir, sourceCommitSha + ".json"), receiptText);
await writeFile(path.join(leaderboardDir, "user-workers-only.json"), leaderboardText);

console.log("PUBLIC_JVR_STATUS=PASS");
console.log("BASE_EXPECTED_FAILURES=" + receiptBody.summary.expectedBaseFailures + "/" + taskResults.length);
console.log("REFERENCE_PASSES=" + receiptBody.summary.referencePasses + "/" + taskResults.length);
console.log("SOURCE_COMMIT_SHA=" + sourceCommitSha);
console.log("SUITE_SHA256=" + suiteSha256);
console.log("RECEIPT_SHA256=" + receiptSha256);
console.log("LEADERBOARD_SHA256=" + leaderboardSha256);
