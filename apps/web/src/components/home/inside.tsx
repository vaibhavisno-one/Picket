"use client";

import Link from "next/link";
import { ArrowRight, CheckIcon } from "@/components/icons";
import { Reveal } from "@/components/reveal";
import type { ReactNode } from "react";

export function InsidePicket() {
  return (
    <section id="inside" className="relative mx-auto w-full max-w-[1180px] px-5 py-16 sm:px-8 sm:py-24">
      <Reveal className="mx-auto max-w-[720px] text-center">
        <p className="eyebrow">The pipeline</p>
        <h2 className="mt-3 text-[clamp(32px,4.2vw,58px)] font-[580] tracking-[-0.045em] text-white">Inside Picket</h2>
        <p className="mx-auto mt-4 max-w-[54ch] text-balance text-[15.5px] leading-[1.65] text-[#bcb6c4] sm:text-[17px]">
          Four quiet stages run between an upstream SDK shipping a release and your team seeing a change worth reviewing.
        </p>
      </Reveal>

      <div className="relative mt-14 grid gap-16 sm:mt-20 sm:gap-24 lg:gap-28">
        <Chapter
          number="01"
          kicker="Watcher & release diffing"
          title="It diffs what vendors actually shipped."
          href="/docs#changelog-watcher"
          linkLabel="Read the watcher docs"
          copy="A background cron polls npm, PyPI, and GitHub Releases for configured SDKs, extracts API surfaces from the published tarballs and wheels, and compares signatures. Breaking changes are classified with heuristics plus an LLM fallback, while vendors can also push HMAC-signed notifications."
          visual={<WatchVisual />}
        />
        <Chapter
          number="02"
          kicker="AST code index"
          title="It knows exactly where your code calls the SDK."
          flip
          href="/docs#architecture"
          linkLabel="See how indexing works"
          copy="On install and on every push, ts-morph and Python AST adapters index every SDK call site into Postgres. Push rescans are incremental through compareCommits; a full rescan only runs when a manifest changes, so big repositories stay fast."
          visual={<MapVisual />}
        />
        <Chapter
          number="03"
          kicker="Language adapters"
          title="One change, patched in your language."
          href="/docs#auto-fix"
          linkLabel="Explore fix generation"
          copy="The same vendor change maps and rewrites across Python and TypeScript/JavaScript. Language-native adapters update each affected call site while preserving your imports, formatting, and surrounding style."
          visual={<FixVisual />}
        />
        <Chapter
          number="04"
          kicker="Delivery engine"
          title="Quiet in GitHub. Loud when it matters."
          flip
          href="/docs#installation"
          linkLabel="Read delivery docs"
          copy="Notify-only is the default: one reviewable GitHub Issue with the evidence, affected files, and proposed patch. Teams can opt into auto-PR once they are ready, and idempotency keys keep repeated events from duplicating deliveries. Nothing merges without a human."
          visual={<DeliverVisual />}
        />
      </div>
    </section>
  );
}

function Chapter({
  number,
  kicker,
  title,
  copy,
  href,
  linkLabel,
  visual,
  flip = false,
}: {
  number: string;
  kicker: string;
  title: string;
  copy: string;
  href: string;
  linkLabel: string;
  visual: ReactNode;
  flip?: boolean;
}) {
  return (
    <article className="relative grid items-center gap-7 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
      <Reveal className={flip ? "lg:order-2" : ""}>
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#d6b8fc]">
          {number} — {kicker}
        </p>
        <h3 className="mt-3 max-w-[15ch] text-balance text-[clamp(28px,3.3vw,46px)] font-[540] leading-[1.12] tracking-[-0.02em] text-white">
          {title}
        </h3>
        <p className="mt-4 max-w-[44ch] text-[15.5px] leading-[1.65] text-[#bcb6c4]">{copy}</p>
        <Link
          href={href}
          className="group mt-5 inline-flex items-center gap-2 text-[14px] font-semibold text-[#d6b8fc] transition-colors hover:text-white"
        >
          {linkLabel}
          <ArrowRight className="transition-transform duration-200 group-hover:translate-x-1" />
        </Link>
      </Reveal>
      <Reveal delay={0.12} className={flip ? "lg:order-1" : ""}>
        <div className="relative">
          <div className="pointer-events-none absolute -inset-8 -z-10 rounded-[40px] bg-[radial-gradient(ellipse_at_center,rgba(114,65,181,0.22),transparent_68%)] blur-2xl" />
          {visual}
        </div>
      </Reveal>
    </article>
  );
}

