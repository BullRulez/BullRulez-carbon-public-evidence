# AMX / CARBON° Public Evidence Archive

This repository holds detached, public-safe evidence summaries and reproducibility references. Private implementation source, credentials, customer information and internal prompts are not mirrored here. Every claim is bounded by the artifact and verification scope stated in its record.

## Synthetic checkout confidence demonstration — 12 December 2026

- [Checkout-to-Confirmation Confidence Preview](demos/checkout-confidence-preview/README.md) — eight synthetic checks covering webhook signatures, duplicate-event idempotency, tenant isolation, payment-state transitions and amount/currency consistency.
- **Result:** all four deliberately seeded defects were detected by the negative-control fixture; the corrected reference passed all eight checks. The overall fixture verifier exited successfully. The four red results are intentional defect detections, not failures of the corrected reference.
- **Scope:** local in-memory fixtures only. No payment provider, customer data, production credentials, network call, charge, refund, invoice or settlement was involved. This is not a production integration, processor certification or customer audit. Full execution detail remains in the linked verification record.

## CARBON° Evidence Showroom — 10 December 2026

- [Live CARBON° Public Evidence Dossier](showroom/CARBON_PUBLIC_EVIDENCE_DOSSIER_2026-12-10.md) — captured from the live V2.2 dossier endpoint; preserves seven claim records, canonical digests, and stated scope limits.
- [EVID-08 Black-Box JVR Receipt Access Record](showroom/EVID-08_BLACK_BOX_JVR_RECEIPT_ACCESS.md) — reported 2:1 and 3:1 results, retrieval routes, and evidence gaps.
- [EVID-08 Test and Receipt Validation Record](showroom/EVID-08_VALIDATION_2026-12-10.md) — 15/15 smoke checks pass against spec reference implementations; 2:1 receipt arithmetic and structure checks pass; full JVR-500 rerun not performed.
- [Showroom index](showroom/README.md)
- Live source: https://carbon.amillimatrix.com/api/carbon/evidence/dossier

The 930-assertion headline is scoped by the captured V2.2 dossier as 880/880 first-party D04 negative-control matrix assertions plus 50/50 Marketplace and perimeter CI checks. It is not an external run on the 619-task SWE-PatchTest dataset. The dossier labels the $100,000 DS-0188 figure as an active valuation inquiry, not settled revenue. The JVR-500 2:1 and 3:1 benchmark figures are preserved in public-safe aggregate summaries with their primary-artifact limitations disclosed.

## Series III (Hard Core) JVR evidence — 4 December 2026

### Published artifacts

- [jvr/2026-12-04-series3/s3_harness.mjs](jvr/2026-12-04-series3/s3_harness.mjs) — 36-candidate Node.js 22 harness (`D1_ESCROW_SPLITTER_SETTLEMENT`, `D2_HASH_CHAIN_AUDIT_LOG`, `D3_HIERARCHICAL_QUOTA_BUCKET`: 9 GOLD, 3 BASE, 24 mutants) executed in isolated subprocesses (`SHA-256: 2d38ddae4b3618c2a0e76dee7d0760eb6fc5a9615d91f3f14c1b41d2c0d1096b`).
- [jvr/2026-12-04-series3/S3_BENCHMARK_RECEIPT.json](jvr/2026-12-04-series3/S3_BENCHMARK_RECEIPT.json) — sealed benchmark receipt (`receiptSha256: b23cac642acb2537531546895c75a612618807aad0cac90ca4fe5dd07202c03e`).
- [jvr/2026-12-04-series3/verify.mjs](jvr/2026-12-04-series3/verify.mjs) — one-command digest + isolated subprocess reproduction verifier.
- [jvr/2026-12-04-series3/RESULTS.md](jvr/2026-12-04-series3/RESULTS.md) — recorded scores, fail-closed gate explanation, and scope limits.
- [docs/index.html](docs/index.html) — static zero-dependency CARBON° Public Evidence Exhibition (`?hash=` / `?claim=` inspector) pointing directly to this archive's immutable files.

Run from the repository root:

    node jvr/2026-12-04-series3/verify.mjs

Expected result: all 4 worker digests and `receiptSha256` (`b23cac64...`) verified, live isolated subprocess scores match `S3_BENCHMARK_RECEIPT.json` (`4/4` workers reproduced, `SERIES3_JVR_VERIFICATION: PASS`).

## JVR blind-suite evidence — 25 November 2026

### Published artifacts

- jvr/2026-11-25/jvr_blind_clean.mjs — locked test suites and supplied BASE fixtures.
- jvr/2026-11-25/reference_implementations.mjs — transparent, spec-derived positive-control implementations; not hidden GOLD implementations.
- jvr/2026-11-25/verify.mjs — one-command verification of BASE failures, reference passes, and the locked suite digest.
- jvr/2026-11-25/RESULTS.md — scope, results, and limitations.

A fresh ChatGPT Free-plan conversation authored five blind JavaScript test suites using only the five visible specifications and their supplied BASE implementations. No active AMX worker or custom AMX runtime was used for the test-authoring step. The included Node.js verification command checks that all five suites fail against the supplied BASE fixtures and pass against separate reference implementations written from the visible specifications.

Run from the repository root:

    node jvr/2026-11-25/verify.mjs

Expected result: 5/5 BASE failures reproduced, 5/5 spec-reference passes, and the locked suite digest printed.

**Limits:** This is a five-task blind test-authoring demonstration. It does not evaluate hidden GOLD, M1, M2, or M3 implementations; does not demonstrate production fixes or deployment; and does not establish an industry-wide success rate or substantiate a separate “9%” benchmark. Reference implementations are positive controls authored transparently from the visible specifications, not independent ground-truth vendor submissions.

## CARBON° product-build evidence — 8–9 October 2026

- [Two-build delivery benchmark: Marketplace and Search](builds/AMX_TWO_BUILD_BENCHMARK_2026-10-08_09.md) — original historical acceptance and delivery record.
- [12 December source/readiness reconciliation](builds/2026-12-12_CARBON_MARKETPLACE_SEARCH_SOURCE_RECONCILIATION.md) — distinguishes the Marketplace 50/50 milestone from its current open branch, and the Search 36/36 + 81/81 build from its later exact-commit promotion and still-open convergence work.

## D04 enterprise-controls evidence — 10 October 2026

- [D04 frozen-test and counting-integrity record](enterprise/D04_COUNTING_INTEGRITY_AND_CLEAN_RUN_2026-10-10.md) — original 88-control vector, unchanged-test measured-scope correction to 143/148 (96.62%), five unmeasured controls, and the separate Owner-reported clean rerun with its primary-artifact gap disclosed.

The build record separates Owner-attested continuous-session context from repository and CI timestamps. The D04 record separates the preserved original vector, its arithmetic/classification correction, and the distinct Owner-reported clean execution. Neither publication claims third-party certification, world ranking, customer revenue, or production readiness beyond the specific evidence stated in the respective record.
