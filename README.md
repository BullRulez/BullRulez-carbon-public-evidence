# AMX / CARBON° Public Evidence Archive

This repository holds detached, public-safe evidence summaries and reproducibility references. Private implementation source, credentials, customer information and internal prompts are not mirrored here. Every claim is bounded by the artifact and verification scope stated in its record.

## CARBON° Evidence Showroom — 10 December 2026

- [Live CARBON° Public Evidence Dossier](showroom/CARBON_PUBLIC_EVIDENCE_DOSSIER_2026-12-10.md) — captured from the live machine-readable dossier endpoint; preserves all seven V2.2 claim records and canonical SHA-256 digests, including the explicit first-party scope limitation on the 930-assertion headline.
- [EVID-08 Black-Box JVR Receipt Access Record](showroom/EVID-08_BLACK_BOX_JVR_RECEIPT_ACCESS.md) — retrieval guide for the owner-reported V2.3 2:1 and 3:1 results. It records the reported figures and the exact source route, while identifying the primary receipt JSON and digest capture still outstanding.
- [Showroom index](showroom/README.md)
- Live source: https://carbon.amillimatrix.com/api/carbon/evidence/dossier

The 930-assertion headline is defined by the captured V2.2 dossier as 880/880 first-party D04 negative-control matrix assertions plus 50/50 Marketplace and perimeter CI checks. It is not an external run on the 619-task SWE-PatchTest dataset. The dossier also labels the $100,000 DS-0188 figure as an active valuation inquiry, not settled revenue. The distinct 2:1 and 3:1 black-box JVR results are recorded as owner-reported in the EVID-08 access record; their primary V2.3 receipts and hashes must be captured before presenting them as independently checked public evidence.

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

- [Two-build delivery benchmark: Marketplace and Search](builds/AMX_TWO_BUILD_BENCHMARK_2026-10-08_09.md) — Marketplace 50/50; Search 36/36 Search-specific tests and 81/81 full-repository CI; exact commit, CI, runtime/container and deployment identifiers; combined recorded windows 5h 56m 36s.

## D04 enterprise-controls evidence — 10 October 2026

- [D04 frozen-test and counting-integrity record](enterprise/D04_COUNTING_INTEGRITY_AND_CLEAN_RUN_2026-10-10.md) — original 88-control vector, unchanged-test measured-scope correction to 143/148 (96.62%), five unmeasured controls, and the separate Owner-reported clean rerun with its primary-artifact gap disclosed.

The build record separates Owner-attested continuous-session context from repository and CI timestamps. The D04 record separates the preserved original vector, its arithmetic/classification correction, and the distinct Owner-reported clean execution. Neither publication claims third-party certification, world ranking, customer revenue, or production readiness beyond the specific evidence stated in the respective record.
