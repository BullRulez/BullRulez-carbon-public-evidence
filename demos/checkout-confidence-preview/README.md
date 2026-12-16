# CARBON° Checkout-to-Confirmation Confidence Preview

A small, public-safe, synthetic demonstration of how to test a payment-to-order event path without touching a real payment provider or customer system.

## What it demonstrates

Eight checks exercise four common failure classes:

- webhook signature verification;
- duplicate-event idempotency and event-ID payload conflicts;
- tenant isolation;
- valid payment-state transitions and amount/currency consistency.

The verification runner first uses a deliberately weakened in-memory fixture to show that the test suite detects signature, idempotency and tenant-isolation defects. It then runs the same checks against a corrected reference fixture.

## Run locally

Requirements: Node.js 20 or newer. No third-party packages or network access are required.

```bash
npm test
```

## How to read the result

This demonstration deliberately runs the same eight checks against two fixtures:

- **Negative control:** four deliberately inserted defects are detected (signature, idempotency and tenant-isolation); the other four control cases pass.
- **Corrected reference:** all eight checks pass, with zero failures.
- **Overall verifier:** exits successfully and reports `VERIFICATION: PASS`.

The negative-control red results are expected: they show that the checks detect the deliberately weakened fixture. They are not failures of the corrected reference. The unabridged execution output and independent recheck are retained in [VERIFICATION.txt](VERIFICATION.txt) and [VERIFICATION_RECHECK_2026-12-12.md](VERIFICATION_RECHECK_2026-12-12.md).

## Important scope limits

- Entirely synthetic and in-memory. It sends no network requests and creates no charge, refund, invoice or settlement.
- The test secret is a fixture value only. It must never be reused in production.
- This is a reference demonstration, not a production payment integration, processor certification, penetration test, customer audit, or evidence that any named business has these defects.
- Production implementations must use the payment provider's current signature-verification and idempotency guidance, trusted tenant context, durable atomic storage, replay controls and independent reconciliation appropriate to the actual system.
- The demo exposes only a narrow test pattern. It contains no AMX private worker logic, prompts, orchestration, hidden benchmark corpus, client data, credentials or proprietary implementation.

## Buyer-facing preview boundary

A complimentary preview can use this synthetic fixture to demonstrate the method. A buyer-specific preview should be limited to one agreed workflow in a buyer-authorised test/sandbox environment or a non-invasive review of a public checkout surface. No live charges, production mutation, broad repository extraction, credential transfer through chat, or unapproved intrusive testing is included.

A useful preview ends with a reproducible result and one safe correction pattern, plus a clearly scoped paid next step where further implementation is warranted. A test pass is not proof of settled revenue or a guarantee of conversion uplift.
