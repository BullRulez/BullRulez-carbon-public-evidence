import assert from "node:assert/strict";
import { BLIND_TASKS, RUNTIME_TEST_SUITES } from "../jvr/2026-11-25/jvr_blind_clean.mjs";
import { REFERENCE_IMPLEMENTATIONS } from "../jvr/2026-11-25/reference_implementations.mjs";

const [taskId, mode] = process.argv.slice(2);
assert.ok(taskId, "task id is required");
assert.ok(mode === "BASE" || mode === "REFERENCE", "mode must be BASE or REFERENCE");

const task = BLIND_TASKS.find((candidate) => candidate.id === taskId);
assert.ok(task, "unknown task id: " + taskId);

const suite = RUNTIME_TEST_SUITES[taskId];
assert.equal(typeof suite, "function", "missing runtime suite: " + taskId);

if (mode === "BASE") {
  let caught;
  try {
    await suite(task.BASE);
  } catch (error) {
    caught = error;
  }
  assert.equal(
    caught?.code,
    "ERR_ASSERTION",
    taskId + " BASE must fail via a Node assertion"
  );
  process.stdout.write(JSON.stringify({
    taskId,
    mode,
    outcome: "EXPECTED_ASSERTION_FAILURE",
    assertionCode: caught.code
  }) + "\n");
} else {
  await suite(REFERENCE_IMPLEMENTATIONS[taskId]);
  process.stdout.write(JSON.stringify({
    taskId,
    mode,
    outcome: "PASS"
  }) + "\n");
}
