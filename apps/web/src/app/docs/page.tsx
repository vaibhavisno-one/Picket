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
  { id: "changelog-watcher", label: "Release watcher" },
  { id: "auto-fix", label: "Fix & validation" },
  { id: "supported-sdks", label: "Supported SDKs" },
  { id: "configuration", label: "Configuration" },
  { id: "self-hosting", label: "Self-hosting" },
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
    <div className="min-h-screen bg-[#120f17] text-[#f6f4f8]">
      <motion.div style={{ scaleX }} className="fixed inset-x-0 top-0 z-[60] h-0.5 origin-left bg-gradient-to-r from-[#7241b5] via-[#d6b8fc] to-[#8b5cf6]" />

      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
        <div className="flex gap-8 pt-8 pb-28 lg:pt-10">
          {/* Desktop sidebar */}
          <aside className="hidden lg:block w-[260px] shrink-0">
            <div className="sticky top-[88px] h-[calc(100vh-100px)] overflow-y-auto no-scrollbar pr-2">
              <div className="mb-6">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-widest text-[#9d95a8]">Documentation</p>
                <h2 className="px-3 mt-1 text-sm font-semibold text-white">Picket Docs</h2>
                <p className="px-3 mt-1 text-xs leading-5 text-[#9d95a8]">How Picket watches package releases and maps breaking changes to your code.</p>
              </div>

              <nav className="space-y-6">
                <div>
                  <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-[#9d95a8]">Getting started</p>
                  <div className="space-y-1">
                    {TOC.slice(0, 4).map((item) => (
                      <SidebarLink key={item.id} item={item} active={activeId === item.id} />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-[#9d95a8]">Core concepts</p>
                  <div className="space-y-1">
                    {TOC.slice(4, 7).map((item) => (
                      <SidebarLink key={item.id} item={item} active={activeId === item.id} />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-[#9d95a8]">Reference</p>
                  <div className="space-y-1">
                    {TOC.slice(7).map((item) => (
                      <SidebarLink key={item.id} item={item} active={activeId === item.id} />
                    ))}
                  </div>
                </div>
              </nav>

              <div className="mt-8 rounded-2xl border border-[#36313c] bg-[#1b1820] p-4">
                <p className="text-sm font-medium text-white">Need help?</p>
                <p className="mt-1 text-xs leading-5 text-[#bcb6c4]">Email the Picket team — we usually reply within a day.</p>
                 <a href="mailto:hello@picket.dev?subject=Picket%20support" className="btn-primary mt-3 px-3.5 py-1.5 text-xs">Contact support →</a>
              </div>
            </div>
          </aside>

          {/* Main content */}
          <main className="min-w-0 flex-1 max-w-3xl mx-auto lg:mx-0">
            {/* mobile top bar */}
            <div className="flex items-center justify-between gap-4 lg:hidden mb-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#9d95a8]">Docs</p>
                <h1 className="text-lg font-semibold text-white">Picket Documentation</h1>
              </div>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
                aria-label={mobileSidebarOpen ? "Close documentation navigation" : "Open documentation navigation"}
                aria-expanded={mobileSidebarOpen}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#36313c] bg-[#1b1820] text-[#d9d3e0]"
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
                  className="lg:hidden mb-6 rounded-2xl border border-[#36313c] bg-[#1b1820] p-4"
                >
                  <nav className="grid gap-1">
                    {TOC.map((item) => (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        onClick={() => setMobileSidebarOpen(false)}
                        className={`rounded-lg px-3 py-2 text-sm ${activeId === item.id ? "bg-[#d6b8fc] text-[#120f17] font-medium" : "text-[#bcb6c4] hover:text-white hover:bg-[#26222d]"}`}
                      >
                        {item.label}
                      </a>
                    ))}
                  </nav>
                </motion.div>
              )}
            </AnimatePresence>

            <article className="prose prose-invert max-w-none prose-zinc [--tw-prose-body:#d9d3e0] [--tw-prose-headings:#f6f4f8] [--tw-prose-links:#d6b8fc]">
              {/* Header */}
              <div className="not-prose mb-10">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#d6b8fc]/25 bg-[#d6b8fc]/10 px-3 py-1 text-xs font-medium text-[#e3d2fb]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#d6b8fc] animate-pulse-dot" />
                  Private beta · Notify-only by default
                </div>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Introduction</h1>
                <p className="mt-3 text-[15px] leading-7 text-[#bcb6c4]">
                  Picket watches the SDKs and packages your repository depends on, diffs real upstream API surfaces, maps
                  breaking changes to the call sites in your code, and delivers a validated fix to GitHub for your team to review.
                  The private beta launches with AI SDKs on a vendor-agnostic pipeline.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a href="#quick-start" className="btn-primary px-5 py-2.5 text-sm">Quick start →</a>
                  <a href="#architecture" className="btn-secondary px-5 py-2.5 text-sm">How it works</a>
                </div>
              </div>

              <Section id="introduction" title="Introduction" kicker="Why Picket?">
                <p>
                  SDKs move fast and break quietly — and that problem is not limited to AI. A minor version bumps a method
                  name, renames a parameter, moves an endpoint, or changes an auth header, and your production jobs start
                  failing at 2am while the changelog sits unread in a GitHub release tab.
                </p>
                <p>
                  Picket solves this by watching published package releases, diffing real API surfaces against your indexed
                  call sites, generating the smallest patch, and validating it before anything reaches your team.
                  New repositories start in notify-only mode: a single reviewable GitHub Issue, with auto-PR an
                  explicit opt-in.
                </p>
                <Callout type="info" title="Built for more than AI SDKs">
                  The release watcher, vendor registry, and AST code index are vendor-agnostic. The private beta launch
                  set covers OpenAI, Anthropic, and Google Gemini; additional npm and PyPI packages are added by demand.
                </Callout>
                <Callout type="tip" title="Deterministic where it counts">
                  The release diff, AST indexing, and five-check patch validator are deterministic. LLM assistance is
                  used for classification fallback, patch drafting, and an independent second opinion — never as a
                  silent auto-merge.
                </Callout>
              </Section>

              <Section id="quick-start" title="Quick start" kicker="5 minutes to first result">
                <p>
                  Request early access, install the GitHub App on a single repository that uses a supported SDK, and
                  review the first result in GitHub.
                </p>
                <Steps
                  steps={[
                    { title: "Request beta access", desc: "We approve a small first cohort by hand so every team gets setup help. Approved teams receive a /beta onboarding link." },
                    { title: "Install the GitHub App", desc: "Select repositories that use a supported SDK — OpenAI, Anthropic, or Google Gemini in the beta. No YAML or personal token is required." },
                    { title: "Review the first result", desc: "Picket indexes the selected default branch and reports an affected call site when a supported breaking change matches your code." },
                  ]}
                />
                <CodeBlock lang="bash" code={`# No config file. No CI edit.
# Picket indexes the default branch on install and on push,
# then keeps the call-site index current incrementally.`} />
              </Section>

              <Section id="architecture" title="How Picket watches" kicker="Pipeline">
                <p>The pipeline is intentionally boring and reliable — four stages, each with a clear contract:</p>
                <div className="not-prose grid gap-3 my-6">
                  {[
                    { n: "01", title: "Release watcher", desc: "Polls npm, PyPI, and GitHub Releases, extracts API surfaces from published tarballs and wheels, and classifies breaking changes with heuristics plus an LLM fallback." },
                    { n: "02", title: "Code location index", desc: "ts-morph and Python AST adapters index SDK call sites into Postgres. Push rescans are incremental via compareCommits; full rescans only run when a manifest changes." },
                    { n: "03", title: "Fix generator + validator", desc: "Language adapters rewrite affected call sites. Five checks — apply, syntax, safety, tests, and an independent second model opinion — validate every patch." },
                    { n: "04", title: "Delivery engine", desc: "Delivers a reviewable GitHub Issue in notify-only mode, or opens a PR when auto-PR is explicitly enabled. Validation failures downgrade to notify-only." },
                  ].map((s) => (
                    <div key={s.n} className="flex gap-4 rounded-xl border border-[#36313c] bg-[#1b1820] p-4">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#d6b8fc]/15 text-xs font-bold text-[#d6b8fc] ring-1 ring-[#d6b8fc]/25">{s.n}</span>
                      <div>
                        <p className="text-sm font-semibold text-white">{s.title}</p>
                        <p className="text-sm leading-6 text-[#bcb6c4]">{s.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <Callout type="tip" title="Deterministic where it counts">
                  Release diffing, AST indexing, and validator checks are deterministic. LLM assistance is used for
                  classification fallback, patch drafting, and an independent second opinion — never as a silent auto-merge.
                </Callout>
              </Section>

              <Section id="installation" title="Installation" kicker="GitHub App">
                <p>Picket is distributed as a GitHub App to avoid token handling.</p>
                <h3>Permissions</h3>
                <ul>
                  <li><strong className="text-[#ece8f1]">Contents: read</strong> — to read your SDK usage</li>
                  <li><strong className="text-[#ece8f1]">Issues: write</strong> — to deliver notify-only reports</li>
                  <li><strong className="text-[#ece8f1]">Pull requests: write</strong> — only used once your team opts into auto-PR</li>
                </ul>
                <CodeBlock lang="bash" code={`# Self-hosted quick start (Postgres + GitHub App)
docker compose up -d postgres
npm install
npm run db:generate
npm run db:push
npm run dev:github-app`} />
              </Section>

              <Section id="changelog-watcher" title="Release watcher" kicker="Signature diffs">
                <p>We don&apos;t trust release notes. The watcher polls:</p>
                <ul>
                  <li>npm and PyPI for new package versions of configured SDKs</li>
                  <li>GitHub Releases for configured SDK repositories</li>
                  <li>HMAC-signed vendor webhooks for changes pushed directly to Picket</li>
                </ul>
                <p>
                  Each release&apos;s API surface is extracted from the published tarball or wheel and diffed against the
                  previous release. Changes are classified as <code>breaking</code>, <code>minor</code>, or{" "}
                  <code>deprecation_notice</code> using heuristics plus an LLM fallback, and every decision is audit-logged.
                  Only breaks that intersect your indexed call sites surface in your repository.
                </p>
                <div className="not-prose rounded-xl border border-[#36313c] bg-[#1b1820] p-4">
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#9d95a8]">Example break record</p>
                  <CodeBlock lang="json" code={`{
  "vendor": "openai",
  "package": "openai",
  "version": "6.29.0",
  "kind": "breaking",
  "symbol": "chat.completions.create",
  "change": "parameter renamed: model -> model_name",
  "confidence": 0.94
}`} />
                </div>
              </Section>

              <Section id="auto-fix" title="Fix generation & validation" kicker="The payoff">
                <p>When a break matches your code, Picket:</p>
                <ol>
                  <li>Maps the changed symbol to indexed call sites with ts-morph or Python AST adapters</li>
                  <li>Rewrites only the affected call sites, preserving comments and surrounding formatting</li>
                  <li>Runs five validator checks: patch applies cleanly, syntax parses, diff stays scoped, existing tests are detected, and an independent second model opinion</li>
                  <li>Delivers a validated diff — a reviewable Issue by default, or an opt-in PR when auto-PR is enabled</li>
                </ol>
                <div className="not-prose rounded-xl border border-[#36313c] bg-[#151219] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-[#36313c] px-4 py-2">
                    <span className="text-xs text-[#9d95a8]">Proposed patch preview</span>
                    <span className="rounded-full bg-[#7ee2b8]/15 px-2 py-0.5 text-xs font-semibold text-[#9be8c7] ring-1 ring-[#7ee2b8]/20">● Validated</span>
                  </div>
                  <div className="p-4 font-mono text-xs leading-6">
                    <div className="text-[#9d95a8]">fix(sdk): migrate openai chat.completions model → model_name</div>
                    <div className="mt-2 text-[#ffb3be] bg-[#ff8a9a]/10 px-2">-   model=model,</div>
                    <div className="text-[#8fe3c0] bg-[#7ee2b8]/10 px-2">+   model_name=model,</div>
                    <div className="mt-2 text-[#9d95a8]">✓ 5 / 5 checks passed · second opinion attached · human review required</div>
                  </div>
                </div>
              </Section>

              <Section id="supported-sdks" title="Supported SDKs" kicker="Vendors">
                <p>
                  The private beta launches with these three SDKs on a vendor-agnostic pipeline. Each vendor is a registry
                  entry with package names, repository URL, and npm / PyPI / GitHub release sources — so support extends
                  to other packages without rearchitecting the watcher.
                </p>
                <div className="not-prose grid gap-3 sm:grid-cols-2">
                  <VendorCard name="OpenAI" status="live" note="openai on npm & PyPI · TS/JS + Python" />
                  <VendorCard name="Anthropic" status="live" note="@anthropic-ai/sdk (npm) · anthropic (PyPI)" />
                  <VendorCard name="Google Gemini" status="live" note="@google/generative-ai · google-generativeai" />
                  <VendorCard name="Other npm / PyPI SDKs" status="on request" note="Mistral, Stripe, Pydantic and others prioritized by beta demand" />
                </div>
                <Callout type="tip" title="Need a package that is not listed?">
                  Tell us which SDK or package keeps breaking your build in the beta request form. It counts directly
                  toward what the registry supports next.
                </Callout>
              </Section>

              <Section id="configuration" title="Configuration" kicker="Optional">
                <p>
                  Picket works with zero config. Delivery starts in notify-only mode on every repository, and auto-PR
                  is enabled per repository only after your team opts in. Ask us in the beta if you need custom ignore
                  paths for a monorepo.
                </p>
                <Callout type="info" title="Notify-only by default">
                  Validation failures automatically downgrade a requested PR to a notify-only Issue, so a broken patch
                  never lands as a pull request.
                </Callout>
              </Section>

              <Section id="self-hosting" title="Self-hosting" kicker="For teams that need control">
                <p>Run the GitHub App yourself when your organization needs its own deployment boundary. The application uses Postgres for durable state and receives GitHub events through the configured webhook URL.</p>
                <CodeBlock lang="bash" code={`docker compose up -d postgres\nnpm install\nnpm run db:generate\nnpm run db:push\nnpm run dev:github-app`} />
                <p>Copy <code>.env.example</code> from the GitHub App package, add your GitHub App credentials and <code>DATABASE_URL</code>, then expose the webhook endpoint through your preferred HTTPS tunnel or deployment.</p>
              </Section>

              <Section id="faq" title="FAQ & Troubleshooting" kicker="Help">
                 <Faq q="Will Picket spam me with PRs?" a="No. New repositories start in notify-only mode, so Picket opens a reviewable GitHub Issue instead of a PR. Auto-PR is opt-in per repository after your team has reviewed a real result." />
                 <Faq q="What does Picket need access to?" a="The GitHub App requests repository metadata, source contents, issues, and (only if you enable auto-PR) pull requests so it can find usage and deliver a reviewable change. Access is scoped to the repositories you select." />
                 <Faq q="What if the fix is wrong?" a="Treat every result as a proposed change: review the diff and run your normal checks before merging. You can close an Issue or pull request without changing your default branch." />
                 <Faq q="Why did I not get a result?" a="Confirm that the repository is selected, the SDK is on the supported list, the code is on the default branch, and the dependency or call site was indexed. Ask us to add the package if it is not in the registry yet." />
              </Section>

              <div className="not-prose mt-12 flex flex-wrap gap-3 border-t border-[#36313c] pt-8">
                <Link href="/" className="btn-primary px-5 py-2.5 text-sm">Back to home →</Link>
                <Link href="/blogs" className="btn-secondary px-5 py-2.5 text-sm">Read blog</Link>
              </div>
            </article>
          </main>

          {/* Right sticky mini meta - desktop xl */}
          <aside className="hidden xl:block w-[220px] shrink-0">
            <div className="sticky top-[88px] space-y-4">
              <div className="rounded-2xl border border-[#36313c] bg-[#1b1820] p-4">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#9d95a8]">On this page</p>
                <div className="mt-3 space-y-1">
                  {TOC.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      className={`block rounded-lg px-2.5 py-1.5 text-sm transition-colors ${activeId === item.id ? "bg-[#26222d] text-white font-medium" : "text-[#9d95a8] hover:text-[#d9d3e0]"}`}
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-[#36313c] bg-[#1b1820] p-4">
                <p className="text-sm font-medium text-white">Need another SDK?</p>
                <p className="mt-1 text-xs leading-5 text-[#9d95a8]">Tell us which package keeps breaking your build.</p>
                <Link href="/#enquire" className="mt-3 inline-flex text-xs font-semibold text-[#d6b8fc] hover:text-white">Request an SDK →</Link>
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
      className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${active ? "bg-[#26222d] text-white font-medium" : "text-[#bcb6c4] hover:bg-[#1b1820] hover:text-[#ece8f1]"}`}
    >
      <span className={item.indent ? "pl-4" : ""}>{item.label}</span>
      {active && <span className="h-1.5 w-1.5 rounded-full bg-[#d6b8fc]" />}
    </a>
  );
}

function Section({ id, title, kicker, children }: { id: string; title: string; kicker?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-[#2b2634] pt-10 mt-10 first:mt-0 first:border-t-0 first:pt-0">
      {kicker && <p className="text-xs font-semibold uppercase tracking-widest text-[#d6b8fc]">{kicker}</p>}
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">{title}</h2>
      <div className="mt-4 space-y-4 text-[15px] leading-7 text-[#d9d3e0] [&_code]:rounded [&_code]:bg-[#1b1820] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_code]:text-[#ece8f1] [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6">{children}</div>
    </section>
  );
}

function Callout({ type, title, children }: { type: "info" | "tip"; title: string; children: React.ReactNode }) {
  return (
    <div className={`not-prose rounded-xl border px-4 py-3 ${type === "info" ? "border-[#8aa8ff]/20 bg-[#8aa8ff]/10 text-[#cdd9ff]" : "border-[#d6b8fc]/25 bg-[#d6b8fc]/10 text-[#e3d2fb]"}`}>
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-sm leading-6 opacity-80">{children}</p>
    </div>
  );
}

function Steps({ steps }: { steps: { title: string; desc: string }[] }) {
  return (
    <div className="not-prose space-y-3">
      {steps.map((s, i) => (
        <div key={i} className="flex gap-3 rounded-xl border border-[#36313c] bg-[#1b1820] p-4">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#26222d] text-xs font-bold text-[#d9d3e0]">{i + 1}</span>
          <div>
            <p className="text-sm font-medium text-white">{s.title}</p>
            <p className="text-sm text-[#bcb6c4]">{s.desc}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="not-prose relative overflow-hidden rounded-xl border border-[#36313c] bg-[#151219]">
      <div className="flex items-center justify-between border-b border-[#36313c] px-4 py-2">
        <span className="text-xs font-mono text-[#9d95a8]">{lang}</span>
        <button
          type="button"
          onClick={async () => { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          aria-label={copied ? "Copied to clipboard" : `Copy ${lang} code`}
          className="rounded-full bg-[#26222d] px-2.5 py-1 text-xs font-medium text-[#d9d3e0] hover:bg-[#3a3445]"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-sm leading-6 text-[#d9d3e0]"><code>{code}</code></pre>
    </div>
  );
}

function VendorCard({ name, status, note }: { name: string; status: string; note: string }) {
  return (
    <div className="rounded-xl border border-[#36313c] bg-[#1b1820] p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-white">{name}</p>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${status === "live" ? "bg-[#7ee2b8]/15 text-[#9be8c7] ring-1 ring-[#7ee2b8]/20" : "bg-[#26222d] text-[#bcb6c4]"}`}>{status}</span>
      </div>
      <p className="mt-1 text-xs text-[#9d95a8]">{note}</p>
    </div>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="not-prose rounded-xl border border-[#36313c] bg-[#1b1820]">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-3 text-left">
        <span className="text-sm font-medium text-white">{q}</span>
        <span className="ml-4 flex h-6 w-6 items-center justify-center rounded-full bg-[#26222d] text-[#bcb6c4]">{open ? "−" : "+"}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <p className="px-4 pb-4 text-sm leading-6 text-[#bcb6c4]">{a}</p>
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
            className="fixed inset-0 z-40 bg-[#120f17]/40 backdrop-blur-[2px]"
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
              className="mb-3 w-full overflow-hidden rounded-[24px] border border-[#36313c] bg-[#1b1820] shadow-[0_16px_48px_rgba(0,0,0,0.6)]"
            >
              <div className="px-5 pt-4 pb-2">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#9d95a8]">Table of contents</p>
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
                            ? "bg-[#26222d] text-white font-medium shadow-sm"
                            : "text-[#bcb6c4] hover:bg-[#26222d]/60 hover:text-[#ece8f1]"
                        }`}
                      >
                        <span className={item.indent ? "pl-4" : ""}>{item.label}</span>
                        {isActive && <span className="h-1.5 w-1.5 rounded-full bg-[#d6b8fc]" />}
                      </a>
                    );
                  })}
                </div>
              </div>

              {/* footer inside expanded - shows current like collapsed */}
              <div className="flex items-center justify-between border-t border-[#36313c] bg-[#1b1820] px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#d6b8fc]" />
                  <span className="truncate text-sm font-medium text-white">{activeLabel}</span>
                </div>
                <div className="ml-4 flex items-center gap-3">
                  <span className="hidden text-xs text-[#9d95a8] sm:inline">{Math.round(progress * 100)}%</span>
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
          className="flex w-full items-center justify-between gap-3 rounded-full border border-[#4b4159] bg-[#1b1820]/95 px-4 py-[10px] shadow-[0_8px_32px_rgba(0,0,0,0.5)] backdrop-blur-xl hover:border-[#d6b8fc]/40 transition-colors sm:px-5"
          whileTap={{ scale: 0.98 }}
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#d6b8fc] shadow-[0_0_8px_rgba(255,255,255,0.6)]" />
            <span className="truncate text-sm font-medium text-white">{activeLabel}</span>
          </span>

          <span className="flex items-center gap-3 shrink-0">
            <span className="hidden text-xs text-[#bcb6c4] sm:inline">
              {open ? "Close" : `${items.findIndex((i) => i.id === activeId) + 1} / ${items.length}`}
            </span>
            <span className="relative flex h-7 w-7 items-center justify-center">
              <svg width="28" height="28" viewBox="0 0 28 28" className="-rotate-90">
                <circle cx="14" cy="14" r="11" fill="none" stroke="#36313c" strokeWidth="2" />
                <motion.circle
                  cx="14"
                  cy="14"
                  r="11"
                  fill="none"
                  stroke="#d6b8fc"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={offset}
                  style={{ transition: "stroke-dashoffset 0.1s linear" }}
                />
              </svg>
              <span className="absolute">
                {open ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#d6b8fc" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6L18 18M18 6L6 18" /></svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#d6b8fc" strokeWidth="2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
                )}
              </span>
            </span>
          </span>
        </motion.button>

        {/* hint */}
        <p className="mt-2 hidden text-center text-xs text-[#9d95a8] sm:block">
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
        <circle cx="14" cy="14" r="11" fill="none" stroke="#36313c" strokeWidth="2" />
        <circle
          cx="14"
          cy="14"
          r="11"
          fill="none"
          stroke="#d6b8fc"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.15s linear" }}
        />
      </svg>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#d6b8fc" strokeWidth="2" className="absolute" strokeLinecap="round">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  );
}
