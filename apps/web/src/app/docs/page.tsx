"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence, useScroll, useSpring } from "framer-motion";
import Link from "next/link";

type TocItem = { id: string; label: string; indent?: boolean };

const TOC: TocItem[] = [
  { id: "introduction", label: "Introduction" },
  { id: "quick-start", label: "Quick start" },
  { id: "architecture", label: "How Picket watches" },
  { id: "installation", label: "Installation", indent: false },
  { id: "changelog-watcher", label: "Changelog watcher" },
  { id: "auto-fix", label: "Auto-fix & PR" },
  { id: "supported-sdks", label: "Supported SDKs" },
  { id: "configuration", label: "Configuration" },
  { id: "faq", label: "FAQ & Troubleshooting" },
];

export default function DocsPage() {
  const [activeId, setActiveId] = useState<string>(TOC[0].id);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 });

  // scroll spy
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        });
      },
      { rootMargin: "-30% 0px -60% 0px", threshold: 0 }
    );
    TOC.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const activeLabel = TOC.find((t) => t.id === activeId)?.label ?? TOC[0].label;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-100">
      <motion.div style={{ scaleX }} className="fixed inset-x-0 top-0 z-[60] h-0.5 origin-left bg-gradient-to-r from-green-500 via-emerald-400 to-indigo-400" />

      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
        <div className="flex gap-8 pt-8 pb-28 lg:pt-10">
          {/* Desktop sidebar */}
          <aside className="hidden lg:block w-[260px] shrink-0">
            <div className="sticky top-[88px] h-[calc(100vh-100px)] overflow-y-auto no-scrollbar pr-2">
              <div className="mb-6">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-widest text-zinc-500">Documentation</p>
                <h2 className="px-3 mt-1 text-sm font-semibold text-white">Picket Docs</h2>
                <p className="px-3 mt-1 text-xs leading-5 text-zinc-500">Everything you need to keep your SDKs self-healing.</p>
              </div>

              <nav className="space-y-6">
                <div>
                  <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-zinc-500">Getting started</p>
                  <div className="space-y-1">
                    {TOC.slice(0, 4).map((item) => (
                      <SidebarLink key={item.id} item={item} active={activeId === item.id} />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-zinc-500">Core concepts</p>
                  <div className="space-y-1">
                    {TOC.slice(4, 7).map((item) => (
                      <SidebarLink key={item.id} item={item} active={activeId === item.id} />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-zinc-500">Reference</p>
                  <div className="space-y-1">
                    {TOC.slice(7).map((item) => (
                      <SidebarLink key={item.id} item={item} active={activeId === item.id} />
                    ))}
                  </div>
                </div>
              </nav>

              <div className="mt-8 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                <p className="text-sm font-medium text-white">Need help?</p>
                <p className="mt-1 text-xs leading-5 text-zinc-400">Join Discord or open a GitHub discussion — we reply within hours.</p>
                <a href="#" className="mt-3 inline-flex rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-zinc-100">Ask community →</a>
              </div>
            </div>
          </aside>

          {/* Main content */}
          <main className="min-w-0 flex-1 max-w-3xl mx-auto lg:mx-0">
            {/* mobile top bar */}
            <div className="flex items-center justify-between gap-4 lg:hidden mb-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">Docs</p>
                <h1 className="text-lg font-semibold text-white">Picket Documentation</h1>
              </div>
              <button
                onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-300"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
              </button>
            </div>

            <AnimatePresence>
              {mobileSidebarOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="lg:hidden mb-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-4"
                >
                  <nav className="grid gap-1">
                    {TOC.map((item) => (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        onClick={() => setMobileSidebarOpen(false)}
                        className={`rounded-lg px-3 py-2 text-sm ${activeId === item.id ? "bg-white text-zinc-900 font-medium" : "text-zinc-400 hover:text-white hover:bg-zinc-800"}`}
                      >
                        {item.label}
                      </a>
                    ))}
                  </nav>
                </motion.div>
              )}
            </AnimatePresence>

            <article className="prose prose-invert max-w-none prose-zinc">
              {/* Header */}
              <div className="not-prose mb-10">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse-dot" />
                  Updated for Picket v0.8 · OpenAI SDK v4 ready
                </div>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Introduction</h1>
                <p className="mt-3 text-[15px] leading-7 text-zinc-400">
                  Picket is the self-healing dependency bot. It watches vendor changelogs, maps breaks to your actual call sites, and opens a passing PR before the deprecation hits production.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a href="#quick-start" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-100">Quick start →</a>
                  <a href="#architecture" className="rounded-full border border-zinc-800 bg-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800">How it works</a>
                </div>
              </div>

              <Section id="introduction" title="Introduction" kicker="Why Picket?">
                <p>
                  LLM SDKs move fast and break quietly. A minor version bumps a method name, renames a parameter, or changes an auth header — and your production jobs start failing at 2am while the changelog sits unread in a GitHub release tab.
                </p>
                <p>
                  Picket solves this by doing what no human wants to do: read every changelog, every day, and diff it against your repository&apos;s real usage. When a breaking change matches code you actually ship, Picket generates the smallest possible fix, runs your tests in a sandbox, and opens a PR that a reviewer can merge in seconds.
                </p>
                <Callout type="info" title="Zero LLM dependency">
                  Ironically, none of Picket&apos;s core pipeline needs an LLM to run. The watcher, parser, code-mod, and PR creator work on deterministic AST transforms. LLM assistance is an optional reviewer, not the engine.
                </Callout>
              </Section>

              <Section id="quick-start" title="Quick start" kicker="5 minutes to green">
                <p>Install the GitHub App, pick repos, and watch the first fix land automatically.</p>
                <Steps
                  steps={[
                    { title: "Install the GitHub App", desc: "Go to github.com/apps/picket-bot → Install → select repositories that use OpenAI, Anthropic, Google, etc." },
                    { title: "Grant read & PR access", desc: "Picket needs contents:read and pull-requests:write. No secrets, no webhook payload beyond push & release events." },
                    { title: "Wait for a break", desc: "We backfill the last 30 days of changelogs instantly. If your repo already uses a deprecated API, you’ll get a PR within minutes." },
                  ]}
                />
                <CodeBlock lang="bash" code={`# No config file. No CI edit.
# But you can optionally add .picket.yml

ignore:
  - vendor: "openai"
    version: "<4.0.0"

notify:
  slack: "#sdk-updates"`} />
              </Section>

              <Section id="architecture" title="How Picket watches" kicker="Pipeline">
                <p>The pipeline is intentionally boring and reliable — four stages, each with a clear contract:</p>
                <div className="not-prose grid gap-3 my-6">
                  {[
                    { n: "01", title: "Watcher", desc: "Polls RSS, GitHub Releases, and vendor docs every 15 min. Normalizes to a structured Break object." },
                    { n: "02", title: "Mapper", desc: "Clones your default branch shallow, builds an import graph, and flags files that touch a broken symbol." },
                    { n: "03", title: "Fixer", desc: "Runs codemods + minimal AST rewrites preserving your formatting, imports, and style." },
                    { n: "04", title: "PR", desc: "Opens a branch picket/openai-v4-xxx with a description, test plan, and green CI before you wake up." },
                  ].map((s) => (
                    <div key={s.n} className="flex gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-xs font-bold text-zinc-900">{s.n}</span>
                      <div>
                        <p className="text-sm font-semibold text-white">{s.title}</p>
                        <p className="text-sm leading-6 text-zinc-400">{s.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <Callout type="tip" title="Deterministic by design">
                  Every fix is a pure function of (break + repo snapshot). Re-running on the same commit yields byte-identical diffs — perfect for review and revert.
                </Callout>
              </Section>

              <Section id="installation" title="Installation" kicker="GitHub App">
                <p>Picket is distributed as a GitHub App to avoid token handling.</p>
                <h3>Permissions</h3>
                <ul>
                  <li><strong className="text-zinc-200">Contents: read</strong> — to read your SDK usage</li>
                  <li><strong className="text-zinc-200">Pull requests: write</strong> — to open and update fix PRs</li>
                  <li><strong className="text-zinc-200">Checks: read</strong> — to wait for CI green before marking ready</li>
                </ul>
                <CodeBlock lang="bash" code={`# Self-hosted alternative (Docker)
docker run -p 3000:3000 \\
  -e GITHUB_APP_ID=... \\
  -e GITHUB_PRIVATE_KEY=... \\
  ghcr.io/picket/bot:latest`} />
              </Section>

              <Section id="changelog-watcher" title="Changelog watcher" kicker="The firehose">
                <p>We don&apos;t trust a single feed. Watcher merges:</p>
                <ul>
                  <li>GitHub Releases (openai/openai-python, anic etc.)</li>
                  <li>Vendor changelog pages (platform.openai.com/changelog)</li>
                  <li>npm / PyPI version diffs for signature changes</li>
                </ul>
                <p>Each break is classified: <code>breaking</code> vs <code>minor</code> vs <code>deprecation_notice</code>. Only breaks that intersect your code open a PR; the rest are logged silently.</p>
                <div className="not-prose rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                  <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Example break object</p>
                  <CodeBlock lang="json" code={`{
  "vendor": "openai",
  "version": "4.0.0",
  "kind": "breaking",
  "symbol": "completions.create",
  "replacement": "chat.completions.create",
  "confidence": 0.98
}`} />
                </div>
              </Section>

              <Section id="auto-fix" title="Auto-fix & PR" kicker="The payoff">
                <p>When a break is real, the Fixer:</p>
                <ol>
                  <li>Parses your repo with tree-sitter + per-language AST</li>
                  <li>Rewrites call sites preserving comments & formatting (via dprint/biome when available)</li>
                  <li>Runs <code>npm test</code> / <code>pytest</code> detection heuristics in a micro-VM</li>
                  <li>Commits with a conventional message: <code>fix(sdk): migrate to openai v4 …</code></li>
                </ol>
                <div className="not-prose rounded-xl border border-zinc-800 bg-[#111113] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2">
                    <span className="text-xs text-zinc-500">PR preview</span>
                    <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-green-500/20">● Open</span>
                  </div>
                  <div className="p-4 font-mono text-xs leading-6">
                    <div className="text-zinc-500"> fix(sdk): migrate to openai v4 chat completions API</div>
                    <div className="mt-2 text-red-300 bg-red-500/10 px-2">- resp = client.completions.create(...)</div>
                    <div className="text-emerald-300 bg-emerald-500/10 px-2">+ resp = client.chat.completions.create(...)</div>
                    <div className="mt-2 text-zinc-500">✓ Tests pass · 2 files changed · ready for one-click merge</div>
                  </div>
                </div>
              </Section>

              <Section id="supported-sdks" title="Supported SDKs" kicker="Vendors">
                <p>Live today, expanding by demand:</p>
                <div className="not-prose grid gap-3 sm:grid-cols-2">
                  <VendorCard name="OpenAI" status="live" note="Python & Node — GA" />
                  <VendorCard name="Anthropic" status="soon" note="SDK v0.27+ · in dev" />
                  <VendorCard name="Google AI" status="soon" note="Generative AI SDK" />
                  <VendorCard name="Mistral / Cohere / Groq" status="roadmap" note="Vote via waitlist" />
                </div>
              </Section>

              <Section id="configuration" title="Configuration" kicker="Optional">
                <p>Picket works with zero config, but you can drop a <code>.picket.yml</code> at repo root:</p>
                <CodeBlock lang="yaml" code={`# .picket.yml
ignore:
  - path: "legacy/**"
  - vendor: "openai"
    symbol: "completions.*"

pr:
  draft: false
  labels: ["picket", "automated"]
  reviewers: ["@backend-team"]`} />
                <p className="text-sm text-zinc-500">No DSL to learn. Every key is optional.</p>
              </Section>

              <Section id="faq" title="FAQ & Troubleshooting" kicker="Help">
                <Faq q="Will Picket spam me with PRs?" a="No. We batch breaks per vendor release. One release → at most one PR per repo. Minor releases that don’t touch your code never notify." />
                <Faq q="Can I self-host?" a="Yes — the bot is a Docker image + GitHub App manifest. Watcher + Fixer are stateless; only queue + cache need Postgres + Redis." />
                <Faq q="What if the fix is wrong?" a="PRs are draft until tests pass. Reviewers can close or comment 'picket:ignore v4.0.0' to silence a vendor/version forever." />
                <Faq q="Does it support private changelogs?" a="Not yet — but you can point Picket at an internal release feed via config.watcher.customFeed." />
              </Section>

              <div className="not-prose mt-12 flex flex-wrap gap-3 border-t border-zinc-800 pt-8">
                <Link href="/" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900">Back to home →</Link>
                <Link href="/blogs" className="rounded-full border border-zinc-800 bg-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-200">Read blog</Link>
              </div>
            </article>
          </main>

          {/* Right sticky mini meta - desktop xl */}
          <aside className="hidden xl:block w-[220px] shrink-0">
            <div className="sticky top-[88px] space-y-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">On this page</p>
                <div className="mt-3 space-y-1">
                  {TOC.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      className={`block rounded-lg px-2.5 py-1.5 text-sm transition-colors ${activeId === item.id ? "bg-zinc-800 text-white font-medium" : "text-zinc-500 hover:text-zinc-300"}`}
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                <p className="text-sm font-medium text-white">Edit this page</p>
                <p className="mt-1 text-xs text-zinc-500">Found a typo? PRs welcome.</p>
                <a href="#" className="mt-3 inline-flex text-xs font-semibold text-emerald-400 hover:text-emerald-300">Open on GitHub →</a>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Floating dock TOC - the requested design */}
      <FloatingDock items={TOC} activeId={activeId} activeLabel={activeLabel} />
    </div>
  );
}

function SidebarLink({ item, active }: { item: TocItem; active: boolean }) {
  return (
    <a
      href={`#${item.id}`}
      className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${active ? "bg-zinc-800 text-white font-medium" : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"}`}
    >
      <span className={item.indent ? "pl-4" : ""}>{item.label}</span>
      {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
    </a>
  );
}

function Section({ id, title, kicker, children }: { id: string; title: string; kicker?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-zinc-900 pt-10 mt-10 first:mt-0 first:border-t-0 first:pt-0">
      {kicker && <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">{kicker}</p>}
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">{title}</h2>
      <div className="mt-4 space-y-4 text-[15px] leading-7 text-zinc-300 [&_code]:rounded [&_code]:bg-zinc-900 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_code]:text-zinc-200 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6">{children}</div>
    </section>
  );
}

function Callout({ type, title, children }: { type: "info" | "tip"; title: string; children: React.ReactNode }) {
  return (
    <div className={`not-prose rounded-xl border px-4 py-3 ${type === "info" ? "border-blue-500/20 bg-blue-500/10 text-blue-200" : "border-emerald-500/20 bg-emerald-500/10 text-emerald-200"}`}>
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-sm leading-6 opacity-80">{children}</p>
    </div>
  );
}

function Steps({ steps }: { steps: { title: string; desc: string }[] }) {
  return (
    <div className="not-prose space-y-3">
      {steps.map((s, i) => (
        <div key={i} className="flex gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-800 text-xs font-bold text-zinc-300">{i + 1}</span>
          <div>
            <p className="text-sm font-medium text-white">{s.title}</p>
            <p className="text-sm text-zinc-400">{s.desc}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="not-prose relative overflow-hidden rounded-xl border border-zinc-800 bg-[#0f0f0f]">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2">
        <span className="text-xs font-mono text-zinc-500">{lang}</span>
        <button
          onClick={async () => { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="rounded-full bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-sm leading-6 text-zinc-300"><code>{code}</code></pre>
    </div>
  );
}

function VendorCard({ name, status, note }: { name: string; status: string; note: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-white">{name}</p>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${status === "live" ? "bg-green-500/15 text-emerald-300 ring-1 ring-green-500/20" : "bg-zinc-800 text-zinc-400"}`}>{status}</span>
      </div>
      <p className="mt-1 text-xs text-zinc-500">{note}</p>
    </div>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="not-prose rounded-xl border border-zinc-800 bg-zinc-900">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-3 text-left">
        <span className="text-sm font-medium text-white">{q}</span>
        <span className="ml-4 flex h-6 w-6 items-center justify-center rounded-full bg-zinc-800 text-zinc-400">{open ? "−" : "+"}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <p className="px-4 pb-4 text-sm leading-6 text-zinc-400">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------- Floating Dock (image 1 + 2) ---------------- */

function FloatingDock({ items, activeId, activeLabel }: { items: TocItem[]; activeId: string; activeLabel: string }) {
  const [open, setOpen] = useState(false);
  const { scrollYProgress } = useScroll();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const unsub = scrollYProgress.on("change", (v) => setProgress(v));
    return () => unsub();
  }, [scrollYProgress]);

  // close on scroll if open? keep open unless user closes
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setOpen(false); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const circumference = 2 * Math.PI * 11;
  const offset = circumference * (1 - progress);

  return (
    <>
      {/* backdrop */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      <div className="fixed bottom-6 left-1/2 z-50 flex w-[calc(100%-32px)] max-w-[420px] -translate-x-1/2 flex-col items-center">
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 400, damping: 28 }}
              className="mb-3 w-full overflow-hidden rounded-[24px] border border-zinc-800 bg-zinc-900 shadow-[0_16px_48px_rgba(0,0,0,0.6)]"
            >
              <div className="px-5 pt-4 pb-2">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">Table of contents</p>
              </div>

              <div className="max-h-[50vh] overflow-y-auto no-scrollbar px-2 pb-2">
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const isActive = item.id === activeId;
                    return (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        onClick={() => setOpen(false)}
                        className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm transition-colors ${
                          isActive
                            ? "bg-zinc-800 text-white font-medium shadow-sm"
                            : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
                        }`}
                      >
                        <span className={item.indent ? "pl-4" : ""}>{item.label}</span>
                        {isActive && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </a>
                    );
                  })}
                </div>
              </div>

              {/* footer inside expanded - shows current like collapsed */}
              <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-900 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
                  <span className="truncate text-sm font-medium text-white">{activeLabel}</span>
                </div>
                <div className="ml-4 flex items-center gap-3">
                  <span className="hidden text-xs text-zinc-500 sm:inline">{Math.round(progress * 100)}%</span>
                  <CircularProgress progress={progress} />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* collapsed pill - always visible, even when expanded it morphs? In image 2 expanded still shows pill integrated as footer, but we also keep pill when collapsed */}
        <motion.button
          onClick={() => setOpen(!open)}
          layout
          className="flex w-full items-center justify-between gap-3 rounded-full border border-zinc-700 bg-zinc-900/95 px-4 py-[10px] shadow-[0_8px_32px_rgba(0,0,0,0.5)] backdrop-blur-xl hover:border-zinc-600 transition-colors sm:px-5"
          whileTap={{ scale: 0.98 }}
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="h-2 w-2 shrink-0 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)]" />
            <span className="truncate text-sm font-medium text-white">{activeLabel}</span>
          </span>

          <span className="flex items-center gap-3 shrink-0">
            <span className="hidden text-xs text-zinc-400 sm:inline">
              {open ? "Close" : `${items.findIndex((i) => i.id === activeId) + 1} / ${items.length}`}
            </span>
            <span className="relative flex h-7 w-7 items-center justify-center">
              <svg width="28" height="28" viewBox="0 0 28 28" className="-rotate-90">
                <circle cx="14" cy="14" r="11" fill="none" stroke="#27272a" strokeWidth="2" />
                <motion.circle
                  cx="14"
                  cy="14"
                  r="11"
                  fill="none"
                  stroke="white"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={offset}
                  style={{ transition: "stroke-dashoffset 0.1s linear" }}
                />
              </svg>
              <span className="absolute">
                {open ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6L18 18M18 6L6 18" /></svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
                )}
              </span>
            </span>
          </span>
        </motion.button>

        {/* hint */}
        <p className="mt-2 hidden text-center text-xs text-zinc-500 sm:block">
          {open ? "Press Esc to close" : "Tap to browse sections"}
        </p>
      </div>
    </>
  );
}

function CircularProgress({ progress }: { progress: number }) {
  const circumference = 2 * Math.PI * 11;
  const offset = circumference * (1 - progress);
  return (
    <span className="relative flex h-7 w-7 items-center justify-center">
      <svg width="28" height="28" viewBox="0 0 28 28" className="-rotate-90">
        <circle cx="14" cy="14" r="11" fill="none" stroke="#27272a" strokeWidth="2" />
        <circle
          cx="14"
          cy="14"
          r="11"
          fill="none"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.15s linear" }}
        />
      </svg>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" className="absolute" strokeLinecap="round">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  );
}
