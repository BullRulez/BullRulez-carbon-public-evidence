# JVR Public Evidence Room

This directory is the canonical public destination for independently verifiable JVR run evidence.

It is intentionally separate from the JVR application repository. The application may generate evidence packages, but it must not write arbitrary files into this directory or publish unverified participant material.

## Layout

```text
public/jvr/
├── README.md
├── INDEX.json
├── schemas/
│   └── receipt.schema.json
└── runs/
    └── YYYY/MM/<RUN-ID>/
        ├── receipt.json
        ├── manifest.json
        ├── suite-results.json
        ├── verification.json
        └── SHA256SUMS
```

## Publication gate

A run is eligible for publication only after:

1. The run has a stable, unique run ID.
2. The test execution has completed; interrupted and incomplete runs are not represented as completed evidence.
3. The result package passes schema validation.
4. Every published artifact is hashed with SHA-256 and listed in the manifest/checksum file.
5. The receipt binds the run ID, tool version, suite version, source revision, runtime, result classification, and artifact hashes.
6. The package passes an independent integrity check before it is committed.
7. The package contains no credentials, secrets, private test inputs, personal information, or confidential participant material.

## Immutability

- A published run ID is write-once. A publisher must refuse to replace an existing run directory.
- Corrections require a new run ID and an explicit supersedes reference; they must not rewrite the original receipt.
- The index is an append-only catalogue of run references. Updates may add entries but must not silently remove or rewrite prior entries.
- Git commit history and GitHub artifact attestations provide provenance. SHA-256 manifests provide content-integrity checks. Neither alone proves that a tested implementation is secure or correct.
- The mutable convenience pointer `latest` must never be treated as the canonical proof identity.

## Result classifications

Keep these states distinct: `PASS`, `FAIL`, `INVALID_SUBMISSION`, `INTERRUPTED`, and `UNVERIFIED`. A failed or invalid run may be publishable as a transparently labelled result when privacy and integrity checks pass; it must never be presented as a passing result.

## Existing archive compatibility

The existing top-level `public/receipts/` and `public/leaderboard/` outputs are preserved. This JVR evidence-room namespace is additive. Existing CARBON evidence, historical receipts, and their workflow are not moved or rewritten.
