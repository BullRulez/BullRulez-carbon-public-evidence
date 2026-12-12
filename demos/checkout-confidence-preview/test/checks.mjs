import assert from "node:assert/strict";
import { CheckoutFlowFixture, FlowError, signTestEvent } from "../src/checkout-flow.mjs";

const TEST_SECRET = "synthetic-only-secret-do-not-use-in-production";
const makeEvent = (overrides = {}) => ({
  id: "evt-auth-1",
  type: "payment.authorized",
  orderId: "ord-1",
  amountMinor: 2599,
  currency: "ZAR",
  ...overrides,
});

function send(api, event, { trustedTenantId = "tenant-a", signatureOverride } = {}) {
  const rawBody = JSON.stringify(event);
  return api.applyWebhook({
    trustedTenantId,
    rawBody,
    signature: signatureOverride ?? signTestEvent(rawBody, TEST_SECRET),
    secret: TEST_SECRET,
  });
}

function expectFlowError(action, status, code) {
  assert.throws(action, (error) => {
    assert.ok(error instanceof FlowError);
    assert.equal(error.status, status);
    assert.equal(error.code, code);
    return true;
  });
}

export const CHECKS = [
  {
    id: "PAY-01", group: "signature", title: "Rejects a forged webhook signature",
    run(api) {
      const event = makeEvent();
      const raw = JSON.stringify(event);
      expectFlowError(() => api.applyWebhook({ trustedTenantId: "tenant-a", rawBody: raw, signature: "0".repeat(64), secret: TEST_SECRET }), 401, "INVALID_SIGNATURE");
    },
  },
  {
    id: "PAY-02", group: "idempotency", title: "Replays duplicate delivery without a second state change",
    run(api) {
      const event = makeEvent();
      const first = send(api, event);
      const replay = send(api, event);
      assert.equal(first.replayed, false);
      assert.equal(replay.replayed, true);
      assert.equal(api.ledger.length, 1);
      assert.equal(api.getOrder({ trustedTenantId: "tenant-a", orderId: "ord-1" }).status, "AUTHORIZED");
    },
  },
  {
    id: "PAY-03", group: "idempotency", title: "Rejects event-ID reuse with a changed payload",
    run(api) {
      send(api, makeEvent());
      expectFlowError(() => send(api, makeEvent({ amountMinor: 2600 })), 409, "EVENT_ID_CONFLICT");
      assert.equal(api.ledger.length, 1);
    },
  },
  {
    id: "PAY-04", group: "tenant-isolation", title: "Prevents one tenant from applying an event to another tenant's order",
    run(api) {
      expectFlowError(() => send(api, makeEvent(), { trustedTenantId: "tenant-b" }), 404, "ORDER_NOT_FOUND");
      assert.equal(api.getOrder({ trustedTenantId: "tenant-a", orderId: "ord-1" }).status, "CREATED");
    },
  },
  {
    id: "PAY-05", group: "state", title: "Rejects capture before authorization",
    run(api) {
      expectFlowError(() => send(api, makeEvent({ id: "evt-cap-early", type: "payment.captured" })), 409, "INVALID_TRANSITION");
    },
  },
  {
    id: "PAY-06", group: "state", title: "Rejects settlement before capture",
    run(api) {
      expectFlowError(() => send(api, makeEvent({ id: "evt-set-early", type: "payment.settled" })), 409, "INVALID_TRANSITION");
    },
  },
  {
    id: "PAY-07", group: "amount-currency", title: "Rejects amount or currency drift",
    run(api) {
      expectFlowError(() => send(api, makeEvent({ id: "evt-wrong-amount", amountMinor: 1 })), 409, "PAYMENT_MISMATCH");
      assert.equal(api.getOrder({ trustedTenantId: "tenant-a", orderId: "ord-1" }).status, "CREATED");
    },
  },
  {
    id: "PAY-08", group: "state", title: "Accepts the valid authorization-to-capture-to-settlement sequence",
    run(api) {
      send(api, makeEvent({ id: "evt-auth-flow" }));
      send(api, makeEvent({ id: "evt-cap-flow", type: "payment.captured" }));
      const settled = send(api, makeEvent({ id: "evt-set-flow", type: "payment.settled" }));
      assert.equal(settled.order.status, "SETTLED");
      assert.deepEqual(api.ledger.map((entry) => entry.status), ["AUTHORIZED", "CAPTURED", "SETTLED"]);
    },
  },
];