/* ---------------- visuals ---------------- */

function Screen({
  title,
  right,
  children,
  footer,
}: {
  title: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-[18px] border border-[#f6eaff]/[0.12] bg-[#151219] shadow-[0_0_0_1px_rgba(0,0,0,0.5),0_32px_70px_-36px_rgba(0,0,0,0.95),0_0_50px_-30px_rgba(114,65,181,0.35)]">
      <div className="flex items-center justify-between gap-3 border-b border-[#36313c] bg-[#17141c] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">{title}</div>
        {right}
      </div>
      {children}
      {footer && <div className="border-t border-[#36313c] bg-[#131019] px-4 py-3">{footer}</div>}
    </div>
  );
}

function WatchVisual() {
  return (
    <Screen
      title={
        <>
          <span className="h-2 w-2 rounded-full bg-[#d6b8fc] animate-pulse-dot" />
          <span className="font-mono text-[11.5px] text-[#e6e1ee]">sdks-watch</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8d8599]">release stream</span>
        </>
      }
      right={<span className="rounded-full border border-[#d6b8fc]/25 bg-[#d6b8fc]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#d6b8fc]">polling · 15 min</span>}
    >
      <div className="grid sm:grid-cols-[150px_1fr]">
        <div className="border-b border-[#2b2634] p-3 sm:border-b-0 sm:border-r">
          <p className="px-1 pb-2 font-mono text-[9.5px] uppercase tracking-[0.16em] text-[#6f6879]">sources</p>
          <div className="flex flex-wrap gap-1.5 sm:flex-col">
            {["npm", "PyPI", "GitHub Releases", "Vendor webhook"].map((s, i) => (
              <span
                key={s}
                className={`rounded-lg px-2.5 py-1.5 font-mono text-[10.5px] ${
                  i === 1 ? "bg-[#241d31] text-[#e3d2fb] ring-1 ring-[#d6b8fc]/25" : "text-[#9d95a8]"
                }`}
              >
                {s}
              </span>
            ))}
          </div>
        </div>
        <div className="space-y-2.5 p-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#302a3a] bg-[#1a1621] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="truncate font-mono text-[11.5px] text-[#d4cedd]">anthropic-sdk 0.42.1</p>
              <p className="text-[10.5px] text-[#8d8599]">minor release · no API break</p>
            </div>
            <span className="rounded-full bg-[#26222d] px-2 py-0.5 font-mono text-[9.5px] text-[#8d8599]">ignored</span>
          </div>
          <div className="rounded-xl border border-[#d6b8fc]/30 bg-[#201a2b] px-3.5 py-3 shadow-[0_16px_40px_-24px_rgba(214,184,252,0.4)]">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[11.5px] text-white">openai-python 6.29.0</p>
              <span className="rounded-full border border-[#ff8a9a]/25 bg-[#ff8a9a]/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#ffb3be]">breaking</span>
            </div>
            <div className="mt-2.5 space-y-0.5 rounded-lg bg-[#0f0d15] px-3 py-2 font-mono text-[11px] leading-5">
              <p className="text-[#8d8599]">chat.completions.create</p>
              <p className="text-[#ff9eaa]">− model: string</p>
              <p className="text-[#8fe3c0]">+ model_name: string</p>
            </div>
            <p className="mt-2 font-mono text-[9.5px] text-[#9d95a8]">confidence 0.94 · heuristic + LLM fallback · audit logged</p>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#302a3a] bg-[#17141c] px-3.5 py-2.5">
            <p className="truncate font-mono text-[11.5px] text-[#9d95a8]">HMAC vendor webhook · POST /vendor/webhook</p>
            <span className="font-mono text-[9.5px] text-[#8fe3c0]">signature ok</span>
          </div>
        </div>
      </div>
    </Screen>
  );
}

function MapVisual() {
  const code = [
    { n: 40, text: "const client = new OpenAI();", tone: "muted" },
    { n: 41, text: "export async function reply(prompt: string) {", tone: "muted" },
    { n: 42, text: "client.chat.completions.create({ model, messages });", tone: "hit" },
    { n: 43, text: "}", tone: "muted" },
  ];
  return (
    <Screen
      title={
        <>
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#26222d] font-mono text-[9px] text-[#d6b8fc]">ts</span>
          <span className="font-mono text-[11.5px] text-[#e6e1ee]">src/ai/chat.ts</span>
          <span className="font-mono text-[10px] text-[#8d8599]">default branch</span>
        </>
      }
      right={<span className="font-mono text-[10px] text-[#8d8599]">indexed</span>}
    >
      <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-12 animate-scanline bg-gradient-to-b from-transparent via-[#d6b8fc]/[0.12] to-transparent border-b border-[#d6b8fc]/25" />
        <div className="space-y-1 p-3 font-mono text-[11.5px] leading-6 sm:p-4">
          {code.map((l) => (
            <div
              key={l.n}
              className={`flex gap-4 rounded-lg px-2.5 ${
                l.tone === "hit"
                  ? "border border-[#d6b8fc]/30 bg-[#d6b8fc]/[0.08] text-[#f0e6ff]"
                  : "text-[#8d8599]"
              }`}
            >
              <span className="w-5 flex-none text-right text-[#5f5868]">{l.n}</span>
              <span className="truncate">{l.text}</span>
              {l.tone === "hit" && (
                <span className="ml-auto hidden flex-none rounded-full bg-[#d6b8fc] px-2 py-0 text-[9.5px] font-semibold text-[#120f17] sm:inline">
                  call site
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-2 border-t border-[#36313c] p-3 sm:grid-cols-2 sm:p-4">
        {[
          { file: "app/llm/router.py", line: ":17", lang: "py" },
          { file: "services/support.py", line: ":83", lang: "py" },
        ].map((f) => (
          <div key={f.file} className="flex items-center justify-between gap-2 rounded-xl border border-[#302a3a] bg-[#17141c] px-3 py-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex h-4.5 w-4.5 flex-none items-center justify-center rounded bg-[#26222d] font-mono text-[8.5px] uppercase text-[#d6b8fc]">
                {f.lang}
              </span>
              <span className="truncate font-mono text-[10.5px] text-[#d4cedd]">{f.file}</span>
            </span>
            <span className="font-mono text-[10px] text-[#8d8599]">{f.line}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#36313c] bg-[#131019] px-4 py-2.5 font-mono text-[10px] text-[#8d8599]">
        <span>
          <span className="text-[#8fe3c0]">3</span> call sites indexed · 147 files skipped
        </span>
        <span>incremental via compareCommits</span>
      </div>
    </Screen>
  );
}

function FixVisual() {
  return (
    <Screen
      title={
        <>
          <span className="h-2 w-2 rounded-full bg-[#d6b8fc]" />
          <span className="font-mono text-[11.5px] text-[#e6e1ee]">language adapters</span>
          <span className="font-mono text-[10px] text-[#8d8599]">same change · two ecosystems</span>
        </>
      }
      right={<span className="rounded-full border border-[#7ee2b8]/25 bg-[#7ee2b8]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#9be8c7]">AST-native</span>}
    >
      <div className="grid gap-3 p-3.5 sm:grid-cols-2 sm:p-4">
        <div className="overflow-hidden rounded-xl border border-[#302a3a] bg-[#17141c]">
          <div className="flex items-center justify-between border-b border-[#2b2634] px-3 py-2">
            <span className="font-mono text-[10.5px] text-[#d4cedd]">app/llm/router.py</span>
            <span className="rounded bg-[#26222d] px-1.5 py-0.5 font-mono text-[9px] text-[#d6b8fc]">py</span>
          </div>
          <div className="space-y-1 p-3 font-mono text-[10.5px] leading-5">
            <p className="text-[#8d8599]">client.chat.completions.create(</p>
            <p className="rounded bg-[#ff8a9a]/10 px-1.5 text-[#ff9eaa]">−   model=model,</p>
            <p className="rounded bg-[#7ee2b8]/10 px-1.5 text-[#8fe3c0]">+   model_name=model,</p>
            <p className="text-[#8d8599]">    messages=messages,</p>
            <p className="text-[#8d8599]">)</p>
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-[#302a3a] bg-[#17141c]">
          <div className="flex items-center justify-between border-b border-[#2b2634] px-3 py-2">
            <span className="font-mono text-[10.5px] text-[#d4cedd]">src/ai/chat.ts</span>
            <span className="rounded bg-[#26222d] px-1.5 py-0.5 font-mono text-[9px] text-[#d6b8fc]">ts</span>
          </div>
          <div className="space-y-1 p-3 font-mono text-[10.5px] leading-5">
            <p className="text-[#8d8599]">client.chat.completions.create({"{"}</p>
            <p className="rounded bg-[#ff8a9a]/10 px-1.5 text-[#ff9eaa]">−   model: model,</p>
            <p className="rounded bg-[#7ee2b8]/10 px-1.5 text-[#8fe3c0]">+   model_name: model,</p>
            <p className="text-[#8d8599]">    messages,</p>
            <p className="text-[#8d8599]">{"}"});</p>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#36313c] bg-[#131019] px-4 py-3 text-[11px] text-[#9d95a8]">
        <span className="flex items-center gap-1.5 text-[#d4cedd]">
          <CheckIcon className="text-[#8fe3c0]" /> formatting preserved
        </span>
        <span className="flex items-center gap-1.5 text-[#d4cedd]">
          <CheckIcon className="text-[#8fe3c0]" /> imports untouched
        </span>
        <span className="flex items-center gap-1.5 text-[#d4cedd]">
          <CheckIcon className="text-[#8fe3c0]" /> minimal diff
        </span>
      </div>
    </Screen>
  );
}

function DeliverVisual() {
  return (
    <div className="relative pb-4 sm:pb-28">
      <Screen
        title={
          <>
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#7ee2b8]/15 text-[10px] font-bold text-[#8fe3c0]">!</span>
            <span className="font-mono text-[11.5px] text-[#e6e1ee]">Issue #482</span>
            <span className="font-mono text-[10px] text-[#8d8599]">openai 6.29.0 impact</span>
          </>
        }
        right={
          <span className="flex items-center gap-1.5 rounded-full bg-[#7ee2b8]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#9be8c7] ring-1 ring-[#7ee2b8]/20">
            <span className="h-1.5 w-1.5 rounded-full bg-[#7ee2b8]" /> Open
          </span>
        }
      >
        <div className="p-4">
          <p className="text-[13px] font-semibold leading-[1.4] text-white">
            openai 6.29.0 renames <span className="font-mono text-[12px] text-[#d6b8fc]">model</span> →{" "}
            <span className="font-mono text-[12px] text-[#d6b8fc]">model_name</span> in chat.completions.create
          </p>
          <p className="mt-1.5 text-[11.5px] leading-5 text-[#9d95a8]">
            3 call sites in 3 files · proposed patch attached and validated · review before changing your default branch.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {["picket", "notify-only", "0.94 confidence"].map((tag) => (
              <span key={tag} className="rounded-full border border-[#f6eaff]/10 bg-[#26222d] px-2.5 py-0.5 font-mono text-[9.5px] text-[#bcb6c4]">
                {tag}
              </span>
            ))}
          </div>
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#302a3a] bg-[#17141c] px-3 py-2.5 text-[11px]">
            <span className="text-[#9d95a8]">Proposed patch · 2 files · +4 −4</span>
            <span className="rounded-full bg-[#f6f4f8] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#120f17]">Review patch</span>
          </div>
        </div>
        <div className="border-t border-[#36313c] bg-[#131019] px-4 py-2.5 font-mono text-[10px] text-[#8d8599]">
          notify-only default · no auto-merge · idempotent delivery
        </div>
      </Screen>

      <div className="animate-float-soft absolute bottom-2 right-2 hidden w-[252px] rounded-2xl border border-[#d6b8fc]/30 bg-[#221b2d]/95 p-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9),0_24px_50px_-30px_rgba(214,184,252,0.4)] backdrop-blur sm:block">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#d6b8fc]">opt-in · auto-PR</span>
          <span className="font-mono text-[10px] text-[#9be8c7]">#482</span>
        </div>
        <p className="mt-1.5 text-[11.5px] leading-[1.5] text-[#d4cedd]">Pull request opened after your team enables auto-PR for the repo.</p>
      </div>
    </div>
  );
}
