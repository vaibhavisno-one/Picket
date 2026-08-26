"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

const EASE = [0.22, 1, 0.36, 1] as const;

type Vendor = {
  name: string;
  desc: string;
  status: "live" | "soon" | "roadmap";
  icon: string;
  installs?: string;
};

const VENDORS: Vendor[] = [
  { name: "OpenAI", desc: "Python & Node SDKs — completions, chat, assistants", status: "live", icon: "⬢", installs: "1.2k repos" },
  { name: "Anthropic", desc: "Claude SDK — messages, auth header, thinking blocks", status: "soon", icon: "▲" },
  { name: "Google AI", desc: "Gemini — generateContent, streaming, functions", status: "soon", icon: "◉" },
  { name: "Mistral", desc: "Chat + embeddings — stream shape changes", status: "soon", icon: "≡" },
  { name: "Cohere", desc: "Embed v3, chat, rerank — endpoint merges", status: "roadmap", icon: "◎" },
  { name: "Groq", desc: "Ultra-fast inference — retry defaults", status: "roadmap", icon: "⚡" },
  { name: "LangChain", desc: "Chains & agents — breaking LCEL updates", status: "roadmap", icon: "⬡" },
  { name: "Pinecone", desc: "Vector DB — client renames, metadata", status: "roadmap", icon: "⬔" },
];

const INTEGRATIONS = [
  { name: "GitHub", desc: "App + checks + PRs. The core.", status: "live", icon: "⬢", action: "Install" },
  { name: "Slack", desc: "Notify #sdk-updates when a fix ships.", status: "soon", icon: "#", action: "Soon" },
  { name: "Linear", desc: "Create issues from breaking changes.", status: "soon", icon: "—", action: "Soon" },
  { name: "Vercel", desc: "Deploy previews with Picket checks.", status: "roadmap", icon: "▲", action: "Vote" },
  { name: "Discord", desc: "Bot pings for your team.", status: "roadmap", icon: "◯", action: "Vote" },
  { name: "Jira", desc: "Auto tickets for vendor breaks.", status: "roadmap", icon: "◆", action: "Vote" },
];

