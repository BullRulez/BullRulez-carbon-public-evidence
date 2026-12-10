# EVID-08 — Black-Box JVR Receipt Access Record

**Record date:** 2026-12-10  
**Evidence area:** CARBON° Evidence Showroom  
**Intended live source:** https://carbon.amillimatrix.com/api/carbon/evidence/dossier  
**Claim expected from source:** `EVID-08` in `CARBON-EVIDENCE-DOSSIER-V2.3`

## Why this record exists

This page is the discovery and retrieval index for the newly reported black-box JVR evidence. It tells reviewers where to find the claim, which receipt fields to capture, and how to distinguish a reported metric from a receipt that has actually been retrieved and checked.

It is not a substitute for the source JSON receipts. No internal worker codenames, orchestration details, escaped mutant identifiers, or mutant source are reproduced here.

## Reported EVID-08 results

The following values were supplied by the owner as the V2.3 EVID-08 publication summary. They are recorded here as **owner-reported; primary receipt capture pending**:

| Evaluation | GOLD result | Reported detection result |
|---|---:|---:|
| Black-box 2:1 | 25/25 | 442/475 — 93.05% |
| Black-box 3:1 | 25/25 | 457/475 — 96.21% |

The arithmetic is consistent:
- 442 ÷ 475 = 93.05% (rounded to two decimal places).
- 457 ÷ 475 = 96.21% (rounded to two decimal places).

The owner reports that V2.3 includes JSON receipts and both `corpusSha256` and `envelopeSha256` for the receipt evidence.

## Current capture status

At the time this record was prepared, a fresh fetch of the public endpoint returned:

- `registerVersion: CARBON-EVIDENCE-DOSSIER-V2.2`
- `totalClaims: 7`
- no `EVID-08` record

A second fetch using query-string cache-busting returned the same V2.2 response. A search of this public evidence repository for `EVID-08`, `corpusSha256`, `envelopeSha256`, and `457/475` found no matching receipt artifact.

Therefore:
- the reported V2.3 publication is recorded;
- the two reported results are not yet independently confirmed by the currently captured public payload;
- the raw EVID-08 receipt JSON and the actual SHA-256 values have not yet been mirrored into this archive;
- the absence of those artifacts here does not prove that the evaluation did not run or that a V2.3 origin deployment does not exist.

## How to retrieve the primary evidence

1. Open the [live machine-readable dossier](https://carbon.amillimatrix.com/api/carbon/evidence/dossier).
2. Confirm that the response reports `CARBON-EVIDENCE-DOSSIER-V2.3`, includes EVID-08, and exposes both black-box receipt records.
3. Capture each complete JSON receipt exactly as returned. Do not reconstruct, abbreviate, or manually retype the receipt payload.
4. Record the exact `corpusSha256` and `envelopeSha256` values associated with each receipt. Preserve the relationship between each digest and the exact artifact it identifies.
5. Follow the receipt's own documented verification procedure. Recompute SHA-256 over the exact specified bytes; do not assume a JSON canonicalization or serialization rule unless the receipt defines one.
6. Check that the receipt content supports the stated 2:1 and 3:1 denominators and outcomes, including GOLD 25/25 and the corresponding 475-case detection totals.
7. Only after capture, add the unmodified public-safe receipt JSON files under `showroom/benchmark-receipts/` and link them here. Keep any restricted implementation material outside this public repository.

## Expected archive layout after receipt capture

```text
showroom/
  README.md
  CARBON_PUBLIC_EVIDENCE_DOSSIER_2026-12-10.md
  EVID-08_BLACK_BOX_JVR_RECEIPT_ACCESS.md
  benchmark-receipts/
    EVID-08-black-box-2to1.json
    EVID-08-black-box-3to1.json
```

The two JSON filenames above are proposed archive names, not claims that those files currently exist.

## Evidence classification and publication rule

Until the raw receipt JSON and matching digest values are captured and checked, cite the two percentages as **owner-reported EVID-08 results**, not as independently verified public receipts.

When the live response and receipt artifacts are available, update this page with:
- the capture date and live register version;
- the complete receipt file links;
- the exact `corpusSha256` and `envelopeSha256` values for each receipt;
- the verification commands or documented method and their observed results.

A SHA-256 match establishes that the checked bytes match the referenced digest. It does not by itself establish independent third-party certification or prove claims outside the receipt's stated scope.
