# CARBON° Public Evidence Dossier — Capture Record

**Captured:** 2026-12-10  
**Source:** https://carbon.amillimatrix.com/api/carbon/evidence/dossier  
**Source status:** `ok: true` · `source: LIVE_VERIFIED_SPINE`  
**Register:** `CARBON-EVIDENCE-DOSSIER-V2.2`  
**Entity boundary:** `AMX_CORE != ANGL3_AIRLOCK != CARBON_OPERATING_EXTENSION`  
**Published claim records:** 7

## Purpose and evidence boundary

This record preserves the live, machine-readable CARBON° evidence register: its exact source route, register version, claim IDs, canonical SHA-256 digests, formulas, classifications, and stated scope limitations. It is a public evidence index, not a claim of independent third-party certification. A digest establishes content identity; it does not alone prove who executed a test, the execution environment, or the truth of the underlying assertion.

## EVID-01 — 930 Verified Assertions

**Dossier headline:** `930 Verified Assertions (880/880 D04 JVR Matrix + 50/50 Marketplace CI)`  
**Classification:** `DEEPSEEK_AND_4MODEL_CITED`  
**Artifact provenance:** `FIRST_PARTY_ARCHIVED_EVALUATION_DIGEST`  
**Canonical SHA-256:** `cc69b18b4f2e937d36c1be65b92aeda5d5918ff3a765a82b01b4d0b1977821b2`

**Live dossier formula:**

`880/880 (88×10) D04 Negative-Control JVR Matrix (13/13 D01 Gate · 0/10 Unsafe Accepted) + 50/50 Marketplace & Perimeter CI = 930 Verified Assertions`

**Material scope limitation returned by the endpoint:** 880/880 is a first-party D04 negative-control matrix on AMX’s own multi-file stack. It is **not** an external run on the 619-task SWE-PatchTest Python dataset. The 880 result is anchored by the archived digest above; the 50/50 Marketplace and perimeter checks execute live in the repository test suite. The dossier's reference to a cited 9.21% SWE-PatchTest Joint Validation Rate is contextual framing, not evidence that AMX ran that external dataset.

## Remaining live dossier claims

| Claim ID | Dossier headline / reconciled scope | Canonical SHA-256 |
|---|---|---|
| `EVID-02-CAS-REJECTIONS-561` | 499/499 PostgreSQL 17 Evidence Spine CAS cycles plus 62 live storefront replay locks = 561. The archive records 499/499 32-writer stale-write rejections; the live storefront adds 2 × 31 replay rejections. | `d8ad3fc0991f547e54d7b8aa3ff4ffa76d6a3414a0ee014603d2b307692e91a0` |
| `EVID-03-JVR-AND-200X-SCOPE` | 19–25 synchronized files / 2,203–2,391 LoC per commit, positioned against an approximately 10–12-line single-file SWE-bench median; dossier reports Search 36/36 F2P, 81/81 full-repository P2P and 50/50 CI. | `7ef32c8bf7eac7e3c6993fbfceac898eb326606f33b690a056e1970309dc33d6` |
| `EVID-04-AXIS04-R2R-SELF-HEALING` | Rejection-to-Rectification pre-merge loop; 7/7 PostgreSQL 17 RLS migrations; dossier states 0 unresolved regressions across 109 days. | `c1be65b92aeda5d54e51d9a2d812e4d989c8b93bb00529ff62c6ffbc7d592227` |
| `EVID-05-AXIS05-4MODEL-DRIFT-SENTINEL` | DeepSeek Pro (~2.5M-token assessment), four-model judge-the-judge calibration, 12/12 drift recall and 143/148 canonical denominator lock. | `3842ebb78e5f772050a3f5e1781b93376f331dfbeaaf1606991345bc5e6c1b80` |
| `EVID-06-SUBPROCESSORS-AND-PRIVACY` | Clean-room runtime isolation and minimal-data governance; dossier states 0 external LLM calls on the black-box failure path and describes fail-closed perimeter controls. | `7ddf5499e449ff1c2342a2cef0274b4a27d99bed1461440866ed3f5b61b478db` |
| `EVID-07-DS0188-AND-SETTLEMENT` | DS-0188 109-day / 155-section PostgreSQL 17 Evidence Spine corpus; up to $100,000 per dataset is described as an active US institutional valuation inquiry, not settled revenue. Public checkouts are explicitly `PENDING_VERIFICATION` until desk confirmation. | `c28cff951faf48acaeb6f43649bb58b9728d34353ca68d874f96d5ce9153f166` |

## Live CAS ledger head

- Epoch: `501`
- Total stale writes rejected: `561`
- Last commit SHA-256: `d3d2f3d66129cf796432d051fe560e6caf069752ac779808bbb42645b5219f54`

## Exact public references

- Live storefront: https://carbon.amillimatrix.com
- Machine-readable dossier: https://carbon.amillimatrix.com/api/carbon/evidence/dossier
- Public-safe GitHub evidence archive: https://github.com/BullRulez/BullRulez-carbon-public-evidence

## Separate JVR publication — do not conflate with EVID-01 or the 500-case benchmark

The public evidence repository contains a distinct JVR verification receipt published in commit `d5adaf0cbc28ff1b4caeded2886d5b509d5a3782` on 10 December 2026. That receipt describes five visible suites and ten isolated cases: five expected BASE assertion failures and five reference passes. It explicitly does not evaluate hidden GOLD/M1/M2/M3 candidates, does not prove a production repair or deployment, and does not establish an industry-wide success rate.

This small public verifier run is separate from the 880/880 D04 matrix and is **not** evidence for the separate 500-case / 1,000-evaluation result.

Receipt commit: https://github.com/BullRulez/BullRulez-carbon-public-evidence/commit/d5adaf0cbc28ff1b4caeded2886d5b509d5a3782

## Claim discipline

- `930` is the sum of the dossier's stated `880 + 50` evidence components; do not present it as 930 external benchmark tasks or third-party certifications.
- The D04 880/880 result is first-party and scoped to AMX's own multi-file stack.
- The $100,000 figure is an inquiry valuation ceiling, not revenue or settlement.
- The 500-case / 1,000-evaluation / 93.05% mutant-kill benchmark is not included in this public dossier payload or the separate 10-case public receipt above. Do not describe that benchmark as independently verified from these records unless its own matching run receipt is located.
- A digest records content identity; it does not alone establish execution provenance. Preserve source artifacts and execution receipts alongside these digests when available.

---

**Capture result:** The live endpoint returned successfully and exposed seven claim records, seven canonical SHA-256 digests, and CAS ledger head epoch 501 / 561 stale-write rejections. This record preserves those returned values and their stated scope boundaries.
