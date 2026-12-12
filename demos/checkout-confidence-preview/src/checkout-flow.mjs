import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export class FlowError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "FlowError";
    this.status = status;
    this.code = code;
  }
}

const clone = (value) => structuredClone(value);
const digest = (value) => createHash("sha256").update(value).digest("hex");

export function signTestEvent(rawBody, testSecret) {
  return createHmac("sha256", testSecret).update(rawBody).digest("hex");
}

function safeSignatureEqual(expected, supplied) {
  if (typeof supplied !== "string" || !/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const left = Buffer.from(expected, "hex");
  const right = Buffer.from(supplied, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Synthetic in-memory checkout/webhook reference fixture.
 * It does not contact a payment provider, create a charge, or perform I/O.
 * `seeded: true` deliberately disables selected controls so the checks can
 * prove that they detect the declared defect classes.
 */
export class CheckoutFlowFixture {
  constructor({ seeded = false } = {}) {
    this.seeded = seeded;
    this.orders = new Map();
    this.events = new Map();
    this.ledger = [];
  }

  createOrder({ id, tenantId, amountMinor, currency }) {
    if (!id || !tenantId || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || !/^[A-Z]{3}$/.test(currency)) {
      throw new FlowError(422, "INVALID_ORDER", "Order fields are invalid.");
    }
    if (this.orders.has(id)) throw new FlowError(409, "ORDER_EXISTS", "Order already exists.");
    const order = { id, tenantId, amountMinor, currency, status: "CREATED" };
    this.orders.set(id, order);
    return clone(order);
  }

  applyWebhook({ trustedTenantId, rawBody, signature, secret }) {
    if (typeof rawBody !== "string" || rawBody.length === 0) {
      throw new FlowError(400, "INVALID_BODY", "A raw event body is required.");
    }

    if (!this.seeded) {
      const expected = signTestEvent(rawBody, secret);
      if (!safeSignatureEqual(expected, signature)) {
        throw new FlowError(401, "INVALID_SIGNATURE", "Webhook signature is invalid.");
      }
    }

    let event;
    try {
      event = JSON.parse(rawBody);
    } catch {
      throw new FlowError(400, "INVALID_JSON", "Webhook body must be valid JSON.");
    }

    if (!event || typeof event.id !== "string" || !event.id || typeof event.type !== "string" || !event.orderId) {
      throw new FlowError(422, "INVALID_EVENT", "Event identity, type and order are required.");
    }

    const eventDigest = digest(rawBody);
    if (!this.seeded) {
      const prior = this.events.get(event.id);
      if (prior) {
        if (prior.digest !== eventDigest) {
          throw new FlowError(409, "EVENT_ID_CONFLICT", "Event ID was reused with a different payload.");
        }
        return { replayed: true, order: clone(this.orders.get(prior.orderId)) };
      }
    }

    const order = this.orders.get(event.orderId);
    if (!order) throw new FlowError(404, "ORDER_NOT_FOUND", "Order not found.");

    if (!this.seeded && order.tenantId !== trustedTenantId) {
      throw new FlowError(404, "ORDER_NOT_FOUND", "Order not found.");
    }

    if (event.amountMinor !== order.amountMinor || event.currency !== order.currency) {
      throw new FlowError(409, "PAYMENT_MISMATCH", "Event amount or currency does not match the order.");
    }

    const transitions = {
      "payment.authorized": ["CREATED", "AUTHORIZED"],
      "payment.captured": ["AUTHORIZED", "CAPTURED"],
      "payment.settled": ["CAPTURED", "SETTLED"],
    };
    const transition = transitions[event.type];
    if (!transition || order.status !== transition[0]) {
      throw new FlowError(409, "INVALID_TRANSITION", "Payment event is not valid for the current order state.");
    }

    order.status = transition[1];
    this.ledger.push({ eventId: event.id, orderId: order.id, type: event.type, status: order.status });
    if (!this.seeded) this.events.set(event.id, { digest: eventDigest, orderId: order.id });
    return { replayed: false, order: clone(order) };
  }

  getOrder({ trustedTenantId, orderId }) {
    const order = this.orders.get(orderId);
    if (!order || (!this.seeded && order.tenantId !== trustedTenantId)) {
      throw new FlowError(404, "ORDER_NOT_FOUND", "Order not found.");
    }
    return clone(order);
  }
}
