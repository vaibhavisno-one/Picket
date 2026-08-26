"use client";
/* eslint-disable @typescript-eslint/no-explicit-any, react/no-unescaped-entities */

import { useState, useRef, useEffect } from "react";
import {
  motion,
  useScroll,
  useSpring,
  useInView,
  useMotionValue,
  useMotionTemplate,
  AnimatePresence,
} from "framer-motion";

const EASE = [0.22, 1, 0.36, 1] as const;

export default function Home() {
  return (
    <div className="min-h-screen bg-[#080808] text-zinc-100 antialiased overflow-x-hidden selection:bg-white selection:text-black">
      <ScrollProgress />
      <main>
        <HeroCluely />
        <SocialProof />
        <Reality />
        <Bento />
        <LiveFix />
        <Manifesto />
        <WaitlistCluely />
      </main>
      <FooterMinimal />
    </div>
  );
}

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });
  return <motion.div style={{ scaleX }} className="fixed inset-x-0 top-0 z-[60] h-[1.5px] origin-left bg-white" />;
}

/* ================= HERO - Cluely inspired ================= */

function HeroCluely() {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const bg = useMotionTemplate`radial-gradient(800px circle at ${mx}px ${my}px, rgba(255,255,255,0.06), transparent 60%)`;

  return (
    <section
      className="relative overflow-hidden border-b border-zinc-900"
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set(e.clientX - r.left);
        my.set(e.clientY - r.top);
      }}
    >
      {/* subtle grain / grid */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff08_1px,transparent_1px),linear-gradient(to_bottom,#ffffff08_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_80%_60%_at_50%_0%,#000_70%,transparent_110%)]" />
        <div className="absolute left-1/2 top-[-10%] h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-white/[0.04] blur-[100px]" />
        <motion.div style={{ background: bg }} className="absolute inset-0" />
      </div>

      <div className="relative mx-auto max-w-6xl px-6 pb-10 pt-12 sm:pt-16">
        {/* eyebrow */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex justify-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/60 px-3 py-1.5 text-[11px] font-medium tracking-wide text-zinc-400 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
            INVISIBLE BY DESIGN — WATCHING OPENAI • ANTHROPIC • GOOGLE
          </span>
        </motion.div>

        {/* headline - huge, editorial, cluely-like */}
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.08, ease: EASE }}
          className="mx-auto mt-8 max-w-4xl text-center text-[42px] font-[650] leading-[0.9] tracking-[-0.04em] text-white sm:text-[64px] lg:text-[78px]"
        >
          <span className="block font-light tracking-[-0.05em] text-zinc-500">Breaking changes</span>
          <span className="block">shouldn&apos;t break you.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.18 }}
          className="mx-auto mt-6 max-w-2xl text-center text-[15px] leading-7 text-zinc-400 sm:text-base"
        >
          Picket is an invisible bot that reads every LLM changelog and <span className="text-zinc-200 underline decoration-zinc-700 underline-offset-4">rewrites your repo</span> before the deprecation ever reaches production.
          <br className="hidden sm:block" /> No config. No prompts. Just a PR you merge.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.28 }}
          className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          <a
            href="#waitlist"
            className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-8 py-3.5 text-sm font-semibold text-black transition-all hover:bg-zinc-100 sm:w-auto"
          >
            Get early access
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black text-white transition-transform group-hover:translate-x-0.5">→</span>
          </a>
          <a
            href="#live"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/60 px-8 py-3.5 text-sm font-medium text-zinc-300 backdrop-blur hover:bg-zinc-900 hover:text-white sm:w-auto"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-black">▶</span>
            Watch 24s demo
          </a>
        </motion.div>

        <p className="mt-4 text-center text-xs tracking-wide text-zinc-600">Free during beta · 2-minute GitHub App install · Cancel anytime</p>

        {/* hero window - INTERACTIVE product explainer */}
        <InteractiveHeroDemo />
      </div>
    </section>
  );
}

