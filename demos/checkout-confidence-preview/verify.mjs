import assert from "node:assert/strict";
import { CHECKS } from "./test/checks.mjs";
import { CheckoutFlowFixture } from "./src/checkout-flow.mjs";

function runSuite(label, seeded) {
  const results = CHECKS.map((check) => {
    const api = new CheckoutFlowFixture({ seeded });
    api.createOrder({ id: "ord-1", tenantId: "tenant-a", amountMinor: 2599, currency: "ZAR" });
    try {
      check.run(api);
      return { id: check.id, group: check.group, result: "PASS" };
    } catch (error) {
      return { id: check.id, group: check.group, result: "FAIL", detail: error instanceof Error ? error.message : String(error) };
    }
  });
  const failed = results.filter((item) => item.result === "FAIL");
  return { label, checks: results.length, passed: results.length - failed.length, failed: failed.length, failedGroups: [...new Set(failed.map((item) => item.group))].sort(), results };
}

const seeded = runSuite("DELIBERATELY-SEEDED", true);
const corrected = runSuite("CORRECTED-REFERENCE", false);

assert.equal(CHECKS.length, 8, "Expected exactly eight synthetic checks.");
assert.deepEqual(seeded.failedGroups, ["idempotency", "signature", "tenant-isolation"]);
assert.equal(corrected.passed, 8);
assert.equal(corrected.failed, 0);

for (const suite of [seeded, corrected]) {
  console.log(`\n${suite.label}: ${suite.passed}/${suite.checks} passed; ${suite.failed} failed`);
  for (const result of suite.results) console.log(`${result.result.padEnd(4)} ${result.id} [${result.group}]${result.detail ? ` — ${result.detail}` : ""}`);
}
console.log("\nVERIFICATION: PASS");
console.log(`SEEDED_DEFECT_GROUPS: ${seeded.failedGroups.join(", ")}`);
console.log(`CORRECTED_REFERENCE: ${corrected.passed}/${corrected.checks}`);
