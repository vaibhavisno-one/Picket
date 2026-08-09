# Picket — Implementation Plan

**Status:** Planning phase (not yet implemented)  
**Target:** Private beta (notify-only, 3 vendors) in 6–8 weeks solo  
**Stack:** TypeScript, Probot (GitHub App), Postgres, LLM agents

---

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        Picket GitHub App                        │
├─────────────────────────────────────────────────────────────────┤
│  Webhook Handler (Probot)                                       │
│  ├── Installation / Repository events                           │
│  ├── Scheduled cron (vendor release polling)                   │
│  └── Manual trigger endpoints                                   │
├─────────────────────────────────────────────────────────────────┤
│  Core Services                                                  │
│  ├── DependencyDetector      — reads manifests + scans imports  │
│  ├── VendorRegistry          — SDK metadata, API surface cache │
│  ├── CodeLocationTracker     — self-analyzing mode (NEW)       │
│  ├── ManualScanner           — manual mode (NEW)               │
│  ├── ReleaseWatcher          — polls GitHub/npm/PyPI releases  │
│  ├── APIDiffer               — ground-truth signature diffing  │
│  ├── BreakingChangeClassifier — LLM + diff evidence            │
│  ├── FixGenerator            — context-aware patch generation  │
│  ├── PatchValidator          — independent second review       │
│  └── DeliveryEngine          — Issue vs PR, mode routing       │
├─────────────────────────────────────────────────────────────────┤
│  Data Layer (Postgres)                                          │
│  ├── installations, repositories, vendors                      │
│  ├── code_locations (self-analyzing mode)                      │
│  ├── vendor_releases, api_surfaces, breaking_changes           │
│  ├── proposed_fixes, validations, deliveries                   │
│  └── audit_log                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Four LLM Agents** (model tier matched to stakes):
| Agent | Task | Model Tier |
|-------|------|------------|
| ChangelogExtractor | Parse vendor release notes | Cheap (e.g., GPT-4o-mini) |
| BreakingChangeClassifier | Classify: breaking / not / unsure | Mid (e.g., GPT-4o) |
| FixGenerator | Write patch with full file context | Strongest (e.g., o1 / Claude Opus) |
| PatchValidator | Independent review: correct? safe? | Strongest |

---

## 2. Phased Build Plan

### Phase 1: Foundation & GitHub App Setup (Week 1)
- [ ] Probot app scaffold with TypeScript
- [ ] GitHub App manifest + registration flow
- [ ] Postgres schema (core tables)
- [ ] Installation / repo webhook handlers
- [ ] Basic health checks & logging
- [ ] CI/CD pipeline (GitHub Actions)
- [ ] Local dev with ngrok / smee.io

**Deliverable:** Installable GitHub App that records installations.

---

### Phase 2: Dependency Detection & Vendor Recognition (Week 1–2)
- [ ] Parse `package.json` / `pnpm-lock.yaml` / `yarn.lock` / `requirements.txt` / `pyproject.toml` / `poetry.lock`
- [ ] Fallback: AST-based import scanning (TS/JS via `ts-morph`, Python via `ast`)
- [ ] Vendor registry: OpenAI, Anthropic, Google Gemini (SDK package names, repo URLs, release sources)
- [ ] Map detected deps → vendor + version
- [ ] Store in `repository_vendors` table

**Deliverable:** Auto-detects which of the 3 vendors a repo uses.

---

### Phase 3: Self-Analyzing Mode — Code Location Tracking (Week 2) ⭐ NEW
> **Goal:** AI recognizes vendors and saves code locations where they're used, to pinpoint bug area when fixing.

- [ ] **Language-aware AST traversal**
  - TypeScript/JavaScript: `ts-morph` to find all call sites of vendor SDK imports
  - Python: `ast` / `libcst` to find all call sites
- [ ] **Symbol resolution** — trace `import { OpenAI } from 'openai'` → `new OpenAI()` → `.chat.completions.create(...)`
- [ ] **Location recording** — store per repository:
  ```sql
  code_locations (
    id, repository_id, vendor, sdk_version,
    file_path, start_line, end_line,
    symbol_path,          -- e.g., "OpenAI.chat.completions.create"
    call_signature,       -- inferred args at this call site
    surrounding_context   -- ±50 lines for fix generation
  )
  ```
- [ ] **Incremental updates** — re-scan on push to default branch; diff against stored locations
- [ ] **Query API** — "given vendor + method `chat.completions.create`, show all call sites in this repo"

**Deliverable:** For any vendor method, Picket knows every place in the repo that calls it.

---

### Phase 4: Manual Mode — Vendor-Specified Scanning (Week 2–3) ⭐ NEW
> **Goal:** Vendor tells the vendor; tool scans projects to fix when needed.

- [ ] **Vendor webhook endpoint** — `POST /vendor/webhook` (authenticated via shared secret)
  - Payload: `{ vendor, version, breaking_changes: [{ symbol, old_signature, new_signature, description }] }`