/* ================= INTERACTIVE HERO DEMO ================= */
const VENDORS = [
  {
    id: "openai",
    label: "openai-python v1.60.0",
    dot: "bg-red-500",
    breaking1: "BREAKING: completions.create →",
    breaking2: "chat.completions.create",
    prTitle: "fix(sdk): migrate to openai v4 chat completions API",
    badge: "breaking change in openai v4.0.0",
    dots: 2,
    diff: [
      { t: "context", v: '  client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))' },
      { t: "removed", v: '-    model="gpt-4",', tip: "Old string model removed" },
      { t: "added", v: '+    model="gpt-4o-mini",', tip: "Upgraded to cheaper default" },
      { t: "removed", v: '-    temperature=0.9,', tip: "Hardcoded param moved" },
      { t: "added", v: '+    temperature=0.7,  # moved to config', tip: "Now configurable" },
      { t: "context", v: "  )" },
      { t: "removed", v: "-  resp = client.completions.create(...)", tip: "Deprecated endpoint" },
      { t: "added", v: "+  resp = client.chat.completions.create(...)", tip: "New chat endpoint" },
    ] as const,
    stats: "2 files · 8 lines · 14s fix",
  },
  {
    id: "anthropic",
    label: "anthropic-sdk v0.27.0",
    dot: "bg-amber-500",
    breaking1: "BREAKING: auth header now",
    breaking2: "requires 'Bearer ' prefix",
    prTitle: "fix(sdk): add Bearer prefix for anthropic auth",
    badge: "breaking change in anthropic v0.27.0",
    dots: 2,
    diff: [
      { t: "context", v: "  client = Anthropic()" },
      { t: "removed", v: '-  headers = {"x-api-key": key}', tip: "Old header" },
      { t: "added", v: '+  headers = {"x-api-key": f"Bearer {key}"}', tip: "Required prefix" },
      { t: "context", v: '  resp = client.messages.create(' },
      { t: "removed", v: '-    model="claude-2",', tip: "Old model" },
      { t: "added", v: '+    model="claude-3-opus",', tip: "New default" },
      { t: "removed", v: '-    prompt="hi"', tip: "Legacy prompt field" },
      { t: "added", v: '+    messages=[{"role":"user","content":"hi"}]', tip: "Messages array" },
    ] as const,
    stats: "1 file · 5 lines · 9s fix",
  },
];

