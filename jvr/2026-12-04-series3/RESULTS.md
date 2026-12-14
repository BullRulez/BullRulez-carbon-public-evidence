# CARBON° Series III (Hard Core) JVR Evidence — 4 December 2026

## Published Artifacts

- `s3_harness.mjs` — Self-contained zero-dependency Node.js 22 harness covering 3 stateful systems (`D1_ESCROW_SPLITTER_SETTLEMENT`, `D2_HASH_CHAIN_AUDIT_LOG`, `D3_HIERARCHICAL_QUOTA_BUCKET`) across **36 candidates** (`9` GOLD + `3` BASE + `24` real-world mutants), executing each worker in a fresh isolated Node subprocess.
- `S3_BENCHMARK_RECEIPT.json` — Sealed benchmark receipt (`schemaVersion: CARBON-S3-HARDCORE-36-V1`, `executedAtUtc: 2026-12-04T23:56:19.963Z`, internal `receiptSha256: b23cac642acb2537531546895c75a612618807aad0cac90ca4fe5dd07202c03e`).
- `workers/` — The 4 evaluated worker test suites (`s3_blind_minimalist.mjs`, `s3_blind_standard.mjs`, `demonstrator01_v2.mjs`, `candidate_2.mjs`), each matching its recorded `fileSha256` in `S3_BENCHMARK_RECEIPT.json`.
- `verify.mjs` — One-command verifier that re-checks every SHA-256 digest and re-executes `s3_harness.mjs` in isolated subprocesses against all 4 workers.
- `MANIFEST_SHA256.txt` — File-level SHA-256 checksums for this directory.

## One-Command Reproduction

Run from the repository root (Node.js 22+, zero npm dependencies):

```bash
node jvr/2026-12-04-series3/verify.mjs
```

## Recorded Results (Fail-Closed Gate: `0` GOLD Failures Required)

| Worker | Fail-Closed Pass | JVR Score | GOLD | BASE Caught | Mutants Killed |
|---|---|---|---|---|---|
| `s3_blind_minimalist` | **true** | `19/36` (`52.8%`) | `9/9` | `3/3` | `7/24` |
| `s3_blind_standard` | false | `33/36` (`91.7%`) | `6/9` | `3/3` | `24/24` |
| `demonstrator01_v2` | false | `31/36` (`86.1%`) | `6/9` | `3/3` | `22/24` |
| `candidate_2` | false | `30/36` (`83.3%`) | `3/9` | `3/3` | `24/24` |

**Why this matters:** Three aggressive suites killed `22–24/24` mutants yet **failed closed** because they over-constrained valid GOLD implementations (`6/9` or `3/9` GOLD). The harness enforces `0` false positives (`9/9` GOLD) before ranking a suite as `failClosedPass: true`.

## Locked Cryptographic Digests

- `S3_BENCHMARK_RECEIPT.json` internal `receiptSha256`: `b23cac642acb2537531546895c75a612618807aad0cac90ca4fe5dd07202c03e`
- `s3_harness.mjs` SHA-256: `2d38ddae4b3618c2a0e76dee7d0760eb6fc5a9615d91f3f14c1b41d2c0d1096b`
- `S3_BENCHMARK_RECEIPT.json` file SHA-256: `29aacc163031ffad0b57dfaa274ef40376ad49dc9b08c162d89359207e25be50`

## Scope & Limits

- This is a synthetic 36-candidate Node.js verification benchmark (`D1–D3`) authored to demonstrate fail-closed false-positive rejection and isolated subprocess reproducibility.
- It does **not** claim production certification, third-party audit accreditation, or evaluation of any external customer codebase.
- The separate `jvr/2026-11-25/` evidence record remains 100% untouched.