- [ ] **Manual trigger UI** (minimal) — admin page to paste vendor notification
- [ ] **Project scanner** — given vendor + breaking change list, scan ALL installed repos for that vendor
  - Uses `code_locations` from Phase 3 (fast path)
  - Falls back to full AST scan if locations stale/missing
- [ ] **Batch fix queue** — group affected repos, generate fixes in parallel
- [ ] **Vendor dashboard** — vendor sees which repos affected, fix status

**Deliverable:** Vendors (or maintainers) can push breaking-change notices; Picket fans out to all affected repos.

---

### Phase 5: Changelog Watching & API Surface Diffing (Week 3–4)
- [ ] **Release poller** (cron, every 6h)
  - GitHub Releases API for each vendor repo
  - npm registry `view` for version metadata
  - PyPI JSON API
- [ ] **Changelog extraction** — fetch release body, parse sections
- [ ] **API surface snapshotting**
  - Download SDK tarball for new version
  - Extract public API: TypeScript `.d.ts` via `ts-morph` / Python stubs via `pyright` / `mypy`
  - Store normalized surface: `{ version, symbols: [{ name, kind, signature, deprecated }] }`
- [ ] **Ground-truth diff** — compare new version surface vs previous
  - Signature changes (added/removed params, type changes, renames)
  - Removed symbols
  - Deprecation flags
- [ ] **Evidence bundle** — for each candidate breaking change: diff + changelog excerpt

**Deliverable:** Objective, signature-level diff for every SDK release — not LLM guesswork.

---

### Phase 6: Breaking Change Classification (Week 4)
- [ ] **Classifier agent** — input: evidence bundle (diff + changelog)
  - Output: `{ breaking: true/false/unsure, confidence, reason, affected_symbols }`
  - Rules: signature change = breaking (high confidence); behavior-only = low confidence → flag for human
- [ ] **Human-in-the-loop queue** — unsure cases → GitHub Issue for maintainer triage
- [ ] **False-positive tracking** — record outcomes to tune classifier

**Deliverable:** High-precision breaking-change detection with audit trail.

---

### Phase 7: Context-Aware Fix Generation (Week 5)
- [ ] **FixGenerator agent** — input:
  - Breaking change detail (old → new signature)
  - All `code_locations` for affected symbol in this repo
  - Full file content for each location
- [ ] **Prompt strategy** — few-shot with vendor-specific patterns (e.g., OpenAI `model` param rename)
- [ ] **Output** — unified diff patch per file, with explanation
- [ ] **Multi-file changes** — handle cascading updates (e.g., type changes propagating)

**Deliverable:** Correct, contextual patches — not line-only edits.

---

### Phase 8: Two-Stage Validation & Safety (Week 5–6)
- [ ] **PatchValidator agent** — independent review:
  - Does patch apply cleanly?
  - Does it actually address the breaking change?
  - Any syntax errors / type errors (run `tsc --noEmit` / `pyright`)?
  - Any suspicious patterns (deleted tests, broad catches)?
- [ ] **Validation result** — `{ passed: boolean, issues: string[] }`
- [ ] **Auto-downgrade** — if validation fails → delivery mode becomes notify-only regardless of repo setting
- [ ] **Sandbox test** (stretch) — spin up temp repo, apply patch, run repo's test suite

**Deliverable:** Every fix independently verified before human sees it.

---

### Phase 9: Delivery Modes — Notify-Only & Auto-PR (Week 6)
- [ ] **Notify-only** (default for new installs):
  - Create GitHub Issue with:
    - Breaking change summary
    - Affected files + locations
    - Proposed patch (collapsed)
    - "Upgrade to auto-PR" button
- [ ] **Auto-PR** (opt-in per repo):
  - Create branch `picket/fix-<vendor>-<version>-<sha>`
  - Commit patches
  - Open PR with description, test plan, validation report
  - Label: `picket:auto-fix`
- [ ] **Mode switching** — repo settings page (GitHub App installation settings)
- [ ] **Idempotency** — dedupe if same breaking change detected twice

**Deliverable:** Two delivery paths, safe defaults, easy upgrade.

---

### Phase 10: Multi-Language Support — Python + TypeScript/JavaScript (Week 6–7)
- [ ] **Shared interfaces** — `CodeLocation`, `CallSignature`, `Patch` are language-agnostic
- [ ] **TS/JS adapter** — `ts-morph` for parsing, type extraction, patch application
- [ ] **Python adapter** — `libcst` for parsing (preserves formatting), `pyright` for types
- [ ] **Vendor SDK coverage matrix** — track which SDK methods each adapter handles
- [ ] **Test fixtures** — sample repos in both languages with real SDK usage

**Deliverable:** Both language ecosystems fully supported.

---

