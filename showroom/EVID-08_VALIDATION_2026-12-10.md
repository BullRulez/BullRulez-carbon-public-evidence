# EVID-08 — Test and Receipt Validation Record

**Run date:** 10 December 2026  
**Input:** Owner-supplied `JVR-500 Verbatim Test Suite & Execution Harness` attachment  
**Scope:** Test-suite smoke execution and receipt arithmetic/structure checks  
**Classification:** First-party local validation of supplied material; not an independent reproduction of the original 500-case benchmark

## Result

<badge>PASS — supplied test suites / reference smoke run</badge>

All three supplied test-suite modules were executed against a separately written set of five reference implementations matching the five module specifications in the supplied document.

| Check | Result |
|---|---:|
| Supplied test-suite variants run | 3 |
| Spec reference modules per suite | 5 |
| Suite/module executions | 15 |
| Passed | 15 |
| Failed | 0 |

This checks that the supplied test suites execute successfully against spec-conforming reference implementations. It does **not** prove that the original 25 GOLD implementations were run, and it does not reproduce the mutant-kill benchmark.

## 2:1 receipt checks

The supplied document includes a complete JSON block labelled as the 2:1 execution receipt. It parsed successfully as JSON and passed these consistency checks:

- Receipt schema is `carbon-jvr500-2to1-v1`.
- 500 corpus cases; 25 GOLD and 475 mutant cases.
- Actual and expected test executions both equal 1,000.
- GOLD result is 25/25 unanimous, with no recorded GOLD failures.
- 442 killed + 33 surviving = 475 mutant cases.
- 351 caught by both + 13 unique to one evaluator + 78 unique to the other = 442 combined catches.
- 442/475 recalculates to 93.05% when rounded to two decimal places.
- The five benchmark rows each report five GOLD and 95 mutant cases; their combined catches sum to 442 and their individual percentages recalculate correctly.
- Reported elapsed time is 227.92 ms.
- The receipt's `corpusSha256` equals the corpus digest printed in the attachment header.

**Digest limitation:** The document also prints envelope digest `7052940dba6f36da4c9aea778cb2ccaf09fe754240daa01964315fdb8d2602f9`. That value is present consistently in the attachment header and receipt JSON. It was not independently recomputed here: the standalone original receipt file bytes and the precise envelope serialization/hash procedure were not supplied. The full corpus is also absent, so its corpus digest cannot be recomputed.

## 3:1 result checks

The attachment reports 25/25 GOLD and 457/475 mutant catches (96.21%) for the 3:1 ensemble. It also reports 15 additional catches relative to the 2:1 result.

Arithmetic checks:
- 457/475 = 96.21% rounded to two decimal places.
- 442 + 15 = 457.
- 475 − 457 = 18 mutant cases not caught by the reported ensemble.
- The third individual test stream is reported as 360/475 = 75.79%.

**Receipt limitation:** The attachment contains the 3:1 envelope digest `b0c954434565a1a6fcbb724d86996722d543a1f7a3e6091848e3dc253c11653c`, but it does not contain the complete 3:1 receipt JSON. The envelope digest and result are therefore recorded as source-reported values, not independently recomputed receipt contents.

## What was not run

The original JVR-500 benchmark cannot be reproduced from this attachment alone. The following required execution inputs are not included:

1. The actual frozen 500-case corpus (the document supplies its SHA-256 digest, not the corpus bytes).
2. The 25 GOLD reference implementation files and all 475 mutant target implementations.
3. The original runner/environment that bound each test suite to those targets.
4. The complete 3:1 ensemble receipt JSON.

Accordingly, this record does not claim a new 500-case execution, a reproduced 93.05% or 96.21% mutant-kill result, or independent verification of either envelope hash.

## Public-safety handling

The public summary records retain aggregate results and receipt hashes only. Internal evaluator codenames, orchestration details, escaped mutant identifiers, and test-source internals are excluded. The detailed source attachment remains the provenance for the test-suite text; it is not copied into this public archive.

## Files in this archive

- [2:1 public-safe receipt summary](benchmark-receipts/EVID-08-JVR500-2to1-public-summary.json)
- [3:1 public-safe receipt index](benchmark-receipts/EVID-08-JVR500-3to1-receipt-index.json)
- [EVID-08 receipt access record](EVID-08_BLACK_BOX_JVR_RECEIPT_ACCESS.md)

A future full reproduction should preserve the original corpus bytes, exact target set, runner version/environment, raw receipts, and explicit digest serialization rule. The 3:1 receipt JSON should be added unmodified once available.
