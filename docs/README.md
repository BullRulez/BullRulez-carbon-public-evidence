# CARBON° EXHIBITION — Public Evidence Library (`carbon-evidence-pages`)

Standalone zero-dependency static HTML exhibition sitting outside `amillimatrix.com` and `carbon-gravity`. Designed as **the tasteful other side** of a single-hash verification link: reviewers land directly on the **Hash Output Inspector** with the formatted claim, exact SHA-256 digests, honest scope boundaries, and direct GitHub raw links side by side — followed by the complete **Wall of IP** below.

---

## Single-Hash Deep-Link Contract

Any inbound link can open directly onto its exact record without hitting an email wall:

- `?hash=<64hex>` or `?hash=<prefix>` — resolves any recorded Dossier SHA-256 (`EVID-01`..`EVID-07`, `liveCasHeadEpoch501`), GitHub file SHA-256, `RUNTIME_TEST_SUITES` digest (`59430529...`), or Series III receipt hash (`b23cac64...`).
- `?claim=<id>` — resolves directly by record ID (`JVR-01`, `CI-01`, `CI-02`, `D04-01`, `JVR-02`, `WIRE-01`, `RAIL-01`, `DS0188-01`) or Dossier ID (`EVID-01`..`EVID-07`).

---

## Separation From Public GitHub Repository

- **`BullRulez/BullRulez-carbon-public-evidence`** remains clean, raw-markdown + runnable verification code (`node jvr/2026-11-25/verify.mjs`), with all locked evidence SHA-256 digests intact.
- **`carbon-evidence-pages`** provides the visual exhibition layer pointing directly to those immutable raw files and live production endpoints (`https://amillimatrix.com/api/carbon/evidence/dossier`), while keeping `receipts/S3_BENCHMARK_RECEIPT.json` (`b23cac64...`) honestly labeled as locally sealed and staged until pushed to GitHub.

---

## Static Hosting Options

Deploy `index.html` and `receipts/` directly on any static edge (Cloudflare Pages, GitHub Pages, Vercel Static, or Nginx/Cloud Run):

```bash
# Preview locally with any zero-config static HTTP server
python3 -m http.server 8090
# Then open:
# http://localhost:8090/?hash=5943052940a1f57ea85d39dd1b7a46fa8c987e7b35f92e5eca4705fa2a19214b
```
