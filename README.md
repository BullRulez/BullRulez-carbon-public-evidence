# JVR blind-suite evidence — 25 November 2026

## Published artifacts

- jvr/2026-11-25/jvr_blind_clean.mjs — locked test suites and supplied BASE fixtures.
- jvr/2026-11-25/reference_implementations.mjs — transparent, spec-derived positive-control implementations; not hidden GOLD implementations.
- jvr/2026-11-25/verify.mjs — one-command verification of BASE failures, reference passes, and the locked suite digest.
- jvr/2026-11-25/RESULTS.md — scope, results, and limitations.

## What this evidence supports

A fresh ChatGPT Free-plan conversation authored five blind JavaScript test suites using only the five visible specifications and their supplied BASE implementations. No active AMX worker or custom AMX runtime was used for the test-authoring step. The included Node.js verification command checks that all five suites fail against the supplied BASE fixtures and pass against separate reference implementations written from the visible specifications.

Run from the repository root:

    node jvr/2026-11-25/verify.mjs

Expected result: 5/5 BASE failures reproduced, 5/5 spec-reference passes, and the locked suite digest printed.

## Limits

This is a five-task blind test-authoring demonstration. It does not evaluate hidden GOLD, M1, M2, or M3 implementations; does not demonstrate production fixes or deployment; and does not establish an industry-wide success rate or substantiate a separate “9%” benchmark. Reference implementations are positive controls authored transparently from the visible specifications, not independent ground-truth vendor submissions.

---

## Additional AMX delivery evidence — published 2 December 2026

- [Two-build delivery benchmark: CARBON° Marketplace and Search](builds/AMX_TWO_BUILD_BENCHMARK_2026-10-08_09.md) — 8–9 October 2026; Marketplace 50/50; Search 36/36 product tests and 81/81 full-repository CI; commit, CI, container and deployment identifiers; combined recorded windows 5h 56m 36s.
- [D04 enterprise-controls counting-integrity record](enterprise/D04_COUNTING_INTEGRITY_AND_CLEAN_RUN_2026-10-10.md) — original frozen 88-control vector, the unchanged-test measured-scope correction to 143/148 (96.62%), five unmeasured controls, and separate Owner-reported clean rerun with its primary artifact gap clearly disclosed.

These are bounded historical records. The build note separates Owner-attested continuous-session context from repository/CI timestamps. The D04 note separates the preserved original vector, its arithmetic/classification correction, and the distinct Owner-reported clean execution. Neither publication claims third-party certification, world ranking, customer revenue, or production readiness beyond the specific evidence stated in the respective record.
