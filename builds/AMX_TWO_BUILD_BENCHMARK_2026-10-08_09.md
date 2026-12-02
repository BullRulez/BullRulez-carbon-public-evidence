# AMX two-build delivery benchmark — 8–9 October 2026

**Evidence class:** Historical product-build / CI / deployment evidence  
**Publication date:** 2 December 2026  
**Scope:** CARBON° Intent-Weighted Marketplace and CARBON° Search  
**Claim ceiling:** Two separately executed builds across consecutive days. This is not a world-record, market-ranking, customer-conversion, revenue, or production-scale reliability claim.

## Executive result

Two substantial CARBON° product builds reached their recorded acceptance milestones on consecutive days:

| Build | Date | Recorded build window | Acceptance / CI |
|---|---|---:|---:|
| Intent-Weighted Marketplace | 8 Oct 2026 | 1h 28m 19s repository-bounded interval | 50/50 executable tests |
| CARBON° Search | 9 Oct 2026 | 4h 28m 17s commissioning-to-deployed-promotion interval | 36/36 Search-specific tests; 81/81 full-repository CI |
| **Combined** | **Two consecutive days** | **5h 56m 36s summed across the two separate windows** | Both recorded CI runs succeeded |

The project owner describes the Marketplace work as one prompt and a continuous AI runtime of approximately 1 hour 29 minutes, and the Search work as a continuous AI runtime of approximately 4.5 hours. The source records independently preserve repository commit timestamps, CI logs, test counts, build/container checks and deployment identifiers. The exact continuous model-session trace and prompt transcript are not included in this public evidence record; session continuity and single-prompt attribution are therefore identified as **Owner-attested**, while the repository/CI results below are source-recorded.

## 1. CARBON° Intent-Weighted Marketplace — 8 October 2026

### Recorded implementation window

The forensic source records:

- Observed merge-base: `0e837bb4ad624fe5c5a0421ddab78ea92a35a094`
- Base timestamp: `2026-10-08T18:02:13Z` / 20:02:13 SAST
- Verified evidence head: `fd14ec8733ae1c3652c8cc5ad8424a0fd6caaffc`
- Head timestamp: `2026-10-08T19:30:32Z` / 21:30:32 SAST
- Repository-bounded interval: **1h 28m 19s**
- Branch delta at that evidence head: **24 files, +2,455 additions, −2 deletions**

This is a measured repository window between the observed base and verified branch head. The project owner separately attests that the build was completed in one continuous AI session from a single prompt. The repository interval is not represented as an independent machine-generated session timer.

### Executable acceptance and CI

The historical 50/50 milestone is a distinct, earlier commit in the same product build chain:

- Milestone commit: `1e10eb536d3f5807ebc4864c03eed77b93885780`
- GitHub Actions run: `37830429499`
- Job: `113494041151`
- Pytest log: **50 passed, 1 warning, in 1.47s**
- CI job conclusion: **SUCCESS**
- Additional successful steps: repository smoke test, provider-neutral container build, container runtime exercise, health/bootstrap and Marketplace surface checks

The forensic branch head and the 50/50 milestone are deliberately listed separately; the 24-file branch comparison must not be misrepresented as the exact diff of the earlier milestone commit.

The evidence package also records a dedicated Render preview. Its money adapter was sandboxed: `money_moved=false`, with no live production payment provider connected. The result demonstrates an implemented and tested product slice, not real-money settlement or a completed commercial transaction.

## 2. CARBON° Search — 9 October 2026

### Implementation and scope

- Commissioned acceptance baseline commit: `519b643b2f49e0b563f8b34f954230834495a3bc`
- Original implementation commit: `7ef32c8bf7eac7e3c6993fbfceac898eb326606f`
- Implementation commit message: `CARBON Search: implement INTENTION V1 core and premium WebGL surface`
- Implementation delta: **19 files, +2,203 additions, −2 deletions**
- Search-specific suite: **36 test functions**

The Search suite covers the frozen commissioning gates plus API/surface integration checks. Development history is preserved: the first local behavioral pass exposed three defects; those defects were corrected before the implementation commit was published. This is not a “no defect was ever found” claim.

### First committed CI and deployment

- GitHub Actions run: `37938409610`
- Job: `113846242264`
- Exact tested commit: `7ef32c8bf7eac7e3c6993fbfceac898eb326606f`
- Pytest log: **81 passed, 0 failed, 1 warning, in 1.24s**
- CI job conclusion: **SUCCESS**
- Search-specific tests within the repository suite: **36/36**
- Additional successful steps: repository smoke test, provider-neutral container build, container runtime exercise, Search health, Search surface and WebGL2 presence checks
- Runtime receipt: container health, container bootstrap, Search health and Search surface all recorded PASS
- Render deployment: `dep-db4etmhsrm7s73at92gg`
- Exact deployed source commit: `7ef32c8bf7eac7e3c6993fbfceac898eb326606f`
- Deployment created: `2026-10-09T13:40:42.820533Z`
- Deployment finished: `2026-10-09T13:41:33.634031Z`

The commissioning-to-deployed-promotion window recorded in the evidence index is **4h 28m 17s**. The initial implementation was deployed from the same commit that passed the first committed CI. Later UI refinements were retained as later commits and do not rewrite this original build record.

## 3. Combined two-day benchmark

The two recorded windows add to:

`01:28:19 + 04:28:17 = 05:56:36`

This is the sum of two separate product-build windows on 8 and 9 October 2026, not one uninterrupted six-hour session spanning both dates. The owner's description of continuous AI runtime is retained as attribution; the independently inspectable records are the commit-window, exact-head CI, test-log, container and deployment evidence above.

## 4. Independent inspection anchors

The original implementation source repository is access-controlled. This public summary does not mirror proprietary product source or private prompt material. Exact identifiers are retained for source-side verification by an authorized reviewer.

| Evidence | Immutable identifier |
|---|---|
| Marketplace milestone commit | `1e10eb536d3f5807ebc4864c03eed77b93885780` |
| Marketplace CI run / job | `37830429499` / `113494041151` |
| Marketplace verified branch head | `fd14ec8733ae1c3652c8cc5ad8424a0fd6caaffc` |
| Marketplace forensic supplement blob | `4deeeb2679401ae1684292a33e61d64fb422e766` |
| Search implementation commit | `7ef32c8bf7eac7e3c6993fbfceac898eb326606f` |
| Search CI run / job | `37938409610` / `113846242264` |
| Search clean-build receipt blob | `268f28196f08d732beb529686225b1bca634ffe3` |
| Search promotion commit | `69834610dfb0945490b5d6f8047c8d99a0f83477` |
| Search deployment | `dep-db4etmhsrm7s73at92gg` |

## 5. What this evidence does and does not establish

**Established by the retained source/CI records:** the two product-build milestones, exact commit identities, CI success, 50 and 81 passing repository test counts, Search's 36 Search-specific tests, successful smoke/container/runtime steps, and the historical Search deployment from the original implementation commit.

**Owner-attested:** one-prompt/continuous-AI-session characterization for Marketplace and continuous AI runtime for Search.

**Not established:** world-first or world-fastest status, universal development productivity, competitor superiority, a buyer contract, customer acceptance, live Marketplace settlement, verified revenue, or current production health of every later product revision.

The records are intentionally separated by product, commit, test suite and deployment. No later result is substituted for the original evidence.
