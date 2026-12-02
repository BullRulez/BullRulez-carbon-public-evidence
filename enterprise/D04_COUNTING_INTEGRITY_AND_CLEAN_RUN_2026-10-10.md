# D04 enterprise-controls benchmark — frozen test, counting correction and clean-run attribution

**Evidence class:** Enterprise-control assessment / scoring-interpretation correction  
**Publication date:** 2 December 2026  
**Benchmark:** AMX-D04-ENTERPRISE-CORPORATE-CONTROLS-V1  
**Frozen scope:** 88 controls across 11 domains, including 70 critical controls  
**Claim ceiling:** AMX-defined internal composite benchmark. This is not an ISO, COBIT, TOGAF or other third-party certification, attestation, or market percentile.

## 1. What was frozen

The benchmark was frozen on 10 October 2026 with:

- 88 controls;
- 70 critical controls, weighted 2 each;
- 18 normal controls, weighted 1 each;
- total frozen weight: 158;
- PASS rule: at least 90 absolute score, zero critical FAIL, and no unresolved executable queue affecting a critical control.

The counting-integrity receipt confirms that the frozen criteria, weights and pass rule were not changed. The final internal self-repair vector records 88 control records and `criteria_changed=false`, `weights_changed=false`, `pass_rule_changed=false`.

## 2. Original frozen vector — preserved, not overwritten

The immutable original vector records:

| Original disposition | Count |
|---|---:|
| PASS | 77 |
| PARTIAL | 6 |
| FAIL | 5 |
| NOT_EVIDENCED | 0 |
| **Total controls** | **88** |

The five original FAIL entries were VAL03, VAL04, VAL05, VAL06 and VAL08. Their stored evidence strings described absence of current positive commercial evidence:

- no current accepted scope/price evidenced;
- no current contracted work evidenced;
- no current invoice/receivable evidenced;
- no current paid/settled commercial outcome evidenced;
- no complete current end-to-end revenue case exists.

The original weighted arithmetic was:

`143 / 158 = 90.506329…% = 90.51%`

The original JSON remains preserved with its raw all-88 score and historical FAIL label. It has not been replaced by the corrected interpretation.

## 3. Counting-integrity correction — same test, no goalpost change

The correction identified a measurement-classification error: absence of recovered positive commercial evidence had been treated as a measured failure. The five affected controls did not have a bounded exhaustive measurement of the relevant external buyer/contract/invoice/payment population.

Under the existing evidence rule, an unmeasured control is `UNMEASURED_NOT_PROVEN`, not FAIL and not PASS. The five controls therefore remain unresolved evidence questions, but are not counted as measured failures.

The corrected measured-scope arithmetic is:

- original weighted numerator: **143** (unchanged);
- five unmeasured critical controls removed from the measured denominator: **10 weight points**;
- measured denominator: **148**;
- measured-scope result: **143 / 148 = 96.621621…% = 96.62%**;
- measured dispositions: **77 PASS / 6 PARTIAL / 0 measured FAIL / 5 UNMEASURED_NOT_PROVEN**;
- executable queue cutoff: pending adapter queue = 0; ready claims = 0.

Under the original frozen pass rule, the corrected historical measured-scope interpretation is **PASS — 96.62%**, with five controls explicitly remaining `UNMEASURED_NOT_PROVEN`.

**The test was not edited to obtain this result.** The reconciliation is append-only and records no change to the frozen criteria, control set, weights, pass rule, original control vector or historical score. The numerical correction is a reclassification/recomputation of the same immutable evidence, not a fresh execution.

## 4. Separate clean execution — Owner attribution, not silently substituted

The project owner separately reports that the unchanged enterprise test was run again and returned **143/148 (96.62%)**, with zero committed/measured failures. The retained status records do not dispute that the Owner says the run occurred.

However, the separate execution's own immutable 88-row vector and run receipt were not recovered in the accessible source set inspected for this publication. It is therefore published here as **Owner-reported / primary run artifact not independently recovered**, not as a second independently verified execution. Its reported result must not be confused with the independently reproducible 143/148 arithmetic correction in Section 3.

This distinction preserves both facts without conflating them:
1. the historical frozen vector and its independently recomputed measured-scope interpretation are inspectable by their exact source hashes; and
2. the Owner reports a separate clean rerun, but its own primary output is not in the public evidence bundle.

## 5. Preservation and chronology

The following source artifacts are retained unchanged or append-only:

| Source artifact | Git blob SHA |
|---|---|
| Frozen 88-control criteria | `b392cb16ba15bef38d3f281c5144852a355b59b0` |
| Original final internal self-repair vector | `91917922e11baea512782d28efa72f8cac09e7f6` |
| Counting-integrity reconciliation | `e3758318cd91b3a144fe7c1aeb543761a4a6c5b8` |
| Owner result-interpretation clarification | `a1edc33ce35f50bab68b5946dd5eedf855b07957` |
| Separate clean-run status / artifact-recovery note | `e64c92d4de413e65ca42b1abb25c656badd950e3` |

The original 90.51% raw vector remains visible as historical evidence. The 96.62% score is explicitly a measured-scope recomputation of that vector, not a fresh test. The separate Owner-reported rerun remains separately labelled.

## 6. Claim boundaries

This evidence supports a bounded statement that an 88-control internal enterprise-controls benchmark was frozen, executed, and then subjected to an append-only counting-integrity correction that preserved the original test and changed only the classification of five unmeasured controls. The corrected measured-scope calculation is 96.62%, with zero measured FAIL and five unmeasured controls.

It does **not** establish that all 88 controls were individually proven PASS, that the five unresolved controls passed, that external revenue existed, or that a third party certified AMX against an international standard. The separate 143/148 rerun is Owner-reported until its own primary vector and immutable execution receipt are available.

The purpose of publishing this chronology is to make the original result, correction logic, unchanged test boundary and remaining evidence gap inspectable—not to erase the failed initial interpretation or inflate the later claim.
