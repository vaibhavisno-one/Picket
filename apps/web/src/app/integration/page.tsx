"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";

const EASE = [0.22, 1, 0.36, 1] as const;

type Vendor = {
  name: string;
  desc: string;
  status: "live" | "soon" | "roadmap";
  icon: string;
};

const VENDORS: Vendor[] = [
  { name: "OpenAI", desc: "Python & TS/JS SDKs — chat completions, parameter renames", status: "live", icon: "⬢" },
  { name: "Anthropic", desc: "@anthropic-ai/sdk — messages, auth header, model changes", status: "live", icon: "▲" },
  { name: "Google Gemini", desc: "@google/generative-ai — generateContent, config fields", status: "live", icon: "◉" },
  { name: "Mistral", desc: "Chat + embeddings — evaluating for the beta", status: "soon", icon: "≡" },
  { name: "Stripe", desc: "Payments SDK — parameter and object-shape changes", status: "roadmap", icon: "◈" },
  { name: "Pydantic", desc: "Python models — v1 → v2 method renames", status: "roadmap", icon: "◧" },
  { name: "AWS SDK", desc: "v2 → v3 client and command changes", status: "roadmap", icon: "▣" },
  { name: "LangChain", desc: "Chains & agents — LCEL and import updates", status: "roadmap", icon: "⬡" },
  { name: "Other npm / PyPI packages", desc: "Tell us the package that keeps breaking your build", status: "roadmap", icon: "＋" },
];

const INTEGRATIONS = [
  { name: "GitHub", desc: "Issues by default, opt-in auto-PR. The core.", status: "live", icon: "⬢", action: "Install" },
  { name: "Slack", desc: "Notify a channel when a break is delivered.", status: "soon", icon: "#", action: "Soon" },
  { name: "Linear", desc: "Create issues from breaking changes.", status: "soon", icon: "—", action: "Soon" },
  { name: "Vercel", desc: "Deploy previews with Picket checks.", status: "roadmap", icon: "▲", action: "Vote" },
  { name: "Discord", desc: "Bot pings for your team.", status: "roadmap", icon: "◯", action: "Vote" },
  { name: "Jira", desc: "Auto tickets for vendor breaks.", status: "roadmap", icon: "◆", action: "Vote" },
];

