# Picket

A GitHub App that automatically detects when LLM provider SDKs break your code — and helps you fix it.

## The Problem

You're using OpenAI, Anthropic, or Google Gemini in production. They release a new SDK version. Your build breaks, your tests fail, and you're scrambling to figure out what changed.

Picket watches for this. When a vendor releases a breaking change, Picket already knows every place in your codebase that calls their SDK. It can tell you exactly which files need attention — and eventually, it'll write the fix for you.

## How It Works

**1. Install the GitHub App**
Point it at your repos. Picket reads your `package.json`, `requirements.txt`, `pyproject.toml` — whatever you use — and detects which LLM SDKs you depend on.

**2. Picket maps your code**
It scans your source files (TypeScript, JavaScript, Python) and builds a precise index of every SDK call site:
- `client.chat.completions.create(...)` in `src/ai/chat.ts:42`
- `model.generate_content(...)` in `services/gemini.py:17`

This happens on install, on push to your default branch, and whenever your dependency files change.

**3. Vendors notify Picket (or you do it manually)**
When OpenAI/Anthropic/Google ship a breaking change, they (or you) send a webhook:
```json
{
  "vendor": "openai",
  "version": "6.29.0",
  "breakingChanges": [
    {
      "symbol": "OpenAI.chat.completions.create",
      "oldSignature": { "model": "string", "messages": "Message[]" },
      "newSignature": { "model": "string", "messages": "Message[]", "tools?: Tool[]" },
      "description": "Added optional 'tools' parameter"
    }
  ]
}
```

**4. Picket fans out to every affected repo**
It cross-references the breaking change against its code location index. Only repos actually calling that symbol get notified. No noise.

**5. You get a GitHub Issue (or PR, if you opt in)**
Each issue shows:
- What broke and why
- Every file in your repo that calls the affected method
- The exact lines that need changing
- A proposed patch (validated before you see it)

## Current State

| Feature | Status |
|---------|--------|
| GitHub App install & webhook handling | ✅ |
| Dependency detection (npm, pip, poetry, lockfiles) | ✅ |
| Code location tracking (TS/JS via ts-morph, Python via ast) | ✅ |
| Incremental rescans on push | ✅ |
| Vendor webhook endpoint (HMAC-signed) | ✅ |
| Manual admin trigger | ✅ |
| Multi-repo fan-out & impact tracking | ✅ |
| Vendor dashboard | ✅ |
| Breaking change classification (LLM) | 🚧 Phase 5 |
| API surface diffing (ground-truth signatures) | 🚧 Phase 5 |
| Fix generation + validation (LLM agents) | 🚧 Phase 7-8 |
| Auto-PR delivery (opt-in) | 🚧 Phase 9 |

## Quick Start

```bash
# 1. Clone and install
git clone https://github.com/yourorg/picket
cd picket
npm install

# 2. Set up Postgres (Docker)
docker-compose up -d postgres

# 3. Configure env
cp apps/github-app/.env.example apps/github-app/.env
# Edit with your GitHub App credentials + DATABASE_URL

# 4. Generate Prisma client & push schema
npm run db:generate
npm run db:push
npm run db:seed

# 5. Run the app (with ngrok/smee for webhooks)
npm run dev:github-app
```

## Testing a Vendor Notification

```bash
# Generate a valid HMAC signature
PAYLOAD='{"vendor":"openai","version":"6.29.0","breakingChanges":[{"symbol":"OpenAI.chat.completions.create","oldSignature":{},"newSignature":{},"description":"test"}]}'
SIGNATURE=$(echo -n "$PAYLOAD" | openssl dgst -sha256 -hmac "your-webhook-secret" | cut -d' ' -f2)

curl -X POST http://localhost:3000/vendor/webhook \
  -H "Content-Type: application/json" \
  -H "X-Picket-Signature: sha256=$SIGNATURE" \
  -d "$PAYLOAD"
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Picket GitHub App                         │
├─────────────────────────────────────────────────────────────┤
│  Probot webhook handler                                     │
│  ├── installation / repository events                       │
│  ├── push events (incremental rescan)                       │
│  ├── POST /vendor/webhook (HMAC)                            │
│  └── POST /admin/trigger (manual)                           │
├─────────────────────────────────────────────────────────────┤
│  Core Services                                               │
│  ├── DependencyDetector    — manifests + import scanning    │
│  ├── CodeLocationTracker   — AST-based call site index      │
│  ├── VendorRegistry        — SDK metadata cache             │
│  ├── NotificationProcessor — fan-out + impact detection     │
│  └── FixQueue              — batch prep for fix generation  │
├─────────────────────────────────────────────────────────────┤
│  Postgres (Prisma)                                           │
│  ├── installations, repositories, vendors                   │
│  ├── code_locations       — per-repo call site index        │
│  ├── vendor_notifications — incoming breaking-change alerts │
│  ├── notification_impacts — per-repo impact status          │
│  └── (future) releases, api_surfaces, fixes, deliveries    │
└─────────────────────────────────────────────────────────────┘
```

## Supported Vendors (Launch)

| Vendor | Package | Language |
|--------|---------|----------|
| OpenAI | `openai` | TS/JS, Python |
| Anthropic | `@anthropic-ai/sdk` | TS/JS, Python |
| Google Gemini | `@google/generative-ai` | TS/JS, Python |

More vendors planned — the registry is extensible.

## Why Not Just Use Dependabot / Renovate?

Those tools tell you *that* a dependency updated. Picket tells you *what broke in your code* and *how to fix it*.

- Dependabot: "openai 6.28.0 → 6.29.0"
- Picket: "openai 6.29.0 renamed `model` → `model_name` in `chat.completions.create`. You call this in 3 files. Here's the patch."

## Philosophy

- **Notify-only by default** — no auto-merging, no surprises. You opt in to PRs.
- **Ground truth over changelogs** — we diff actual SDK signatures, not release notes.
- **Two LLM passes** — one agent writes the fix, a second independent agent validates it.
- **Human in the loop** — every change hits your review queue.

## Roadmap

- Phase 5: Changelog watching + API surface diffing (ground-truth signatures)
- Phase 6: Breaking change classification (LLM + diff evidence)
- Phase 7: Context-aware fix generation (full file context)
- Phase 8: Independent patch validation (syntax, types, safety)
- Phase 9: Auto-PR delivery (opt-in per repo)
- Phase 10: Python + TS/JS parity, sandbox test execution
