# CARBON° Public Verification Outputs

This directory contains machine-readable public outputs generated from the repository's published JVR verifier.

## Current endpoints

- Latest receipt: `https://raw.githubusercontent.com/BullRulez/BullRulez-carbon-public-evidence/main/public/receipts/latest.json`
- Commit-addressed receipts: `https://raw.githubusercontent.com/BullRulez/BullRulez-carbon-public-evidence/main/public/receipts/<commit-sha>.json`
- User-workers-only alias board: `https://raw.githubusercontent.com/BullRulez/BullRulez-carbon-public-evidence/main/public/leaderboard/user-workers-only.json`

## Integrity and provenance

Each receipt includes `receiptSha256`, calculated over its canonical JSON payload (excluding the digest field itself). The workflow separately generates a GitHub artifact attestation for `latest.json` using the Actions OIDC identity and Sigstore-backed signing.

Verify the provenance attestation with GitHub CLI:

```sh
gh attestation verify public/receipts/latest.json --repo BullRulez/BullRulez-carbon-public-evidence
```

The JSON digest is an integrity check; the GitHub artifact attestation is the signed provenance statement. Neither proves that an application under test is secure.

## Scope

The published run checks the five included BASE fixtures and the five visible-specification reference implementations in isolated Node.js subprocesses. It does not test hidden GOLD/M1/M2/M3 candidates, production systems, customer outcomes, or industry-wide success rates.

The alias board is deliberately unranked until an alias has explicitly opted in and has a separately verifiable run receipt. Internal controls, private mutants, and hidden implementations are excluded.