export default function Integration() {
  const [filter, setFilter] = useState<"all" | "live" | "soon" | "roadmap">("all");
  const [selected, setSelected] = useState<Vendor>(VENDORS[0]);
  const [copied, setCopied] = useState(false);

  const filteredVendors = filter === "all" ? VENDORS : VENDORS.filter((v) => v.status === filter);

  return (
    <div className="min-h-screen bg-[#120f17] text-[#f6f4f8] selection:bg-[#d6b8fc] selection:text-[#120f17]">
      {/* hero */}
      <section className="relative overflow-hidden border-b border-[#2b2634]">
        <div className="pointer-events-none absolute inset-0">
           <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff04_1px,transparent_1px),linear-gradient(to_bottom,#ffffff04_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_70%,transparent_110%)]" />
           <div className="absolute left-1/2 top-[-18%] h-[620px] w-[900px] -translate-x-1/2 rounded-full bg-white/[0.02] blur-[80px]" />
        </div>

        <div className="relative mx-auto max-w-6xl px-6 pb-10 pt-10 sm:pt-14">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#36313c] bg-[#1b1820] px-3 py-1.5 text-xs font-medium tracking-wide text-[#bcb6c4]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d6b8fc] animate-pulse-dot" /> PRIVATE BETA · ZERO CONFIG
            </span>
            <h1 className="mt-6 text-4xl font-semibold tracking-[-0.04em] text-white sm:text-5xl">
              Connect. <span className="font-light text-[#9d95a8]">It keeps watch.</span>
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-[#bcb6c4] sm:text-[15px]">
               Request access, install the GitHub App on selected repositories, and Picket starts indexing the SDKs your code calls. Starting with AI SDKs, built to watch the rest of your stack. No YAML or personal access token is required.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/#enquire" className="btn-primary w-full gap-2 px-8 py-3.5 text-sm sm:w-auto">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#120f17]/15 text-[#120f17] text-xs">⬢</span>
                Request GitHub access
              </Link>
              <a href="#vendors" className="btn-secondary w-full px-8 py-3.5 text-sm sm:w-auto">
                See supported SDKs
              </a>
            </div>
            <p className="mt-3 text-xs text-[#7f7789]">Private beta · access is granted per repository · revoke anytime</p>
          </div>

          {/* 3 steps */}
          <div className="mx-auto mt-12 grid max-w-4xl gap-3 sm:grid-cols-3">
            {[
              { n: "01", title: "Install", desc: "GitHub App → select repositories after approval.", icon: "⬢" },
              { n: "02", title: "Index", desc: "We scan the default branch and keep SDK call sites current as code changes.", icon: "◉" },
              { n: "03", title: "Review", desc: "A matching change is delivered in GitHub for your team to review.", icon: "✓" },
            ].map((s, i) => (
              <motion.div
                key={s.n}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08, ease: EASE }}
                className="rounded-2xl border border-[#36313c] bg-[#1b1820] p-5"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#d6b8fc]/15 text-xs font-bold text-[#d6b8fc] ring-1 ring-[#d6b8fc]/25">{s.n}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#26222d] text-[#d9d3e0]">{s.icon}</span>
                </div>
                <h3 className="mt-4 text-sm font-semibold text-white">{s.title}</h3>
                <p className="mt-1 text-sm leading-6 text-[#9d95a8]">{s.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* install + preview */}
      <section className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          {/* install card */}
          <div className="rounded-[24px] border border-[#36313c] bg-[#1b1820] p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#9d95a8]">Installation</p>
            <h3 className="mt-2 text-xl font-semibold tracking-tight text-white">GitHub App (recommended)</h3>
            <p className="mt-2 text-sm leading-6 text-[#bcb6c4]">
               Picket is distributed as a GitHub App, so teams do not need to create or paste a personal access token. Access is granted per repository and can be removed from GitHub at any time.
            </p>

            <div className="mt-6 space-y-3">
              {[
                { title: "Contents: read", desc: "To index SDK call sites with ts-morph and Python AST adapters." },
                { title: "Issues: write", desc: "To deliver a reviewable notify-only report with the proposed patch." },
                { title: "Pull requests: write", desc: "Only used when your team explicitly enables auto-PR for a repo." },
              ].map((p) => (
                <div key={p.title} className="flex gap-3 rounded-xl bg-[#151219] p-3 border border-[#36313c]">
                  <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-[#d6b8fc] shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-white">{p.title}</p>
                    <p className="text-xs leading-5 text-[#9d95a8]">{p.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 rounded-xl border border-[#36313c] bg-[#151219] overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#36313c] px-4 py-2">
                <span className="font-mono text-xs text-[#9d95a8]">bash</span>
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText("gh app install picket-bot");
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="rounded-full bg-[#26222d] px-2.5 py-1 text-xs text-[#d9d3e0] hover:bg-[#3a3445]"
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
              <pre className="p-4 text-sm leading-6 text-[#d9d3e0] overflow-x-auto">
                <code># Request access, then install from GitHub{"\n"}# Settings → Integrations → GitHub Apps</code>
              </pre>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/docs#installation" className="btn-primary px-4 py-2 text-xs">
                Read install docs →
              </Link>
              <Link href="/docs#self-hosting" className="btn-secondary px-4 py-2 text-xs">
                Self-host with Docker
              </Link>
            </div>
          </div>

          {/* live preview */}
          <div className="rounded-[24px] border border-[#36313c] bg-[#151219] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between border-b border-[#36313c] px-5 py-3 bg-[#1b1820]">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#9d95a8]">Live preview</span>
              <span className="flex items-center gap-1.5 rounded-full bg-[#d6b8fc]/10 px-2.5 py-1 text-xs font-semibold text-[#d6b8fc] ring-1 ring-[#d6b8fc]/20">
                <span className="h-1.5 w-1.5 rounded-full bg-[#d6b8fc] animate-pulse-dot" /> watching
              </span>
            </div>

            <div className="p-5 flex-1">
              <div className="rounded-xl border border-[#36313c] bg-[#1b1820] overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#36313c]">
                  <span className="text-xs font-medium text-white">picket[bot] opened Issue · 2 min ago</span>
                  <span className="rounded-full bg-[#d6b8fc]/15 px-2 py-0.5 text-xs font-semibold text-[#e3d2fb] ring-1 ring-[#d6b8fc]/25">● Notify-only</span>
                </div>
                <div className="p-4 font-mono text-xs leading-6">
                  <p className="text-white">fix(sdk): {selected.name.toLowerCase()} breaking change</p>
                  <p className="text-[#9d95a8]">2 files · +4 −4 · 5/5 validator checks passed</p>
                  <div className="mt-3 space-y-1">
                    <div className="rounded bg-[#ff8a9a]/10 px-2 py-0.5 text-[#ffb3be]">- old API call</div>
                    <div className="rounded bg-[#7ee2b8]/10 px-2 py-0.5 text-[#8fe3c0]">+ proposed API call</div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[#36313c] bg-[#1b1820] px-4 py-2 text-xs text-[#bcb6c4]">
                  <span>✓ Proposed patch attached · human review required</span>
                  <span className="rounded-full bg-[#d6b8fc] px-3 py-1 font-semibold text-[#120f17]">Review</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  { k: "0", l: "required config files" },
                  { k: "1", l: "GitHub home" },
                  { k: "you", l: "approve the change" },
                ].map((s) => (
                  <div key={s.k} className="rounded-xl border border-[#36313c] bg-[#1b1820] p-3 text-center">
                    <p className="text-sm font-semibold text-white">{s.k}</p>
                    <p className="text-xs text-[#9d95a8]">{s.l}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-xl bg-[#26222d]/60 p-3 ring-1 ring-[#3a3445]">
                <p className="text-xs leading-5 text-[#bcb6c4]">After installation, Picket scans the selected default branch. The first result appears in GitHub; there is no separate dashboard to configure.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* vendors */}
      <section id="vendors" className="mx-auto max-w-6xl px-6 pb-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#9d95a8]">Vendors</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">One bot. Every SDK you ship against.</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#bcb6c4]">The pipeline is SDK-agnostic. Live = available in the private beta today. Soon and roadmap = prioritized by beta demand. Click any package to preview its fix.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["all", "live", "soon", "roadmap"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-full border px-4 py-1.5 text-xs font-medium capitalize transition-colors ${filter === f ? "border-[#d6b8fc] bg-[#d6b8fc] text-[#120f17]" : "border-[#36313c] bg-[#1b1820] text-[#bcb6c4] hover:text-white"}`}
              >
                {f} {f === "all" ? `(${VENDORS.length})` : `(${VENDORS.filter((v) => v.status === f).length})`}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid items-start gap-4 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredVendors.map((v) => (
              <button
                key={v.name}
                onClick={() => setSelected(v)}
                className={`text-left rounded-2xl border p-4 transition-all ${selected.name === v.name ? "border-[#f6f4f8] bg-[#f6f4f8] text-[#120f17] shadow-[0_18px_50px_-24px_rgba(214,184,252,0.5)]" : "border-[#36313c] bg-[#1b1820] hover:border-[#4b4159] text-white"}`}
              >
                <div className="flex items-start justify-between">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-xl border text-sm ${selected.name === v.name ? "border-[#e2d9ec] bg-[#ece5f5]" : "border-[#36313c] bg-[#26222d] text-[#d9d3e0]"}`}>{v.icon}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${v.status === "live" ? (selected.name === v.name ? "bg-[#7241b5] text-white" : "bg-[#7ee2b8]/15 text-[#9be8c7] ring-1 ring-[#7ee2b8]/20") : selected.name === v.name ? "bg-[#e6dfef] text-[#5f5868]" : "bg-[#26222d] text-[#bcb6c4]"}`}>{v.status}</span>
                </div>
                <p className={`mt-3 text-sm font-semibold ${selected.name === v.name ? "text-[#120f17]" : "text-white"}`}>{v.name}</p>
                <p className={`mt-1 text-xs leading-5 line-clamp-2 ${selected.name === v.name ? "text-[#7f7789]" : "text-[#9d95a8]"}`}>{v.desc}</p>
              </button>
            ))}
          </div>

          <motion.div
            key={selected.name}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="rounded-[24px] border border-[#36313c] bg-[#1b1820] p-6 sm:p-8 lg:sticky lg:top-28"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d6b8fc] text-[#120f17] text-lg">{selected.icon}</span>
              <div>
                <h3 className="text-lg font-semibold text-white">{selected.name} integration</h3>
                <p className="text-xs uppercase tracking-widest text-[#9d95a8]">{selected.status} · {selected.status === "live" ? "Available now" : "Vote to prioritize"}</p>
              </div>
            </div>

            <div className="mt-6 rounded-xl bg-[#151219] border border-[#36313c] p-4">
              <p className="font-mono text-xs tracking-widest text-[#9d95a8]">WHAT PICKET WATCHES</p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-[#d9d3e0]">
                <li className="flex gap-2"><span className="text-[#d6b8fc]">→</span> npm / PyPI API signature diffs</li>
                <li className="flex gap-2"><span className="text-[#d6b8fc]">→</span> Breaking-change classification with evidence</li>
                <li className="flex gap-2"><span className="text-[#d6b8fc]">→</span> GitHub Releases + HMAC vendor webhooks</li>
              </ul>
            </div>

            <div className="mt-4 rounded-xl border border-[#d6b8fc]/20 bg-[#241d31] p-4">
              <p className="text-sm font-semibold text-white">Scoped to your code style</p>
              <p className="mt-1 text-sm leading-6 text-[#bcb6c4]">AST adapters rewrite only the affected call sites and keep your formatting and imports intact. Toggle vendors above to compare.</p>
              <div className="mt-4 flex gap-2">
                <Link href="/docs#supported-sdks" className="rounded-full bg-[#d6b8fc] px-4 py-2 text-xs font-semibold text-[#120f17] hover:bg-white">
                  Docs →
                </Link>
                {selected.status !== "live" && (
                  <Link href="/#enquire" className="btn-secondary px-4 py-2 text-xs">
                    Vote for {selected.name} →
                  </Link>
                )}
              </div>
            </div>

            <p className="mt-4 text-xs text-[#9d95a8]">Need {selected.name} next? Your beta request counts as a vote — we prioritize by demand.</p>
          </motion.div>
        </div>
      </section>

      {/* integrations marketplace */}
      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="rounded-[24px] border border-[#36313c] bg-[#1b1820]/40 p-6 sm:p-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#9d95a8]">Platform integrations</p>
              <h3 className="mt-2 text-xl font-semibold tracking-tight text-white">Where Picket surfaces.</h3>
              <p className="mt-2 text-sm text-[#9d95a8]">GitHub is the core. Chat + project tools are next — all gated by your votes.</p>
            </div>
            <Link href="/docs" className="text-xs font-medium text-[#d6b8fc] hover:text-white">View all docs →</Link>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {INTEGRATIONS.map((it) => (
              <div key={it.name} className="group rounded-2xl border border-[#36313c] bg-[#1b1820] p-5 hover:border-[#4b4159] transition-colors">
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#26222d] text-sm text-[#d9d3e0]">{it.icon}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${it.status === "live" ? "bg-[#7ee2b8]/15 text-[#9be8c7] ring-1 ring-[#7ee2b8]/20" : "bg-[#26222d] text-[#9d95a8]"}`}>{it.status}</span>
                </div>
                <h4 className="mt-3 text-sm font-semibold text-white">{it.name}</h4>
                <p className="mt-1 text-xs leading-5 text-[#9d95a8] min-h-[40px]">{it.desc}</p>
                {it.status === "live" ? (
                  <Link
                    href="/#enquire"
                    className="mt-4 flex w-full items-center justify-center rounded-full bg-[#d6b8fc] px-4 py-2 text-xs font-semibold text-[#120f17] transition-colors hover:bg-white"
                  >
                    {it.action} →
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="mt-4 w-full rounded-full bg-[#26222d] px-4 py-2 text-xs font-semibold text-[#bcb6c4] transition-colors hover:bg-[#3a3445] hover:text-white"
                    onClick={() => {
                      window.location.hash = "vendors";
                    }}
                  >
                    {it.action} · vote
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-dashed border-[#4b4159] bg-transparent px-4 py-3 text-center">
            <p className="text-sm text-[#bcb6c4]">Don&apos;t see your stack? <Link href="/#enquire" className="font-semibold text-white hover:underline">Tell us in the beta request</Link> — we ship what breaks most.</p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-secondary px-6 py-3 text-sm">
            Back to home
          </Link>
          <Link href="/blogs" className="btn-primary px-6 py-3 text-sm">
            Read blog →
          </Link>
        </div>
      </section>
    </div>
  );
}
