# EVID-08 — Black-Box JVR Receipt Access Record

**Record date:** 2026-12-10  
**Evidence area:** CARBON° Evidence Showroom  
**Intended live source:** https://carbon.amillimatrix.com/api/carbon/evidence/dossier  
**Claim expected from source:** `EVID-08` in `CARBON-EVIDENCE-DOSSIER-V2.3`

## Why this record exists

This page is the discovery and retrieval index for the black-box JVR evidence. It identifies where the claim should appear, which receipt fields matter, and the difference between supplied benchmark data and receipt data that has been retrieved and checked.

The public derivatives intentionally exclude internal evaluator codenames, orchestration details, escaped mutant identifiers, and mutant source.

## Reported EVID-08 results

The owner-supplied test-and-receipt document reports:

| Evaluation | GOLD result | Detection result |
|---|---:|---:|
| Black-box 2:1 | 25/25 | 442/475 — 93.05% |
| Black-box 3:1 | 25/25 | 457/475 — 96.21% |

The arithmetic has been checked:
- 442 ÷ 475 = 93.05% rounded to two decimal places.
- 457 ÷ 475 = 96.21% rounded to two decimal places.
- 442 + 15 additional reported catches = 457.

The 2:1 receipt JSON is present in the supplied attachment and has been captured as a public-safe aggregate summary. The attachment includes the 3:1 envelope digest and headline results, but not the complete 3:1 receipt JSON.

## Validation already performed

See [EVID-08 Test and Receipt Validation Record](EVID-08_VALIDATION_2026-12-10.md).

- All three supplied test-suite variants passed against a separately written set of five spec-conforming reference implementations: 15/15 suite/module checks passed.
- The 2:1 JSON receipt parsed and passed structural and arithmetic checks, including 1,000/1,000 executions, 25/25 GOLD, 442/475 catches, and the five-row benchmark reconciliation.
- The 3:1 reported percentage and increment arithmetic recalculate correctly.
- The original 500-case benchmark has **not** been reproduced. The full corpus and all target implementations are not present in the attachment.
- The corpus digest and envelope digests are recorded, but their hashes have not been independently recomputed from the original binary/source artifacts and a specified serialization procedure.

## Current live endpoint status

A fresh fetch of the public dossier endpoint, followed by a cache-busted fetch, returned:

- `registerVersion: CARBON-EVIDENCE-DOSSIER-V2.2`
- `totalClaims: 7`
- no `EVID-08` record

This is the response observed during the check. It does not establish whether an updated origin is deployed behind a separate route or awaiting propagation.

## Public-safe archive files

- [2:1 aggregate receipt summary](benchmark-receipts/EVID-08-JVR500-2to1-public-summary.json)
- [3:1 receipt index and supplied hash](benchmark-receipts/EVID-08-JVR500-3to1-receipt-index.json)
- [Validation record](EVID-08_VALIDATION_2026-12-10.md)

These are redacted derivatives, not byte-for-byte copies of the source receipt files. The original 2:1 JSON is in the supplied document; the complete 3:1 JSON was not included.

## How to retrieve and complete the primary evidence

1. Open the [live machine-readable dossier](https://carbon.amillimatrix.com/api/carbon/evidence/dossier).
2. Confirm whether it reports `CARBON-EVIDENCE-DOSSIER-V2.3`, includes EVID-08, and exposes both black-box receipts.
3. Capture each complete JSON receipt exactly as returned. Do not reconstruct or manually retype the receipt payload.
4. Preserve the exact `corpusSha256` and `envelopeSha256` values and the receipt bytes they identify.
5. Follow the receipt's documented serialization/hash procedure and recompute SHA-256 over the exact specified bytes.
6. Add the unmodified public-safe receipt JSON to `showroom/benchmark-receipts/` only after checking that it contains no restricted internals. If redaction is necessary, preserve the original in its authorized private evidence location and publish a labelled derivative instead.
7. Add the complete 3:1 receipt when it is available.

Until the original artifacts and their digest procedures are checked, describe the percentages as **results reported in the supplied JVR-500 evidence document**, not as independently certified results. A matching SHA-256 establishes byte identity against a digest; it does not alone establish third-party certification or claims beyond the artifact's scope.
