# CARBON° Marketplace + Search — source and readiness reconciliation

**Reconciliation date:** 12 December 2026  
**Purpose:** Keep the original two-build benchmark intact while separating historical acceptance, later promotion, current branch state and remaining integration.  
**Evidence class:** First-party repository / CI / deployment record reconciliation.  
**Visibility:** Public-safe summary only. No private implementation, credentials, customer records, hidden test corpus or AMX worker instructions are mirrored here.

## Executive summary

The original bounded build evidence remains valid:

- **Intent-Weighted Marketplace:** 50/50 executable acceptance on its historical milestone commit.
- **CARBON° Search / INTELLAGENT:** 36/36 Search-specific tests and 81/81 full-repository CI on the original implementation cycle.

Those counts are not a claim that both current source branches are merged, current production revisions, buyer-accepted, or generating revenue. Their lifecycle states differ and must remain separate.

## 1. Marketplace — historical 50/50 milestone; current source remains an open branch

### Acceptance evidence

- Milestone commit: `1e10eb536d3f5807ebc4864c03eed77b93885780`
- GitHub Actions run: `37830429499` — completed / success
- Pytest result recorded: **50 passed**, 1 warning
- Smoke, provider-neutral container build/runtime, health/bootstrap and Marketplace surface checks were also recorded as successful.

This is the historical 50/50 executable-acceptance milestone. It is not the exact current branch head.

### Current source-state readback

- Source branch: `build/carbon-intent-marketplace-v1`
- Pull request: [CARBON° intent-weighted marketplace vertical slice — PR #14](https://github.com/amillimatrix-eng/CARBON-Creation-Hub/pull/14)
- Current PR head at this reconciliation: `4cb905c91fdb3172f3fe539c3564ee8598ea602d`
- PR state: **OPEN / DRAFT / UNMERGED**
- PR size at readback: 170 commits, 56 changed files, +5,542 / −3 lines
- The branch explicitly keeps its money adapter at `SANDBOX_NO_MONEY_MOVED`; production payment, escrow, custody, KYC/AML, legal and dispute obligations are not claimed complete.

An earlier exact-head CI/deployment reconciliation exists for commit `249ec519b25526ed4336f82ecea6f51580898995` (Actions run `38033106463`; Render deployment `dep-db4u77vlot8c73d1mnl0`). That earlier result must not be attributed to the later PR head `4cb905c...`. Current-head CI/deployment acceptance was **not established** by the 12 December source readback.

## 2. Search / INTELLAGENT — first-cycle acceptance and later promotion

### First implementation cycle

- Original implementation commit: `7ef32c8bf7eac7e3c6993fbfceac898eb326606f`
- GitHub Actions run: `37938409610` — completed / success
- Search-specific tests: **36/36**
- Full-repository CI: **81/81**
- Initial same-commit Render deployment: `dep-db4etmhsrm7s73at92gg`

### Later first-cycle promotion

- Promoted commit: `69834610dfb0945490b5d6f8047c8d99a0f83477`
- GitHub Actions run: `37939788569` — completed / success on that exact commit
- Render deployment: `dep-db4f2tjtqb8s73f2eu00` — recorded live on that exact commit
- Search first-cycle issue #16: closed / completed.

The later promotion receipt is the strongest historical promotion pointer; it does not certify the present-day health of the endpoint or a later source revision.

### Source distribution

The Search-specific `backend/search_app.py` is present on `build/carbon-search-intention-v1`. A direct read of the AMX repository's current `main` returned no `backend/search_app.py` at this reconciliation. Therefore the original Search build is evidenced on its dedicated source branch and deployed revision; it should not be described as fully consolidated into the current main branch without a new source-level merge/readback.

## 3. Convergence remains a separate acceptance item

[Issue #18 — Search → Marketplace → Media actions → Matrix continuity](https://github.com/amillimatrix-eng/CARBON-Creation-Hub/issues/18) remains **OPEN / EXECUTION**.

Its accepted target includes Search invoking Marketplace without a fork, end-to-end media actions, provenance/rights preservation, explicit storage mode, hosted object storage, public/private ACL behaviour, a Matrix adapter and a buyer-viewable demo. The 50/50 and 36/36 test counts do not prove that this convergence has since passed.

## 4. Buyer-facing positioning

### Intent-Weighted Marketplace

A marketplace workflow designed around expressed intent, bounded commitment, time windows and evidenced behaviour—not a richest-first auction. The recorded implementation demonstrates a meaningful sandbox product slice; it does not move or settle real money.

### CARBON° Search / INTELLAGENT

An intent-resolution capability that distinguishes explicit signals from hypotheses, normalises evidence, preserves contradictions and uncertainty, and routes to an action or a truthful hold. The first-cycle tests and deployment are historical, source-bound build evidence—not a third-party certification.

### Safe demonstration offer

A qualified buyer preview can use one business, one workflow, one environment and one short run: either a non-invasive review of a public surface or up to five synthetic scenarios in a buyer-authorised sandbox. Deliver a reproducible result and one safe correction pattern. Further implementation, integrations and retests require a separately agreed paid scope. No private AMX algorithms, prompts, worker topology, hidden corpus, customer data, credentials or production systems are exposed or changed.

## 5. Claim ceiling

Supported: the historical 50/50 Marketplace milestone, Search 36/36 product-specific tests, Search 81/81 repository CI, their recorded source identities, and the deployment records specified above.

Not supported by these records alone: current production health, third-party certification, a full JVR-500 rerun, buyer acceptance, conversion uplift, live Marketplace settlement, or verified revenue.

**Operating rule:** preserve the original evidence, promote only from exact-head source/CI/runtime readback, and keep TESTED ≠ DEPLOYED ≠ ACCEPTED ≠ PAID.