### Phase 11: Database Schema & State Management (ongoing, finalize Week 7)
```sql
-- Core
installations (id, github_installation_id, settings_json)
repositories (id, installation_id, github_repo_id, name, default_branch, mode, language)
vendors (id, name, package_names_json, repo_url, release_sources_json)

-- Self-analyzing mode
code_locations (id, repository_id, vendor, sdk_version, file_path, start_line, end_line,
                symbol_path, call_signature, surrounding_context, updated_at)

-- Manual mode
vendor_notifications (id, vendor, version, payload_json, received_at, processed_at)
notification_impacts (id, notification_id, repository_id, status)

-- Watching
vendor_releases (id, vendor, version, released_at, changelog_text, api_surface_json)
api_surfaces (id, vendor, version, symbols_json)
breaking_changes (id, release_id, symbol, classification, confidence, evidence_json)

-- Fix pipeline
proposed_fixes (id, breaking_change_id, repository_id, patch_json, validator_result_json, status)
deliveries (id, fix_id, mode, github_issue_number, github_pr_number, created_at)
```

---

### Phase 12: Testing, Monitoring & Observability (Week 7–8)
- [ ] **Unit tests** — each service, adapter, agent prompt
- [ ] **Integration tests** — end-to-end: install → detect → watch → classify → fix → deliver
- [ ] **Fixtures** — real vendor SDK versions with known breaking changes
- [ ] **Metrics** — Prometheus / OpenTelemetry:
  - Detection latency, classification accuracy, fix success rate, delivery mode distribution
- [ ] **Alerting** — classification unsure rate > threshold, validator failure rate, webhook errors
- [ ] **Audit log** — every decision with evidence for post-hoc analysis

---

### Phase 13: Private Beta Launch Prep (Week 8)
- [ ] **Documentation** — README, architecture doc, ops runbook
- [ ] **Onboarding flow** — install → first scan → first notification
- [ ] **Feedback loop** — in-app "this was wrong" / "this was right" buttons
- [ ] **Invite 10–20 repos** — target: solo devs + small teams using OpenAI/Anthropic/Gemini
- [ ] **Precision tracking** — measure false positive / false negative rates in production
- [ ] **Auto-PR graduation criteria** — e.g., <5% false positive over 50 fixes → allow auto-PR opt-in

---

## 3. Mode Matrix (Updated)

| Mode | Trigger | Scan Scope | Delivery |
|------|---------|------------|----------|
| **Notify-only (default)** | Scheduled poll / webhook | Single repo (installed) | GitHub Issue with patch |
| **Auto-PR (opt-in)** | Scheduled poll / webhook | Single repo (installed) | GitHub PR on new branch |
| **Self-analyzing** | Push to default branch | Single repo (continuous) | Updates `code_locations` for fast future fixes |
| **Manual (vendor push)** | Vendor webhook / admin UI | **All repos using vendor** | Batch: Issue or PR per repo per mode |

---

## 4. What Picket Deliberately Doesn't Do (Scope Guardrails)

- ❌ General code review / commentary (not CodeRabbit)
- ❌ Vulnerability / security scanning
- ❌ Auto-merge — human reviews every change
- ❌ Non-SDK dependencies (frameworks, databases, etc.) — at launch
- ❌ Languages beyond Python + TS/JS — at launch

**Future modules (separate, reusing installed base):**
- LangChain / vector DB watchers
- Security advisory watcher
- General code quality agent

---

## 5. Key Technical Decisions

| Decision | Rationale |
|----------|-----------|
| Probot + TypeScript | Battle-tested GitHub App framework, type-safe |
| Postgres (not SQLite) | Concurrent webhook handling, JSONB for flexible payloads |
| `ts-morph` / `libcst` | Preserve formatting on edits; robust AST |
| API surface diff > changelog parsing | Ground truth; vendors lie/omit in changelogs |
| Two LLM passes (gen + validate) | Catches hallucinations; different model tiers for cost/quality |
| Notify-only default | Trust earned, not assumed |
| Vendor webhook for manual mode | Vendors know their breaking changes best; pushes to all users instantly |

---

## 6. Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| False positives (noise) | Signature-diff ground truth; validator agent; notify-only default |
| Wrong fixes (damage) | Full-file context; validator agent; sandbox test (stretch); human review always |
| Vendor SDK too complex (e.g., LangChain) | Start with 3 clean SDKs; build adapter pattern for complexity |
| GitHub API rate limits | Exponential backoff; conditional requests (ETag); cache aggressively |
| Classifier drift | Track outcomes; retrain/few-shot tune monthly |
| Multi-repo manual mode scale | Async queue (BullMQ/pg-boss); parallel fix generation; progress tracking |

---

## 7. Success Metrics (Private Beta)

- **Detection recall** — % of actual breaking changes caught (target >95%)
- **Classification precision** — % of flagged changes that are truly breaking (target >90%)
- **Fix correctness** — % of generated patches that apply and solve the issue (target >85%)
- **Time-to-fix** — median hours from vendor release to PR/issue (target <6h)
- **User trust** — % of notify-only repos that upgrade to auto-PR (target >50% in 30 days)

---

## 8. Next Steps

1. **Confirm plan** — review with stakeholders
2. **Set up repo** — initialize monorepo structure (apps/app, packages/*)
3. **Phase 1 kickoff** — Probot scaffold, GitHub App registration, Postgres
4. **Weekly checkpoints** — adjust scope based on velocity

---

*Plan version: 1.0 | Author: Vaibhav | Date: 2026-08-09*