function InteractiveHeroDemo() {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState<number | null>(null);
  const [explainOpen, setExplainOpen] = useState(false);

  // auto-cycle vendors
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setActive((a) => (a + 1) % VENDORS.length), 3600);
    return () => clearInterval(id);
  }, [playing]);

  const vendor = VENDORS[active];

  return (
    <motion.div
      initial={{ opacity: 0, y: 32 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, delay: 0.4, ease: EASE }}
      className="relative mx-auto mt-12 max-w-[920px] select-none"
    >
      <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[32px] bg-gradient-to-b from-white/[0.06] to-transparent blur-2xl" />

      {/* floating scene */}
      <div className="relative h-[520px] sm:h-[460px]">
        {/* dashed lines - desktop only */}
        <svg className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block" aria-hidden>
          {/* left to center */}
          <path
            d="M 140 140 Q 220 80 320 170"
            fill="none"
            stroke={active === 0 ? "#10b981" : "#27272a"}
            strokeWidth={active === 0 ? 1.8 : 1.2}
            strokeDasharray={active === 0 ? "8 6" : "6 6"}
            opacity={active === 0 ? 0.9 : 0.25}
            className={active === 0 ? "dash-flow" : ""}
          />
          {/* right to center */}
          <path
            d="M 780 220 Q 620 320 560 250"
            fill="none"
            stroke={active === 1 ? "#f59e0b" : "#27272a"}
            strokeWidth={active === 1 ? 1.8 : 1.2}
            strokeDasharray={active === 1 ? "8 6" : "6 6"}
            opacity={active === 1 ? 0.9 : 0.25}
            className={active === 1 ? "dash-flow" : ""}
          />
          {playing && (
            <>
              <motion.circle
                r="4"
                fill={active === 0 ? "#10b981" : "#f59e0b"}
                initial={{ offsetDistance: "0%" }}
                animate={{ offsetDistance: "100%" }}
                transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
                style={{ offsetPath: `path("${active === 0 ? "M 140 140 Q 220 80 320 170" : "M 780 220 Q 620 320 560 250"}")` } as any}
              />
            </>
          )}
        </svg>

        {/* floating breaking card - left (openai) */}
        <motion.button
          onClick={() => { setActive(0); setPlaying(false); }}
          whileHover={{ y: -4, scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          animate={{
            y: active === 0 ? -2 : 0,
            scale: active === 0 ? 1.02 : 1,
          }}
          className={`absolute left-2 top-10 z-20 w-[250px] text-left sm:left-0 sm:top-[86px] ${active === 0 ? "opacity-100" : "opacity-60 hover:opacity-90"}`}
        >
          <div className={`rounded-xl border bg-zinc-900 shadow-2xl transition-all ${active === 0 ? "border-white/20 shadow-white/10 ring-1 ring-white/10" : "border-zinc-800 hover:border-zinc-700"}`}>
            <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-2.5">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-300">
                <span className="flex h-3 w-3 items-center justify-center rounded-full bg-zinc-800 text-[8px]">⬢</span>
                {VENDORS[0].label}
              </span>
              <span className={`h-2 w-2 rounded-full ${VENDORS[0].dot} ${active === 0 ? "animate-pulse-dot" : ""}`} />
            </div>
            <div className="px-3.5 py-3">
              <p className="font-mono text-[11px] font-semibold leading-4 text-zinc-100">{VENDORS[0].breaking1}</p>
              <p className="font-mono text-[11px] leading-4 text-zinc-500">{VENDORS[0].breaking2}</p>
              {active === 0 && (
                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-2 text-xs leading-4 text-emerald-300">Click to explain →</motion.p>
              )}
            </div>
          </div>
          <p className="mt-2 text-center text-[10px] tracking-widest text-zinc-600 hidden sm:block">BREAK · VENDOR → PICKET</p>
        </motion.button>

        {/* floating breaking card - right (anthropic) */}
        <motion.button
          onClick={() => { setActive(1); setPlaying(false); }}
          whileHover={{ y: -4, scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          animate={{
            y: active === 1 ? -2 : 0,
            scale: active === 1 ? 1.02 : 1,
          }}
          className={`absolute right-2 top-[68px] z-20 w-[250px] text-left sm:right-0 sm:top-[160px] ${active === 1 ? "opacity-100" : "opacity-60 hover:opacity-90"}`}
        >
          <div className={`rounded-xl border bg-zinc-900 shadow-2xl transition-all ${active === 1 ? "border-amber-500/30 shadow-amber-500/10 ring-1 ring-amber-500/20" : "border-zinc-800 hover:border-zinc-700"}`}>
            <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-2.5">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-300">
                <span className="flex h-3 w-3 items-center justify-center rounded-full bg-zinc-800 text-[8px]">⬢</span>
                {VENDORS[1].label}
              </span>
              <span className={`h-2 w-2 rounded-full ${VENDORS[1].dot} ${active === 1 ? "animate-pulse-dot" : ""}`} />
            </div>
            <div className="px-3.5 py-3">
              <p className="font-mono text-[11px] font-semibold leading-4 text-zinc-100">{VENDORS[1].breaking1}</p>
              <p className="font-mono text-[11px] leading-4 text-zinc-500">{VENDORS[1].breaking2}</p>
              {active === 1 && (
                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-2 text-xs leading-4 text-amber-300">Click to explain →</motion.p>
              )}
            </div>
          </div>
          <p className="mt-2 text-center text-[10px] tracking-widest text-zinc-600 hidden sm:block">BREAK · VENDOR → PICKET</p>
        </motion.button>

        {/* central PR card */}
        <div className="absolute inset-x-2 top-[210px] sm:inset-x-8 sm:top-[32px]">
          <motion.div
            key={vendor.id}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="overflow-hidden rounded-[16px] sm:rounded-[20px] border border-zinc-800 bg-zinc-900 shadow-[0_24px_64px_rgba(0,0,0,0.6)]"
          >
            <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-900 px-4 py-3">
              <span className="h-3 w-3 rounded-full bg-zinc-700" />
              <span className="h-3 w-3 rounded-full bg-zinc-700" />
              <span className="h-3 w-3 rounded-full bg-zinc-700" />
              <div className="ml-3 hidden items-center gap-2 text-xs text-zinc-500 sm:flex">
                <span>⬢</span> picket[bot] · github.com
              </div>
              <span className="ml-auto flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Open
              </span>
            </div>

            <div className="px-4 py-3 sm:px-5 sm:py-4">
              <p className="text-sm font-semibold text-white sm:text-[14px]">{vendor.prTitle}</p>
              <p className="mt-1 text-xs text-zinc-500">Automated by Picket · {vendor.stats} · {vendor.badge}</p>
            </div>

            <div className="border-y border-zinc-800 bg-[#0f0f10]">
              {vendor.diff.map((line, i) => (
                <div
                  key={i}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  className={`relative flex items-center gap-3 px-4 py-[3px] font-mono text-xs sm:px-5 ${
                    line.t === "added"
                      ? "bg-emerald-500/10 text-emerald-300 border-l-2 border-emerald-500/40"
                      : line.t === "removed"
                        ? "bg-red-500/10 text-red-300 border-l-2 border-red-500/30"
                        : "bg-transparent text-zinc-500 border-l-2 border-transparent"
                  } ${hovered === i && (line as any).tip ? "brightness-110" : ""}`}
                >
                  <span className="w-4 select-none opacity-60">{line.t === "added" ? "+" : line.t === "removed" ? "−" : " "}</span>
                  <span className="truncate">{line.v}</span>
                  {/* hover tip */}
                  <AnimatePresence>
                    {hovered === i && (line as any).tip && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        className="pointer-events-none absolute right-2 top-1/2 z-10 hidden -translate-y-1/2 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 shadow-xl sm:block"
                      >
                        {(line as any).tip}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 bg-zinc-900 px-4 py-2.5 sm:px-5">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setExplainOpen(!explainOpen)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${explainOpen ? "bg-white text-black" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white"}`}
                >
                  {explainOpen ? "Hide explanation" : "Explain this fix"}
                </button>
                <span className="hidden text-xs text-zinc-500 sm:inline">✓ Tests pass · ready to merge</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse-dot" />
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse-dot" style={{ animationDelay: "0.2s" }} />
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse-dot" style={{ animationDelay: "0.4s" }} />
                <span className="ml-1 hidden text-xs text-zinc-500 sm:inline">2 review checks</span>
              </div>
            </div>

            <AnimatePresence>
              {explainOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden border-t border-zinc-800 bg-zinc-900"
                >
                  <div className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
                    <div className="rounded-xl bg-zinc-800 p-3">
                      <p className="text-xs font-semibold text-white">01 Detected</p>
                      <p className="mt-1 text-xs leading-5 text-zinc-400">Changelog parsed at 02:07 — matched 3 files using that symbol.</p>
                    </div>
                    <div className="rounded-xl bg-zinc-800 p-3">
                      <p className="text-xs font-semibold text-white">02 Mapped</p>
                      <p className="mt-1 text-xs leading-5 text-zinc-400">Built import graph, ignored 147 files, focused on real calls.</p>
                    </div>
                    <div className="rounded-xl bg-white p-3 text-zinc-900">
                      <p className="text-xs font-semibold">03 Fixed</p>
                      <p className="mt-1 text-xs leading-5 text-zinc-600">AST rewrite kept your style, tests green, PR ready.</p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>

      {/* controls + legend */}
      <div className="mt-2 flex flex-col items-center gap-3 sm:mt-2">
        <div className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 p-1">
          <button
            onClick={() => setPlaying(!playing)}
            className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-black"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-black text-white text-[10px]">{playing ? "❚❚" : "▶"}</span>
            {playing ? "Pause" : "Play"} story
          </button>
          <div className="flex items-center gap-1.5 px-2">
            {VENDORS.map((_, i) => (
              <button
                key={i}
                onClick={() => { setActive(i); setPlaying(false); }}
                className={`h-1.5 rounded-full transition-all ${i === active ? "w-6 bg-white" : "w-1.5 bg-zinc-700 hover:bg-zinc-600"}`}
                aria-label={`Switch to ${VENDORS[i].label}`}
              />
            ))}
          </div>
          <span className="hidden pr-3 text-xs text-zinc-500 sm:inline">Hover code to see why · Click vendor to switch</span>
        </div>

        <p className="text-center font-mono text-[11px] uppercase tracking-widest text-zinc-600">
          A CHANGE LANDS IN THE WILD → A FIX LANDS ON YOUR PULL REQUEST
        </p>
      </div>

      {/* mobile hint - explain */}
      <p className="mt-3 text-center text-xs text-zinc-500 sm:hidden">Tap a vendor card above to switch the fix</p>
    </motion.div>
  );
}

function SocialProof() {
  return (
    <section className="border-b border-zinc-900 bg-[#080808] py-6">
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-between">
          <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Trusted by engineers shipping with</p>
          <div className="flex flex-wrap items-center justify-center gap-6 opacity-60 grayscale">
            <span className="font-mono text-sm font-semibold tracking-tight text-zinc-300">▲ Vercel</span>
            <span className="font-mono text-sm font-semibold text-zinc-300">● Linear</span>
            <span className="font-mono text-sm font-semibold text-zinc-300">⬡ Perplexity</span>
            <span className="font-mono text-sm font-semibold text-zinc-300">◆ Replit</span>
          </div>
        </div>
        <div className="relative mt-6 overflow-hidden border-y border-zinc-900 py-3">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-[#080808] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-[#080808] to-transparent" />
          <div className="animate-marquee flex w-max items-center gap-8 pr-8 text-xs">
            {[
              "openai v4.0.0 breaking",
              "anthropic 0.27 auth change",
              "google generateContent renamed",
              "mistral stream shape changed",
              "cohere embed merged",
              "groq retry defaults",
            ].flatMap((x) => [x, x]).map((t, i) => (
              <span key={i} className="inline-flex items-center gap-2 whitespace-nowrap text-zinc-500">
                <span className="h-1 w-1 rounded-full bg-zinc-700" /> {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Reality() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-16 sm:py-24">
      <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="lg:sticky lg:top-24 h-fit">
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">The reality</p>
          <h2 className="mt-3 text-3xl font-semibold leading-[0.95] tracking-[-0.03em] text-white sm:text-4xl">
            Changelogs are <br />
            <span className="font-light text-zinc-500">a second job.</span>
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-7 text-zinc-400">
            You didn&apos;t sign up to read 40 release notes a week. But every SDK you depend on ships them — and one silent deprecation is enough to wake you at 2AM.
          </p>
          <div className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-white">
            Picket reads them so you don&apos;t have to <span>→</span>
          </div>
        </div>

        <div className="grid gap-4">
          <motion.div initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
            <div className="flex items-start justify-between">
              <p className="text-sm font-medium text-white">Without Picket</p>
              <span className="rounded-full bg-red-500/10 px-2 py-1 text-xs font-semibold text-red-400">3:42 AM</span>
            </div>
            <div className="mt-4 space-y-2 font-mono text-xs leading-6 text-zinc-500">
              <p>→ openai v4 ships at midnight</p>
              <p>→ your deploy fails silently</p>
              <p>→ you grep, you scroll, you guess</p>
              <p className="text-red-300">→ prod stays red for hours</p>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.08 }} className="rounded-2xl border border-white/10 bg-white p-6 text-zinc-900">
            <div className="flex items-start justify-between">
              <p className="text-sm font-semibold">With Picket</p>
              <span className="rounded-full bg-emerald-500 px-2 py-1 text-xs font-semibold text-white">2:07 AM · auto</span>
            </div>
            <div className="mt-4 space-y-2 font-mono text-xs leading-6 text-zinc-600">
              <p>→ 02:07 — break detected</p>
              <p>→ 02:08 — 3 files mapped</p>
              <p>→ 02:09 — PR opened, tests green</p>
              <p className="font-semibold text-zinc-900">→ You merge after coffee.</p>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> No human intervention
            </div>
          </motion.div>

          <div className="grid grid-cols-3 gap-4">
            {[
              { k: "14s", v: "avg fix time" },
              { k: "0", v: "config files" },
              { k: "1", v: "click to merge" },
            ].map((s) => (
              <div key={s.k} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-center">
                <p className="text-xl font-semibold tracking-tight text-white">{s.k}</p>
                <p className="text-xs uppercase tracking-widest text-zinc-500">{s.v}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Bento() {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-16 sm:pb-24">
      <div className="rounded-[28px] border border-zinc-800 bg-zinc-900/40 p-2 sm:p-3">
        <div className="grid gap-2 sm:gap-3 md:grid-cols-12">
          {/* large card */}
          <motion.div whileHover={{ y: -2 }} className="md:col-span-7 rounded-[20px] border border-zinc-800 bg-[#0f0f10] p-6 sm:p-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-black">
              <EyeIcon />
            </div>
            <p className="mt-4 font-mono text-xs tracking-widest text-zinc-500">01 — WATCHER</p>
            <h3 className="mt-2 text-xl font-semibold tracking-tight text-white">It watches the firehose.</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-zinc-400">RSS, GitHub Releases, npm diffs, vendor docs — merged into one normalized break feed. Minor bumps are ignored, real breaks are flagged.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {["openai", "anthropic", "google", "mistral"].map((v) => (
                <span key={v} className="rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 font-mono text-xs text-zinc-400">{v}</span>
              ))}
            </div>
          </motion.div>

          <motion.div whileHover={{ y: -2 }} className="md:col-span-5 rounded-[20px] border border-zinc-800 bg-white p-6 sm:p-8 text-zinc-900">
            <p className="font-mono text-xs tracking-widest text-zinc-500">02 — MAPPER</p>
            <h3 className="mt-2 text-xl font-semibold tracking-tight">It maps your repo, not the docs.</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-600">Builds an import graph, finds the 3 files that actually call the deprecated symbol, and ignores the rest. No spam.</p>
            <div className="mt-6 rounded-xl bg-zinc-100 p-3 font-mono text-xs leading-5 text-zinc-700">
              <div>✓ found 3 call sites in src/</div>
              <div className="text-zinc-500">✕ ignored 147 unrelated files</div>
            </div>
          </motion.div>

          <motion.div whileHover={{ y: -2 }} className="md:col-span-5 rounded-[20px] border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-800 text-white">
              <WrenchIcon />
            </div>
            <p className="mt-4 font-mono text-xs tracking-widest text-zinc-500">03 — FIXER</p>
            <h3 className="mt-2 text-lg font-semibold text-white">Fixes in your style.</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-400">AST rewrites borrow your formatting, your import style, your conventions. It looks like you wrote it at 2pm, not a bot at 2am.</p>
          </motion.div>

          <motion.div whileHover={{ y: -2 }} className="md:col-span-7 rounded-[20px] border border-zinc-800 bg-[#0f0f10] p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs tracking-widest text-zinc-500">04 — PR</p>
              <span className="rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-white">● Open</span>
            </div>
            <h3 className="mt-3 text-xl font-semibold tracking-tight text-white">A PR your reviewer actually likes.</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-400">Small diff, green checks, clear description with link to the exact changelog line. Review in 30 seconds, merge, ship.</p>
            <div className="mt-6 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-zinc-900 px-3 py-3 border border-zinc-800"><p className="text-sm font-semibold text-white">2 files</p><p className="text-xs text-zinc-500">changed</p></div>
              <div className="rounded-xl bg-zinc-900 px-3 py-3 border border-zinc-800"><p className="text-sm font-semibold text-white">8 lines</p><p className="text-xs text-zinc-500">diff</p></div>
              <div className="rounded-xl bg-emerald-500 px-3 py-3"><p className="text-sm font-semibold text-white">Pass</p><p className="text-xs text-emerald-100">checks</p></div>
            </div>
          </motion.div>
        </div>

        <div className="mt-3 rounded-[20px] border border-dashed border-zinc-800 bg-transparent px-6 py-4 text-center">
          <p className="text-sm text-zinc-400">
            <span className="font-medium text-white">Stealth mode:</span> Picket never comments, never DMs, never pings — unless there&apos;s a real fix worth merging.
          </p>
        </div>
      </div>
    </section>
  );
}

function LiveFix() {
  const [tab, setTab] = useState<"fix" | "changelog">("fix");
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section id="live" ref={ref} className="border-y border-zinc-900 bg-zinc-900/20 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Live fix</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">An actual PR, <span className="font-light text-zinc-500">opened while you slept.</span></h2>
          <p className="mt-4 text-sm leading-6 text-zinc-400">openai-python 4.0.0 killed <code className="rounded bg-zinc-800 px-1 py-0.5 text-zinc-200">completions.create</code> overnight. By morning, Picket had already migrated your repo.</p>
          <div className="mt-6 inline-flex rounded-full bg-zinc-900 p-1 border border-zinc-800">
            <button onClick={() => setTab("fix")} className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${tab === "fix" ? "bg-white text-black" : "text-zinc-400 hover:text-white"}`}>The fix</button>
            <button onClick={() => setTab("changelog")} className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${tab === "changelog" ? "bg-white text-black" : "text-zinc-400 hover:text-white"}`}>The changelog</button>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, ease: EASE }}
          className="mx-auto mt-10 max-w-4xl overflow-hidden rounded-2xl border border-zinc-800 bg-[#0f0f10] shadow-2xl"
        >
          <AnimatePresence mode="wait">
            {tab === "fix" ? (
              <motion.div key="fix" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.25 }} className="p-0">
                <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3">
                  <span className="flex items-center gap-2 text-xs font-medium text-zinc-400"><span className="h-2 w-2 rounded-full bg-emerald-500" /> picket[bot] · fix(sdk): migrate to openai v4</span>
                  <span className="hidden text-xs text-zinc-600 sm:inline">2 files changed · +8 −9</span>
                </div>
                <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-zinc-800">
                  <div className="p-5">
                    <p className="font-mono text-xs tracking-widest text-zinc-500">— BEFORE</p>
                    <pre className="mt-3 overflow-x-auto font-mono text-xs leading-6 text-zinc-500">
                      <span className="text-red-300">- resp = client.completions.create(</span>{"\n"}
                      <span className="text-red-300">-   model="gpt-4",</span>{"\n"}
                      <span className="text-red-300">-   prompt="Hello"</span>{"\n"}
                      <span className="text-red-300">- )</span>
                    </pre>
                  </div>
                  <div className="p-5 bg-zinc-900/50">
                    <p className="font-mono text-xs tracking-widest text-emerald-400">+ AFTER</p>
                    <pre className="mt-3 overflow-x-auto font-mono text-xs leading-6 text-zinc-200">
                      <span className="text-emerald-300">+ resp = client.chat.completions.create(</span>{"\n"}
                      <span className="text-emerald-300">+   model="gpt-4o-mini",</span>{"\n"}
                      <span className="text-emerald-300">+   messages=[{"{"}role:"user"{"}"}]</span>{"\n"}
                      <span className="text-emerald-300">+ )</span>
                    </pre>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-900 px-5 py-3 text-xs text-zinc-400">
                  <span>✓ CI passed · 2 reviewers auto-assigned</span>
                  <span className="rounded-full bg-white px-3 py-1 font-semibold text-black">Merge</span>
                </div>
              </motion.div>
            ) : (
              <motion.div key="changelog" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.25 }} className="p-6">
                <p className="font-mono text-xs tracking-widest text-zinc-500">GITHUB RELEASE — OPENAI/PYTHON V4.0.0</p>
                <p className="mt-3 text-sm font-semibold text-white">Breaking: completions.create removed in favor of chat.completions.create</p>
                <p className="mt-2 text-sm leading-6 text-zinc-400">The legacy completions endpoint is deprecated. Please migrate to chat.completions for all chat models. See migration guide: platform.openai.com/docs/deprecations</p>
                <div className="mt-4 inline-flex rounded-full bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-300 ring-1 ring-red-500/20">BREAKING</div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <div className="mt-6 flex justify-center">
          <a href="#waitlist" className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-black hover:bg-zinc-100">Get the same bot for your repo →</a>
        </div>
      </div>
    </section>
  );
}

function Manifesto() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-16 sm:py-24">
      <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] items-start">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Manifesto</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">We believe tools should be <span className="font-serif italic font-light text-zinc-400">invisible until useful.</span></h2>
          <div className="mt-6 space-y-4 text-[15px] leading-7 text-zinc-400">
            <p>Cluely proved an assistant can sit on top of your screen and stay hidden. Picket does the same for your codebase — it watches silently, and only surfaces when there&apos;s a fix worth your time.</p>
            <p>No dashboard you need to check. No prompt you need to write. The best bots are the ones you forget exist — until they save you.</p>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-4 border-t border-zinc-900 pt-8">
            <div><p className="text-2xl font-semibold text-white">~1.2k</p><p className="text-xs uppercase tracking-widest text-zinc-500">breaks watched / month</p></div>
            <div><p className="text-2xl font-semibold text-white">100%</p><p className="text-xs uppercase tracking-widest text-zinc-500">silent until needed</p></div>
          </div>
        </div>

        <div className="space-y-4">
          {[
            { q: "This saved us a post-mortem.", a: "— Staff Engineer, AI startup · openai v4 migration landed at 3AM, merged at 9AM." },
            { q: "It just… fixed itself?", a: "— CTO, early beta · first PR description was better than our own." },
            { q: "Zero spam. Only signal.", a: "— Eng Lead · 3 weeks, 1 PR. Exactly the right one." },
          ].map((t, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
              <p className="font-serif text-lg leading-7 text-white">“{t.q}”</p>
              <p className="mt-2 text-xs leading-5 text-zinc-500">{t.a}</p>
            </motion.div>
          ))}
        </div>
      </div>

      {/* vendors minimal */}
      <div className="mt-16 border-t border-zinc-900 pt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Supported today · expanding by demand</p>
          <a href="/docs" className="text-xs font-medium text-zinc-400 hover:text-white">See all vendors →</a>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { name: "OpenAI", live: true },
            { name: "Anthropic", live: false },
            { name: "Google", live: false },
            { name: "Mistral", live: false },
            { name: "Cohere", live: false },
            { name: "Groq", live: false },
          ].map((v) => (
            <div key={v.name} className="group flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 hover:border-zinc-700">
              <span className="text-sm font-medium text-zinc-300">{v.name}</span>
              <span className={`h-2 w-2 rounded-full ${v.live ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]" : "bg-zinc-700"}`} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function WaitlistCluely() {
  const [submitted, setSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [tags, setTags] = useState<string[]>([]);

  const allTags = ["OpenAI", "Anthropic", "Google", "Mistral", "Other"];

  return (
    <section id="waitlist" className="relative overflow-hidden border-y border-zinc-900 bg-[#0a0a0a]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-0 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-white/[0.03] blur-[80px]" />
      </div>
      <div className="relative mx-auto max-w-3xl px-6 py-16 sm:py-24 text-center">
        {!submitted ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Early access</p>
            <h2 className="mx-auto mt-3 max-w-xl text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">Never read a changelog <span className="font-light text-zinc-500">by hand again.</span></h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-500">Small teams go first. Pick your SDKs — we prioritize what you actually use.</p>

            <form
              onSubmit={(e) => { e.preventDefault(); if (email) setSubmitted(true); }}
              className="mx-auto mt-8 max-w-md"
            >
              <div className="flex gap-2 rounded-full border border-zinc-800 bg-zinc-900 p-1.5">
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  type="email"
                  required
                  className="flex-1 bg-transparent px-4 text-sm text-white placeholder-zinc-500 outline-none"
                />
                <button type="submit" className="rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black hover:bg-zinc-100">Request access</button>
              </div>

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {allTags.map((t) => {
                  const on = tags.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTags((c) => (c.includes(t) ? c.filter((x) => x !== t) : [...c, t]))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${on ? "border-white bg-white text-black" : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"}`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
              {tags.length > 0 && <p className="mt-3 text-xs text-zinc-500">Priority for: <span className="text-zinc-300">{tags.join(", ")}</span></p>}
            </form>

            <p className="mt-6 text-xs text-zinc-600">No spam. Takes 2 minutes. GitHub App only.</p>
          </>
        ) : (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="py-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-black">✓</div>
            <h3 className="mt-6 text-2xl font-semibold text-white">You&apos;re in.</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-zinc-400">We&apos;ll email {email} when your SDKs are ready. Picket is already watching — keep shipping.</p>
          </motion.div>
        )}
      </div>
    </section>
  );
}

function FooterMinimal() {
  return (
    <footer className="border-t border-zinc-900 bg-[#080808]">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 sm:flex-row">
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-bold text-black">P</span>
          <span className="font-medium text-zinc-300">Picket</span>
          <span className="text-zinc-700">· Invisible, until it ships your fix.</span>
        </div>
        <div className="flex items-center gap-6 text-xs tracking-wide text-zinc-500">
          <a href="/docs" className="hover:text-zinc-300">Docs</a>
          <a href="#" className="hover:text-zinc-300">Privacy</a>
          <a href="#" className="hover:text-zinc-300">X / Twitter</a>
        </div>
      </div>
    </footer>
  );
}

/* icons */
function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}
function WrenchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L15 12l-3-3 2.7-2.7z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