export default function Integration() {
  const [filter, setFilter] = useState<"all" | "live" | "soon" | "roadmap">("all");
  const [selected, setSelected] = useState<Vendor>(VENDORS[0]);
  const [installed, setInstalled] = useState(false);
  const [copied, setCopied] = useState(false);

  const filteredVendors = filter === "all" ? VENDORS : VENDORS.filter((v) => v.status === filter);

  return (
    <div className="min-h-screen bg-[#080808] text-zinc-100 selection:bg-white selection:text-black">
      {/* hero */}
      <section className="relative overflow-hidden border-b border-zinc-900">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff06_1px,transparent_1px),linear-gradient(to_bottom,#ffffff06_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_70%,transparent_110%)]" />
          <div className="absolute left-1/2 top-[-18%] h-[620px] w-[900px] -translate-x-1/2 rounded-full bg-white/[0.03] blur-[80px]" />
        </div>

        <div className="relative mx-auto max-w-6xl px-6 pb-10 pt-10 sm:pt-14">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium tracking-wide text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> 2-MINUTE SETUP · ZERO CONFIG
            </span>
            <h1 className="mt-6 text-4xl font-semibold tracking-[-0.04em] text-white sm:text-5xl">
              Connect. <span className="font-light text-zinc-500">It patches forever.</span>
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-zinc-400 sm:text-[15px]">
              Install the GitHub App, pick repos, and Picket starts watching. No YAML, no secrets, no new dashboard. When a vendor breaks you, a PR lands before your users notice.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {!installed ? (
                <button
                  onClick={() => setInstalled(true)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-8 py-3.5 text-sm font-semibold text-black hover:bg-zinc-100 sm:w-auto"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black text-white text-xs">⬢</span>
                  Install GitHub App
                </button>
              ) : (
                <span className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 px-8 py-3.5 text-sm font-semibold text-white sm:w-auto">
                  ✓ Installed — watching 1 repo
                </span>
              )}
              <a href="#vendors" className="inline-flex w-full items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 px-8 py-3.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white sm:w-auto">
                See supported SDKs
              </a>
            </div>
            <p className="mt-3 text-xs text-zinc-600">Permissions: contents:read · pull-requests:write · checks:read — revoke anytime</p>
          </div>

          {/* 3 steps */}
          <div className="mx-auto mt-12 grid max-w-4xl gap-3 sm:grid-cols-3">
            {[
              { n: "01", title: "Install", desc: "GitHub App → select repos. Takes 30 seconds.", icon: "⬢" },
              { n: "02", title: "Watch", desc: "We backfill 30 days, then poll every 15 min.", icon: "◉" },
              { n: "03", title: "Merge", desc: "Real break = green PR. You review, you ship.", icon: "✓" },
            ].map((s, i) => (
              <motion.div
                key={s.n}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08, ease: EASE }}
                className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-xs font-bold text-black">{s.n}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-800 text-zinc-300">{s.icon}</span>
                </div>
                <h3 className="mt-4 text-sm font-semibold text-white">{s.title}</h3>
                <p className="mt-1 text-sm leading-6 text-zinc-500">{s.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* install + preview */}
      <section className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          {/* install card */}
          <div className="rounded-[24px] border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Installation</p>
            <h3 className="mt-2 text-xl font-semibold tracking-tight text-white">GitHub App (recommended)</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              No tokens. No PAT handling. The App requests minimal scopes and operates per-repo. Self-hosted Docker is available for enterprise.
            </p>

            <div className="mt-6 space-y-3">
              {[
                { title: "Contents: read", desc: "To build an import graph and find call sites that actually use the broken symbol." },
                { title: "Pull requests: write", desc: "To open picket/openai-v4-xxx branches and update them until checks are green." },
                { title: "Checks: read", desc: "To wait for CI before marking the PR ready for review." },
              ].map((p) => (
                <div key={p.title} className="flex gap-3 rounded-xl bg-[#0f0f10] p-3 border border-zinc-800">
                  <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-white">{p.title}</p>
                    <p className="text-xs leading-5 text-zinc-500">{p.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 rounded-xl border border-zinc-800 bg-[#0f0f10] overflow-hidden">
              <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2">
                <span className="font-mono text-xs text-zinc-500">bash</span>
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText("gh app install picket-bot");
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="rounded-full bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-700"
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
              <pre className="p-4 text-sm leading-6 text-zinc-300 overflow-x-auto">
                <code>gh app install picket-bot{"\n"}# or: github.com/apps/picket-bot → Install</code>
              </pre>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/docs#installation" className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-100">
                Read install docs →
              </Link>
              <a href="#" className="rounded-full border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800">
                Self-host with Docker
              </a>
            </div>
          </div>

          {/* live preview */}
          <div className="rounded-[24px] border border-zinc-800 bg-[#0f0f10] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3 bg-zinc-900">
              <span className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Live preview</span>
              <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> watching
              </span>
            </div>

            <div className="p-5 flex-1">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800">
                  <span className="text-xs font-medium text-white">picket[bot] opened PR · 2 min ago</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-black">● Open</span>
                </div>
                <div className="p-4 font-mono text-xs leading-6">
                  <p className="text-white">fix(sdk): {selected.name.toLowerCase()} {selected.status === "live" ? "v4 migration" : "breaking change fix"}</p>
                  <p className="text-zinc-500">2 files · 8 lines · tests passed</p>
                  <div className="mt-3 space-y-1">
                    <div className="rounded bg-red-500/10 px-2 py-0.5 text-red-300">- old API call</div>
                    <div className="rounded bg-emerald-500/10 px-2 py-0.5 text-emerald-300">+ new API call (auto-fixed)</div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-900 px-4 py-2 text-xs text-zinc-400">
                  <span>✓ Ready for one-click merge</span>
                  <span className="rounded-full bg-white px-3 py-1 font-semibold text-black">Merge</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  { k: "14s", l: "avg fix time" },
                  { k: "0", l: "config files" },
                  { k: "147", l: "files skipped" },
                ].map((s) => (
                  <div key={s.k} className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-center">
                    <p className="text-sm font-semibold text-white">{s.k}</p>
                    <p className="text-xs text-zinc-500">{s.l}</p>
                  </div>
                ))}
              </div>

              <AnimatePresence>
                {installed && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-xl bg-emerald-500/10 p-3 ring-1 ring-emerald-500/20">
                    <p className="text-xs font-medium text-emerald-300">🎉 You’re watching 1 repo — first backfill in progress…</p>
                    <div className="mt-2 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                      <motion.div initial={{ width: 0 }} animate={{ width: "68%" }} transition={{ duration: 1.2 }} className="h-full bg-emerald-500" />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* vendors */}
      <section id="vendors" className="mx-auto max-w-6xl px-6 pb-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Vendors</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">One bot. Every SDK you ship against.</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400">Click a vendor to preview its fix. Live today = GA. Soon = in dev, vote via waitlist to prioritize.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["all", "live", "soon", "roadmap"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-full border px-4 py-1.5 text-xs font-medium capitalize transition-colors ${filter === f ? "border-white bg-white text-black" : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"}`}
              >
                {f} {f === "all" ? `(${VENDORS.length})` : `(${VENDORS.filter((v) => v.status === f).length})`}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredVendors.map((v) => (
              <button
                key={v.name}
                onClick={() => setSelected(v)}
                className={`text-left rounded-2xl border p-4 transition-all ${selected.name === v.name ? "border-white bg-white text-black shadow-lg" : "border-zinc-800 bg-zinc-900 hover:border-zinc-700 text-white"}`}
              >
                <div className="flex items-start justify-between">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-xl border text-sm ${selected.name === v.name ? "border-zinc-200 bg-zinc-100" : "border-zinc-800 bg-zinc-800 text-zinc-300"}`}>{v.icon}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${v.status === "live" ? (selected.name === v.name ? "bg-emerald-500 text-white" : "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/20") : selected.name === v.name ? "bg-zinc-800 text-zinc-600" : "bg-zinc-800 text-zinc-400"}`}>{v.status}</span>
                </div>
                <p className={`mt-3 text-sm font-semibold ${selected.name === v.name ? "text-black" : "text-white"}`}>{v.name}</p>
                <p className={`mt-1 text-xs leading-5 line-clamp-2 ${selected.name === v.name ? "text-zinc-600" : "text-zinc-500"}`}>{v.desc}</p>
                {v.installs && <p className={`mt-2 text-xs font-medium ${selected.name === v.name ? "text-zinc-500" : "text-emerald-400"}`}>{v.installs} · GA</p>}
              </button>
            ))}
          </div>

          <motion.div
            key={selected.name}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="rounded-[24px] border border-zinc-800 bg-zinc-900 p-6 sm:p-8"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-black text-lg">{selected.icon}</span>
              <div>
                <h3 className="text-lg font-semibold text-white">{selected.name} integration</h3>
                <p className="text-xs uppercase tracking-widest text-zinc-500">{selected.status} · {selected.status === "live" ? "Available now" : "Vote to prioritize"}</p>
              </div>
            </div>

            <div className="mt-6 rounded-xl bg-[#0f0f10] border border-zinc-800 p-4">
              <p className="font-mono text-xs tracking-widest text-zinc-500">WHAT PICKET WATCHES</p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-zinc-300">
                <li className="flex gap-2"><span className="text-emerald-400">→</span> Release notes & changelog</li>
                <li className="flex gap-2"><span className="text-emerald-400">→</span> npm / PyPI signature diffs</li>
                <li className="flex gap-2"><span className="text-emerald-400">→</span> Deprecation notices + migration guides</li>
              </ul>
            </div>

            <div className="mt-4 rounded-xl bg-white p-4 text-zinc-900">
              <p className="text-sm font-semibold">Fixed in your style</p>
              <p className="mt-1 text-sm leading-6 text-zinc-600">AST rewrites keep your formatting and import style. Example diff for {selected.name} is shown in the preview above — toggle vendors to compare.</p>
              <div className="mt-4 flex gap-2">
                <Link href="/docs#supported-sdks" className="rounded-full bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800">
                  Docs →
                </Link>
                {selected.status !== "live" && (
                  <Link href="/#waitlist" className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-50">
                    Vote for {selected.name} →
                  </Link>
                )}
              </div>
            </div>

            <p className="mt-4 text-xs text-zinc-500">Need {selected.name} next? Your waitlist entry counts as a vote — we prioritize by demand.</p>
          </motion.div>
        </div>
      </section>

      {/* integrations marketplace */}
      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-6 sm:p-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Platform integrations</p>
              <h3 className="mt-2 text-xl font-semibold tracking-tight text-white">Where Picket surfaces.</h3>
              <p className="mt-2 text-sm text-zinc-500">GitHub is the core. Chat + project tools are next — all gated by your votes.</p>
            </div>
            <Link href="/docs" className="text-xs font-medium text-emerald-400 hover:text-emerald-300">View all docs →</Link>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {INTEGRATIONS.map((it) => (
              <div key={it.name} className="group rounded-2xl border border-zinc-800 bg-zinc-900 p-5 hover:border-zinc-700 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-800 text-sm text-zinc-300">{it.icon}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${it.status === "live" ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/20" : "bg-zinc-800 text-zinc-500"}`}>{it.status}</span>
                </div>
                <h4 className="mt-3 text-sm font-semibold text-white">{it.name}</h4>
                <p className="mt-1 text-xs leading-5 text-zinc-500 min-h-[40px]">{it.desc}</p>
                <button
                  className={`mt-4 w-full rounded-full px-4 py-2 text-xs font-semibold transition-colors ${it.status === "live" ? "bg-white text-black hover:bg-zinc-100" : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white"}`}
                  onClick={() => {
                    if (it.status !== "live") window.location.hash = "vendors";
                  }}
                >
                  {it.action} {it.name === "GitHub" ? "→" : it.status === "live" ? "" : "· vote"}
                </button>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-dashed border-zinc-700 bg-transparent px-4 py-3 text-center">
            <p className="text-sm text-zinc-400">Don&apos;t see your stack? <Link href="/#waitlist" className="font-semibold text-white hover:underline">Tell us on waitlist</Link> — we ship what breaks most.</p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="rounded-full border border-zinc-800 bg-zinc-900 px-6 py-3 text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white">
            Back to home
          </Link>
          <Link href="/blogs" className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-black hover:bg-zinc-100">
            Read blog →
          </Link>
        </div>
      </section>
    </div>
  );
}
