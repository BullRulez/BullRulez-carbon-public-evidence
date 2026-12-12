# Independent Verification Recheck — 12 December 2026

## Execution receipt

- Source: public repository files under `demos/checkout-confidence-preview/`.
- Runtime: Node.js v22.16.0; npm 10.9.2.
- Command: `npm test`.
- Exit code: 0.
- Execution mode: isolated local copy of the public synthetic fixture.

## Result

| Suite | Passed | Failed | Interpretation |
|---|---:|---:|---|
| DELIBERATELY-SEEDED | 4/8 | 4/8 | Expected defect detection against the intentionally weakened fixture. |
| CORRECTED-REFERENCE | 8/8 | 0/8 | All eight synthetic checks passed against the corrected reference fixture. |

The four expected seeded failures were:

- `PAY-01` — forged webhook signature accepted by the seeded fixture.
- `PAY-02` — duplicate delivery was not replay-safe in the seeded fixture.
- `PAY-03` — event ID reuse with a changed payload was not bound to the original event in the seeded fixture.
- `PAY-04` — cross-tenant event was not rejected by the seeded fixture.

The corrected reference passed `PAY-01` through `PAY-08`, including tenant isolation, payment-state transitions and amount/currency consistency.

**Overall fixture verification: PASS.** The seeded 4/8 result is intentional: these four failures demonstrate that the checks detect the deliberately inserted defects. They are not failures of the corrected reference suite.

## Source file SHA-256

The following hashes identify the exact source files used for this local recheck:

| File | SHA-256 |
|---|---|
| `package.json` | `59b927d77a2a0a9ea28d9057f370abd5fa938561b318807704accc46b9291994` |
| `verify.mjs` | `cb1d97a7ed87a6691817e38b40f1b36e63fb70d5b95d2e4720573971f7196a59` |
| `src/checkout-flow.mjs` | `02c30ad9c4297616acf1d3577133ee434ba4633f685066e54c6615c4cc398a6e` |
| `test/checks.mjs` | `21ca2a0602d2be307b15ebd3229d0603a075ec80f4308920613600043fc49ebe` |

## Scope and limitations

The files were copied from the public repository into an isolated temporary directory and run locally. The fixture uses synthetic in-memory data and its own test-only secret. No third-party packages, external network calls, payment provider, customer system, production credential, charge, refund, invoice or settlement were used.

This recheck confirms reproducibility of the published synthetic demonstration only. It does not verify the private CARBON Business Router implementation, the pending settlement-durability pull request, any production payment integration, processor certification, buyer-specific controls, or a live customer finding. It is not evidence of collected revenue.

The pending private Router correction remains separately unverified until its own CI executes successfully.
