# AMX / CARBON° Public Evidence Archive

This repository holds detached, public-safe evidence summaries and reproducibility references. Private implementation source, credentials, customer information and internal prompts are not mirrored here. Every claim is bounded by the artifact and verification scope stated in its record.

## Synthetic checkout-to-confirmation demo — 12 December 2026

- [Checkout-to-Confirmation Confidence Preview](demos/checkout-confidence-preview/README.md) — eight synthetic checks for webhook signatures, duplicate-event idempotency, tenant isolation, payment-state transitions and amount/currency consistency.
- Verification record: seeded fixture 4/8 passed with four expected detections; corrected reference 8/8 passed. No payment provider, customer data, credentials, network, charge, refund or settlement was used.
- **Limits:** this is a local in-memory reference demo, not a production integration, processor certification, customer audit or evidence that any named business has these defects. The source is intentionally narrow and contains no AMX private engine or hidden benchmark material.

## CARBON° Evidence Showroom — 10 December 2026

- [Live CARBON° Public Evidence Dossier](showroom/CARBON_PUBLIC_EVIDENCE_DOSSIER_2026-12-10.md) — captured from the live V2.2 dossier endpoint; preserves seven claim records, canonical digests, and stated scope limits.
- [EVID-08 Black-Box JVR Receipt Access Record](showroom/EVID-08_BLACK_BOX_JVR_RECEIPT_ACCESS.md) — reported 2:1 and 3:1 results, retrieval routes, and evidence gaps.
- [EVID-08 Test and Receipt Validation Record](showroom/EVID-08_VALIDATION_2026-12-10.md) — 15/15 smoke checks pass against spec reference implementations; 2:1 receipt arithmetic and structure checks pass; full JVR-500 rerun not performed.
- [Showroom index](showroom/README.md)
- Live source: https://carbon.amillimatrix.com/api/carbon/evidence/dossier

The 930-assertion headline is scoped by the captured V2.2 dossier as 880/880 first-party D04 negative-control matrix assertions plus 50/50 Marketplace and perimeter CI checks. It is not an external run on the 619-task SWE-PatchTest dataset. The dossier labels the $100,000 DS-0188 figure as an active valuation inquiry, not settled revenue. The JVR-500 2:1 and 3:1 benchmark figures are preserved in public-safe aggregate summaries with their primary-artifact limitations disclosed.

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
