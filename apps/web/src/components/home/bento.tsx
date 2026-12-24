"use client";

import { motion } from "framer-motion";
import { CheckIcon } from "@/components/icons";
import { EASE, Reveal } from "@/components/reveal";
import type { ReactNode } from "react";

export function FeatureBento() {
  return (
    <section className="relative mx-auto w-full max-w-[1180px] px-5 pb-8 pt-6 sm:px-8 sm:pb-12 sm:pt-10">
      <Reveal className="mx-auto max-w-[720px] text-center">
        <p className="eyebrow">Built to be trusted</p>
        <h2 className="mt-3 text-[clamp(30px,4vw,56px)] font-[580] tracking-[-0.045em] text-white">
          Small details. Quiet reliability.
        </h2>
        <p className="mx-auto mt-4 max-w-[54ch] text-balance text-[15.5px] leading-[1.65] text-[#bcb6c4]">
          Picket is deliberately boring where it matters: ground truth, human review, and deterministic checks.
        </p>
      </Reveal>

      <div className="mt-10 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-12">
        <FeatureCard
          className="lg:col-span-5"
          delay={0}
          art={<SignatureArt />}
          title="Ground truth, not release notes."
          desc="Picket compares actual package signatures — not summaries. A breaking change only surfaces when it intersects code you ship."
        />
        <FeatureCard
          className="lg:col-span-3"
          delay={0.05}
          art={<TwoPassArt />}
          title="Two passes."
          desc="One agent drafts the patch. An independent second agent checks it before you ever see it."
        />
        <FeatureCard
          className="lg:col-span-4"
          delay={0.1}
          art={<NotifyArt />}
          title="Notify-only by default."
          desc="Every new repository starts with reviewable Issues. Auto-PR is an explicit opt-in after your first real result."
        />
        <FeatureCard
          className="lg:col-span-4"
          delay={0}
          art={<ParityArt />}
          title="Python + TS/JS parity."
          desc="The same change maps and patches across both ecosystems with language-native AST adapters."
        />
        <FeatureCard
          className="lg:col-span-5"
          delay={0.05}
          art={<IncrementalArt />}
          title="Incremental by default."
          desc="Pushes rescan only what changed through compareCommits. A full re-index waits for a manifest change, so big repos stay fast."
        />
        <FeatureCard
          className="lg:col-span-3"
          delay={0.1}
          art={<AuditArt />}
          title="Signed, logged, observable."
          desc="HMAC-signed vendor webhooks, structured audit events, metrics, and multi-stage Docker deploys."
        />
      </div>
    </section>
  );
}

function FeatureCard({
  className,
  delay,
  art,
  title,
  desc,
}: {
  className: string;
  delay: number;
  art: ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <Reveal delay={delay} className={className}>
      <motion.div
        whileHover={{ y: -4 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="group flex h-full flex-col rounded-[18px] border border-[#36313c] bg-[#1b1820] p-[5px] transition-colors duration-300 hover:border-[#4b4159]"
      >
        {art}
        <div className="px-4 pb-4 pt-4">
          <h3 className="text-[17px] font-semibold tracking-[-0.027em] text-white">{title}</h3>
          <p className="mt-1.5 max-w-[55ch] text-sm leading-[1.55] text-[#bcb6c4]">{desc}</p>
        </div>
      </motion.div>
    </Reveal>
  );
}

function ArtShell({ children, tint }: { children: ReactNode; tint: string }) {
  return (
    <div className={`relative isolate flex h-[220px] items-center justify-center overflow-hidden rounded-[13px] p-5 ${tint}`}>
      <div className="pointer-events-none absolute inset-0 opacity-[0.16] bg-[repeating-linear-gradient(120deg,transparent_0_3px,rgba(128,119,142,0.25)_3px_4px)]" />
      {children}
    </div>
  );
}

function SignatureArt() {
  return (
    <ArtShell tint="bg-[radial-gradient(ellipse_at_50%_20%,#32263f,#211b29_75%)]">
      <div className="relative w-full max-w-[270px]">
        <div className="rounded-xl border border-[#f6eaff]/10 bg-[#17141c]/90 px-4 py-3 font-mono text-[11.5px] shadow-[0_16px_40px_-20px_rgba(0,0,0,0.9)]">
          <div className="flex items-center justify-between">
            <span className="text-[#9d95a8]">chat.completions.create</span>
            <span className="rounded-full bg-[#26222d] px-2 py-0.5 text-[9px] text-[#8d8599]">v6.28</span>
          </div>
          <p className="mt-2 text-[#ff9eaa] line-through decoration-[#ff8a9a]/60">model: string</p>
        </div>
        <div className="my-1.5 flex justify-center">
          <svg width="16" height="18" viewBox="0 0 16 18" fill="none" aria-hidden>
            <path d="M8 1v14m0 0-5-5m5 5 5-5" stroke="#d6b8fc" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="animate-float-soft rounded-xl border border-[#d6b8fc]/35 bg-[#241d31] px-4 py-3 font-mono text-[11.5px] shadow-[0_20px_50px_-22px_rgba(214,184,252,0.5)]">
          <div className="flex items-center justify-between">
            <span className="text-[#d4cedd]">chat.completions.create</span>
            <span className="rounded-full bg-[#d6b8fc]/15 px-2 py-0.5 text-[9px] text-[#d6b8fc]">v6.29</span>
          </div>
          <p className="mt-2 text-[#8fe3c0]">model_name: string</p>
        </div>
        <span className="absolute -right-2 -top-3 rotate-3 rounded-full border border-[#ff8a9a]/25 bg-[#2a1a22] px-2.5 py-1 font-mono text-[9.5px] font-semibold text-[#ffb3be]">
          breaking
        </span>
      </div>
    </ArtShell>
  );
}

function TwoPassArt() {
  return (
    <ArtShell tint="bg-[radial-gradient(ellipse_at_50%_45%,#3f2d52,#221a2d_75%)]">
      <div className="relative flex h-[150px] w-[190px] items-center justify-center">
        <div className="animate-turn-slow absolute h-[148px] w-[148px] rounded-full border border-dashed border-[#d6b8fc]/30" />
        <div className="absolute left-4 top-5 flex h-[86px] w-[86px] items-center justify-center rounded-full border border-[#d6b8fc]/40 bg-[#2c2239]/90 text-center backdrop-blur">
          <span className="font-mono text-[10px] leading-3 text-[#e3d2fb]">
            draft
            <br />
            patch
          </span>
        </div>
        <div className="absolute bottom-4 right-3 flex h-[86px] w-[86px] items-center justify-center rounded-full border border-[#7ee2b8]/35 bg-[#1b2b29]/90 text-center backdrop-blur">
          <span className="font-mono text-[10px] leading-3 text-[#9be8c7]">
            second
            <br />
            opinion
          </span>
        </div>
        <span className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#d6b8fc] text-[#120f17] shadow-[0_0_26px_rgba(214,184,252,0.55)]">
          <CheckIcon width={15} height={15} />
        </span>
      </div>
    </ArtShell>
  );
}

function NotifyArt() {
  return (
    <ArtShell tint="bg-[radial-gradient(ellipse_at_50%_45%,#1f3338,#182127_75%)]">
      <div className="relative w-full max-w-[210px]">
        <div className="rounded-xl border border-[#f6eaff]/10 bg-[#141a1d]/95 p-3.5 shadow-[0_18px_44px_-22px_rgba(0,0,0,0.9)]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#e6e1ee]">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#7ee2b8]/15 text-[9px] font-bold text-[#8fe3c0]">!</span>
              Issue #482
            </span>
            <span className="rounded-full bg-[#7ee2b8]/10 px-2 py-0.5 font-mono text-[9px] text-[#9be8c7]">open</span>
          </div>
          <p className="mt-2.5 text-[11.5px] font-medium leading-[1.45] text-white">openai 6.29.0 · model → model_name</p>
          <p className="mt-1 text-[10px] leading-4 text-[#9d95a8]">3 call sites · validated patch attached</p>
          <div className="mt-3 flex items-center gap-1.5">
            {["notify-only", "human review"].map((t) => (
              <span key={t} className="rounded-full border border-[#f6eaff]/10 bg-[#22292d] px-2 py-0.5 font-mono text-[8.5px] text-[#bcb6c4]">
                {t}
              </span>
            ))}
          </div>
        </div>
        <span className="animate-float-soft absolute -right-3 -top-4 flex items-center gap-1.5 rounded-full border border-[#d6b8fc]/30 bg-[#241d31] px-2.5 py-1 font-mono text-[9.5px] text-[#d6b8fc]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#d6b8fc]" /> default
        </span>
      </div>
    </ArtShell>
  );
}

function ParityArt() {
  return (
    <ArtShell tint="bg-[#183734]/90">
      <div className="flex w-full max-w-[250px] items-center justify-center gap-2.5">
        <div className="flex-1 rounded-xl border border-[#e2f9ef]/10 bg-[#112825]/80 p-3 font-mono text-[10px] leading-5">
          <span className="rounded bg-[#e2f9ef]/10 px-1.5 py-0.5 text-[9px] font-semibold text-[#9be8c7]">PY</span>
          <p className="mt-2 text-[#ff9eaa]">− model=</p>
          <p className="text-[#8fe3c0]">+ model_name=</p>
        </div>
        <div className="flex flex-col items-center gap-1 text-[#d6b8fc]">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#d6b8fc]/15">
            <CheckIcon width={11} height={11} />
          </span>
          <span className="h-6 w-px border-l border-dashed border-[#d6b8fc]/40" />
        </div>
        <div className="flex-1 rounded-xl border border-[#e2f9ef]/10 bg-[#112825]/80 p-3 font-mono text-[10px] leading-5">
          <span className="rounded bg-[#e2f9ef]/10 px-1.5 py-0.5 text-[9px] font-semibold text-[#9be8c7]">TS</span>
          <p className="mt-2 text-[#ff9eaa]">− model:</p>
          <p className="text-[#8fe3c0]">+ model_name:</p>
        </div>
      </div>
    </ArtShell>
  );
}

function IncrementalArt() {
  return (
    <ArtShell tint="bg-[radial-gradient(ellipse_at_78%_82%,#3a2c48,#231e2a_76%)]">
      <div className="w-full max-w-[290px]">
        <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#9d95a8]">
          <span>compareCommits</span>
          <span className="text-[#d6b8fc]">incremental</span>
        </div>
        <div className="relative mt-4 flex items-center justify-between">
          <div className="absolute inset-x-3 top-1/2 h-px border-t border-dashed border-[#d6b8fc]/30" />
          {[1, 2, 3, 4, 5].map((n) => (
            <span
              key={n}
              className={`relative flex h-7 w-7 items-center justify-center rounded-full border font-mono text-[9px] ${
                n === 5
                  ? "animate-breathe border-[#d6b8fc] bg-[#d6b8fc] text-[#120f17] shadow-[0_0_22px_rgba(214,184,252,0.6)]"
                  : n === 4
                    ? "border-[#d6b8fc]/50 bg-[#2a2135] text-[#e3d2fb]"
                    : "border-[#3f3849] bg-[#1a1621] text-[#7f7789]"
              }`}
            >
              {n}
            </span>
          ))}
        </div>
        <div className="mt-4 rounded-xl border border-[#f6eaff]/10 bg-[#17141c]/85 p-3">
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className="text-[#d4cedd]">src/ai/chat.ts</span>
            <span className="text-[#8fe3c0]">1 file changed</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#2b2634]">
            <div className="h-full w-[22%] rounded-full bg-gradient-to-r from-[#7241b5] to-[#d6b8fc]" />
          </div>
          <p className="mt-2 font-mono text-[9.5px] text-[#8d8599]">full rescan only on manifest change</p>
        </div>
      </div>
    </ArtShell>
  );
}

function AuditArt() {
  return (
    <ArtShell tint="bg-[radial-gradient(ellipse_at_50%_40%,#2c2438,#1b1723_78%)]">
      <div className="w-full max-w-[190px] space-y-2 font-mono text-[10px]">
        {[
          { label: "webhook.verified", note: "HMAC" },
          { label: "delivery.logged", note: "audit" },
          { label: "metrics.exported", note: "ok" },
          { label: "deploy.stage", note: "docker" },
        ].map((row, i) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-2 rounded-lg border border-[#f6eaff]/[0.08] bg-[#151219]/85 px-2.5 py-1.5"
            style={{ opacity: 1 - i * 0.13 }}
          >
            <span className="flex items-center gap-1.5 text-[#d4cedd]">
              <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#7ee2b8]/15 text-[#8fe3c0]">
                <CheckIcon width={8} height={8} />
              </span>
              {row.label}
            </span>
            <span className="text-[8.5px] uppercase tracking-wide text-[#8d8599]">{row.note}</span>
          </div>
        ))}
      </div>
    </ArtShell>
  );
}

/* ================= Break wall ================= */

type BreakCard = {
  vendor: string;
  lang: string;
  headline: string;
  before: string;
  after: string;
};

const BREAK_COLUMNS: BreakCard[][] = [
  [
    {
      vendor: "openai",
      lang: "python",
      headline: "legacy method removed",
      before: "client.completions.create(",
      after: "client.chat.completions.create(",
    },
    {
      vendor: "stripe",
      lang: "python",
      headline: "parameter renamed",
      before: "amount=1999,",
      after: "amount_cents=1999,",
    },
    {
      vendor: "pydantic",
      lang: "python",
      headline: "serializer renamed",
      before: "model.dict()",
      after: "model.model_dump()",
    },
  ],
  [
    {
      vendor: "google-genai",
      lang: "ts",
      headline: "model call moved",
      before: "genAI.getGenerativeModel({",
      after: "ai.models.generateContent({",
    },
    {
      vendor: "aws-sdk",
      lang: "ts",
      headline: "client relocated",
      before: "new S3({ region })",
      after: "new S3Client({ region })",
    },
    {
      vendor: "anthropic",
      lang: "ts",
      headline: "messages required",
      before: "prompt: input,",
      after: "messages: [{ role: 'user', content: input }],",
    },
  ],
  [
    {
      vendor: "node-redis",
      lang: "ts",
      headline: "command casing changed",
      before: "client.xreadgroup(",
      after: "client.xReadGroup(",
    },
    {
      vendor: "langchain",
      lang: "python",
      headline: "import moved",
      before: "from langchain.chat_models import ChatOpenAI",
      after: "from langchain_openai import ChatOpenAI",
    },
    {
      vendor: "sentry",
      lang: "ts",
      headline: "init signature changed",
      before: "new SentryClient({ dsn })",
      after: "Sentry.init({ dsn })",
    },
  ],
];

export function BreakWall() {
  return (
    <section className="relative overflow-hidden py-16 sm:py-24">
      <div className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 h-[420px] -translate-y-1/2 bg-[radial-gradient(ellipse_at_center,rgba(114,65,181,0.16),transparent_66%)]" />
      <Reveal className="mx-auto max-w-[720px] px-5 text-center">
        <p className="eyebrow">Example patterns</p>
        <h2 className="mt-3 text-[clamp(30px,4vw,54px)] font-[580] tracking-[-0.045em] text-white">
          The breaks Picket is built for.
        </h2>
        <p className="mx-auto mt-4 max-w-[52ch] text-balance text-[15.5px] leading-[1.65] text-[#bcb6c4]">
          Renamed parameters, moved methods, changed auth headers, shifted response shapes — API breaks show up in every
          ecosystem. These are the patterns Picket is built to catch, beyond any one category of SDK.
        </p>
      </Reveal>

      <div className="marquee-wall relative mx-auto mt-10 h-[520px] w-full max-w-[1180px] overflow-hidden px-5 sm:px-8 [mask-image:linear-gradient(to_bottom,transparent,#000_9%,#000_91%,transparent)]">
        <div className="grid h-full grid-cols-2 gap-4 sm:grid-cols-3">
          {BREAK_COLUMNS.map((column, i) => (
            <div
              key={i}
              className={`overflow-hidden ${i === 2 ? "hidden sm:block" : ""} ${
                i === 0 ? "marquee-col" : i === 1 ? "marquee-col-reverse" : "marquee-col-slow"
              }`}
            >
              <BreakGroup cards={column} />
              <BreakGroup cards={column} hidden />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function BreakGroup({ cards, hidden = false }: { cards: BreakCard[]; hidden?: boolean }) {
  return (
    <div className="flex flex-col gap-4 pb-4" aria-hidden={hidden || undefined}>
      {cards.map((c) => (
        <article
          key={`${c.vendor}-${c.headline}-${hidden ? "dup" : "og"}`}
          className="rounded-[16px] bg-[linear-gradient(145deg,rgba(214,184,252,0.6),rgba(165,113,220,0.4)_24%,#36313c_55%,rgba(113,60,177,0.55))_border-box] p-px shadow-[0_18px_40px_-26px_rgba(0,0,0,0.9)]"
        >
          <div className="rounded-[15px] bg-[radial-gradient(ellipse_at_12%_0%,rgba(165,113,220,0.16),#191520_62%)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#bcb6c4]">
              <span>{c.vendor}</span>
              <span className="text-[#8d8599]">{c.lang}</span>
            </div>
            <p className="mt-2.5 text-[14px] font-medium leading-[1.4] text-white">{c.headline}</p>
            <div className="mt-3 space-y-1 overflow-hidden rounded-lg border border-[#f6eaff]/[0.08] bg-[#100d15]/85 p-2.5 font-mono text-[10px] leading-5">
              <p className="truncate text-[#ff9eaa]">− {c.before}</p>
              <p className="truncate text-[#8fe3c0]">+ {c.after}</p>
            </div>
            <div className="mt-3 flex items-center justify-between font-mono text-[9.5px] text-[#8d8599]">
              <span>pattern example</span>
              <span className="h-1.5 w-1.5 rounded-full bg-[#d6b8fc]/70" />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
