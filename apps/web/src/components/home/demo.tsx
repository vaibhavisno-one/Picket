"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { CheckIcon } from "@/components/icons";
import { EASE } from "@/components/reveal";

const STAGES = [
  {
    key: "detect",
    label: "Detect",
    title: "Release watched",
    desc: "Picket polls npm, PyPI, and GitHub Releases for configured SDKs, extracts the published API surface, and diffs the real signatures.",
    chip: "heuristic + LLM fallback · audit-logged",
  },
  {
    key: "map",
    label: "Map",
    title: "Call sites mapped",
    desc: "The code index built from your default branch is cross-referenced. Only files that call the changed SDK symbol match.",
    chip: "ts-morph + Python AST · Postgres index",
  },
  {
    key: "validate",
    label: "Validate",
    title: "Patch checked",
    desc: "A language adapter rewrites each call site. Five checks and an independent second model review the proposed patch.",
    chip: "failed checks downgrade to notify-only",
  },
  {
    key: "deliver",
    label: "Deliver",
    title: "Delivery opened",
    desc: "The evidence, affected files, and proposed patch land in GitHub. Nothing merges without your team.",
    chip: "idempotent delivery · auto-PR is opt-in",
  },
] as const;

const STAGE_DURATION = 4200;

export function DemoSection() {
  const frameRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: frameRef, offset: ["start end", "end start"] });
  const rotateX = useTransform(
    scrollYProgress,
    [0, 0.32, 0.68, 1],
    reduce ? [0, 0, 0, 0] : [11, 0, 0, -9],
  );
  const scale = useTransform(scrollYProgress, [0, 0.32, 0.68, 1], reduce ? [1, 1, 1, 1] : [0.955, 1, 1, 0.955]);

  return (
    <section id="demo" className="relative z-10 mx-auto mt-[-160px] w-full max-w-[1240px] px-4 pb-16 sm:mt-[-190px] sm:px-6 sm:pb-24">
      <div className="pointer-events-none absolute inset-x-10 bottom-10 -z-10 h-[60%] rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(114,65,181,0.28),transparent_68%)] blur-3xl" />
      <motion.div
        ref={frameRef}
        style={{ rotateX, scale, transformPerspective: 1500, transformOrigin: "center 72%" }}
        className="relative"
      >
        <DemoFilm />
      </motion.div>
      <p className="mt-5 text-center font-mono text-[11px] uppercase tracking-[0.18em] text-[#8d8599]">
        An upstream SDK change lands in the wild → a validated delivery appears on GitHub
      </p>
    </section>
  );
}

function DemoFilm() {
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [mode, setMode] = useState<"issue" | "pr">("issue");
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.3 });
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!playing || !inView || reduce) return;
    const id = window.setInterval(() => setStage((s) => (s + 1) % STAGES.length), STAGE_DURATION);
    return () => window.clearInterval(id);
  }, [playing, inView, reduce, stage]);

  const current = STAGES[stage];

  return (
    <div
      ref={ref}
      className="overflow-hidden rounded-[20px] border border-[#f6eaff]/[0.14] bg-[#131019] shadow-[0_0_0_1px_rgba(0,0,0,0.6),0_50px_120px_-40px_rgba(0,0,0,0.95),0_0_80px_-30px_rgba(114,65,181,0.45)] sm:rounded-[24px]"
    >
      {/* top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#36313c] bg-[#17141c] px-3.5 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="hidden items-center gap-1.5 sm:flex">
            <span className="h-2.5 w-2.5 rounded-full bg-[#4a4254]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#4a4254]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#4a4254]" />
          </div>
          <span className="flex items-center gap-2 truncate font-mono text-[11.5px] text-[#bcb6c4]">
            <span className="flex h-4 w-4 flex-none items-center justify-center rounded-[5px] bg-gradient-to-br from-[#d6b8fc] to-[#4b2d7c] text-[8px] font-bold text-white">
              P
            </span>
            acme/ai-app
            <span className="text-[#6f6879]">·</span>
            <span className="text-[#8d8599]">live run</span>
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-[#36313c] bg-[#120f17] p-1 text-[11.5px] font-medium">
          <button
            type="button"
            onClick={() => {
              setMode("issue");
              setStage(3);
            }}
            className={`relative rounded-full px-3 py-1 transition-colors ${mode === "issue" ? "text-[#120f17]" : "text-[#9d95a8] hover:text-white"}`}
          >
            {mode === "issue" && (
              <motion.span layoutId="demo-mode-pill" className="absolute inset-0 rounded-full bg-[#d6b8fc]" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
            )}
            <span className="relative">Notify-only</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("pr");
              setStage(3);
            }}
            className={`relative rounded-full px-3 py-1 transition-colors ${mode === "pr" ? "text-white" : "text-[#9d95a8] hover:text-white"}`}
          >
            {mode === "pr" && (
              <motion.span layoutId="demo-mode-pill" className="absolute inset-0 rounded-full bg-[#7241b5]" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
            )}
            <span className="relative">Auto-PR</span>
          </button>
        </div>
      </div>

      {/* body */}
      <div className="relative grid bg-[radial-gradient(80%_80%_at_85%_10%,rgba(114,65,181,0.16),transparent_60%)] lg:grid-cols-[0.92fr_1.08fr]">
        {/* left: pipeline */}
        <div className="border-b border-[#36313c] p-3.5 sm:p-5 lg:border-b-0 lg:border-r">
          <div className="mb-3 flex items-center gap-2 px-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[#7ee2b8] shadow-[0_0_10px_rgba(126,226,184,0.9)] animate-pulse-dot" />
            <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#9d95a8]">picket pipeline</span>
          </div>

          <div className="space-y-1.5">
            {STAGES.map((s, i) => {
              const active = i === stage;
              const done = i < stage;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setStage(i)}
                  aria-current={active ? "step" : undefined}
                  className={`block w-full rounded-2xl border px-3.5 py-3 text-left transition-all duration-300 ${
                    active
                      ? "border-[#d6b8fc]/35 bg-[#221b2d] shadow-[0_12px_36px_-18px_rgba(214,184,252,0.45)]"
                      : "border-transparent hover:border-[#36313c] hover:bg-[#1a1620]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-7 w-7 flex-none items-center justify-center rounded-full border text-[11px] font-semibold transition-colors ${
                        active
                          ? "border-[#d6b8fc] bg-[#d6b8fc] text-[#120f17]"
                          : done
                            ? "border-[#7ee2b8]/40 bg-[#7ee2b8]/10 text-[#9be8c7]"
                            : "border-[#3f3849] bg-[#17141c] text-[#8d8599]"
                      }`}
                    >
                      {done ? <CheckIcon /> : String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[13.5px] font-semibold ${active ? "text-white" : "text-[#d4cedd]"}`}>{s.title}</span>
                        <span className={`font-mono text-[10px] uppercase tracking-[0.14em] ${active ? "text-[#d6b8fc]" : "text-[#6f6879]"}`}>{s.label}</span>
                      </div>
                    </div>
                  </div>
                  <AnimatePresence initial={false}>
                    {active && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <p className="mt-2 pl-10 text-[12.5px] leading-[1.55] text-[#bcb6c4]">{s.desc}</p>
                        <span className="ml-10 mt-2.5 inline-flex rounded-full border border-[#f6eaff]/10 bg-[#120f17]/70 px-2.5 py-1 font-mono text-[10px] text-[#9d95a8]">
                          {s.chip}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </button>
              );
            })}
          </div>
        </div>

        {/* right: visual stage */}
        <div className="relative min-h-[360px] p-3.5 sm:min-h-[400px] sm:p-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.key + (stage === 3 ? mode : "")}
              initial={reduce ? false : { opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? undefined : { opacity: 0, y: -10, scale: 0.99 }}
              transition={{ duration: 0.3, ease: EASE }}
              className="h-full"
            >
              {stage === 0 && <DetectPane />}
              {stage === 1 && <MapPane />}
              {stage === 2 && <ValidatePane />}
              {stage === 3 && <DeliverPane mode={mode} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* bottom controls */}
      <div className="flex flex-wrap items-center gap-3 border-t border-[#36313c] bg-[#151219] px-3.5 py-3 sm:px-5">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pause demo" : "Play demo"}
          className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-[#f6eaff]/20 bg-[#26222d] text-[#f6f4f8] transition-colors hover:bg-[#342f3c]"
        >
          {playing ? (
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <polygon points="6 3 20 12 6 21 6 3" />
            </svg>
          )}
        </button>
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-2">
          {STAGES.map((s, i) => {
            const active = i === stage;
            const passed = i < stage;
            return (
              <button key={s.key} type="button" onClick={() => setStage(i)} className="group flex flex-col gap-1.5 text-left">
                <span className="relative h-[3px] w-full overflow-hidden rounded-full bg-[#36313c]">
                  {(active || passed) && (
                    <motion.span
                      key={active ? `${stage}-${playing}-${i}` : `done-${i}`}
                      initial={{ width: active ? (passed ? "100%" : "0%") : "100%" }}
                      animate={{ width: "100%" }}
                      transition={{ duration: active && playing && !reduce ? STAGE_DURATION / 1000 : 0.01, ease: "linear" }}
                      className={`absolute inset-y-0 left-0 rounded-full ${passed ? "bg-[#7241b5]" : "bg-[#d6b8fc]"}`}
                    />
                  )}
                </span>
                <span className={`hidden text-[11px] font-medium transition-colors sm:block ${active ? "text-[#f6f4f8]" : "text-[#8d8599] group-hover:text-[#d4cedd]"}`}>
                  {String(i + 1).padStart(2, "0")} {s.label}
                </span>
              </button>
            );
          })}
        </div>
        <span className="hidden font-mono text-[10px] text-[#6f6879] md:inline">
          {playing && !reduce ? "playing automatically" : reduce ? "reduced motion" : "paused"}
        </span>
      </div>
    </div>
  );
}

function PaneHeading({ kicker, right }: { kicker: string; right?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#8d8599]">{kicker}</p>
      {right && <span className="font-mono text-[10px] text-[#d6b8fc]">{right}</span>}
    </div>
  );
}

function DetectPane() {
  return (
    <div>
      <PaneHeading kicker="release watcher · openai-python" right="classified" />
      <div className="rounded-2xl border border-[#36313c] bg-[#17141c] p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[13px] text-[#f6f4f8]">openai-python 6.29.0</p>
            <p className="mt-0.5 text-[11.5px] text-[#8d8599]">published to PyPI 4 min ago</p>
          </div>
          <span className="rounded-full border border-[#ff8a9a]/25 bg-[#ff8a9a]/10 px-2.5 py-1 text-[10.5px] font-semibold text-[#ffb3be]">breaking</span>
        </div>
        <div className="mt-3 rounded-xl border border-[#2f2a38] bg-[#0f0d15] p-3.5 font-mono text-[12px] leading-6">
          <p className="text-[#8d8599]">chat.completions.create</p>
          <p className="text-[#ff9eaa]">− model: string</p>
          <p className="text-[#8fe3c0]">+ model_name: string</p>
        </div>
        <p className="mt-3 text-[11.5px] leading-[1.55] text-[#9d95a8]">
          API surface extracted from the published wheel, then compared with the previous release.
        </p>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {["npm", "PyPI", "GitHub"].map((c) => (
          <div key={c} className="rounded-xl border border-[#2f2a38] bg-[#151219] px-2.5 py-2 text-center font-mono text-[10.5px] text-[#bcb6c4]">
            {c}
          </div>
        ))}
      </div>
    </div>
  );
}

function MapPane() {
  const files = [
    { path: "src/ai/chat.ts", line: "42", lang: "ts" },
    { path: "app/llm/router.py", line: "17", lang: "py" },
    { path: "services/support.py", line: "83", lang: "py" },
  ];
  return (
    <div>
      <PaneHeading kicker="code index · acme/ai-app" right="3 sites matched" />
      <div className="overflow-hidden rounded-2xl border border-[#36313c] bg-[#17141c]">
        <div className="flex items-center justify-between border-b border-[#36313c] px-4 py-2.5">
          <span className="font-mono text-[11px] text-[#bcb6c4]">indexed call sites</span>
          <span className="font-mono text-[10px] text-[#8d8599]">compareCommits · incremental</span>
        </div>
        <div className="divide-y divide-[#2b2634]">
          {files.map((f, i) => (
            <motion.div
              key={f.path}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.08 * i, duration: 0.3 }}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-5 w-5 flex-none items-center justify-center rounded-md bg-[#26222d] font-mono text-[9px] uppercase text-[#d6b8fc]">
                  {f.lang}
                </span>
                <span className="truncate font-mono text-[12px] text-[#ece8f1]">{f.path}</span>
              </div>
              <span className="font-mono text-[11px] text-[#8d8599]">:{f.line}</span>
            </motion.div>
          ))}
        </div>
        <div className="border-t border-[#36313c] bg-[#131019] px-4 py-3 font-mono text-[11px] text-[#9d95a8]">
          <span className="text-[#8fe3c0]">3</span> call sites · <span className="text-[#8d8599]">147 unrelated files ignored</span>
        </div>
      </div>
    </div>
  );
}

function ValidatePane() {
  const checks = ["Patch applies cleanly", "Syntax valid", "No unrelated edits", "Tests detected", "Second model opinion"];
  return (
    <div>
      <PaneHeading kicker="patch validator" right="5 / 5 passed" />
      <div className="rounded-2xl border border-[#36313c] bg-[#17141c] p-4">
        <div className="rounded-xl border border-[#2f2a38] bg-[#0f0d15] p-3.5 font-mono text-[11.5px] leading-6">
          <p className="text-[#8d8599]">src/ai/chat.ts</p>
          <p className="text-[#ff9eaa]">− client.chat.completions.create({"{"} model: &quot;gpt-5&quot; {"}"})</p>
          <p className="text-[#8fe3c0]">+ client.chat.completions.create({"{"} model_name: &quot;gpt-5&quot; {"}"})</p>
        </div>
        <div className="mt-3.5 space-y-2">
          {checks.map((c, i) => (
            <motion.div
              key={c}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.12, duration: 0.25 }}
              className="flex items-center justify-between text-[12px]"
            >
              <span className="flex items-center gap-2 text-[#d4cedd]">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#7ee2b8]/15 text-[#8fe3c0]">
                  <CheckIcon width={10} height={10} />
                </span>
                {c}
              </span>
              <span className="font-mono text-[10px] text-[#8d8599]">pass</span>
            </motion.div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between rounded-xl border border-[#d6b8fc]/25 bg-[#d6b8fc]/[0.07] px-3 py-2 text-[11.5px] text-[#e3d2fb]">
          <span>Validator result: verified</span>
          <span className="font-mono text-[10px]">fallback → notify-only</span>
        </div>
      </div>
    </div>
  );
}

function DeliverPane({ mode }: { mode: "issue" | "pr" }) {
  const isPr = mode === "pr";
  return (
    <div>
      <PaneHeading kicker={isPr ? "pull request · opt-in auto-pr" : "issue · notify-only"} right="awaiting human review" />
      <div className="overflow-hidden rounded-2xl border border-[#36313c] bg-[#17141c]">
        <div className="flex items-center justify-between border-b border-[#36313c] px-4 py-3">
          <span className="flex items-center gap-2 text-[12px] font-semibold text-[#f6f4f8]">
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${isPr ? "bg-[#7241b5] text-white" : "bg-[#7ee2b8]/15 text-[#8fe3c0]"}`}>
              {isPr ? "PR" : "!"}
            </span>
            {isPr ? "Pull request #482" : "Issue #482"}
          </span>
          <span className="flex items-center gap-1.5 rounded-full bg-[#7ee2b8]/10 px-2.5 py-1 text-[10.5px] font-semibold text-[#9be8c7] ring-1 ring-[#7ee2b8]/20">
            <span className="h-1.5 w-1.5 rounded-full bg-[#7ee2b8]" /> Open
          </span>
        </div>
        <div className="p-4">
          <p className="text-[13px] font-semibold leading-[1.4] text-white">
            fix(sdk): migrate openai chat.completions model → model_name
          </p>
          <p className="mt-1 text-[11.5px] text-[#8d8599]">opened by picket[bot] · 2 files · +4 −4</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {["picket", "automated", isPr ? "auto-pr" : "notify-only"].map((tag) => (
              <span key={tag} className="rounded-full border border-[#f6eaff]/10 bg-[#26222d] px-2.5 py-0.5 text-[10.5px] text-[#bcb6c4]">
                {tag}
              </span>
            ))}
          </div>
          <div className="mt-3.5 rounded-xl border border-[#2f2a38] bg-[#0f0d15] p-3 font-mono text-[11.5px] leading-6">
            <p className="text-[#8d8599]">Every call site using the old parameter:</p>
            <p className="text-[#ff9eaa]">− model: &quot;gpt-5&quot;,</p>
            <p className="text-[#8fe3c0]">+ model_name: &quot;gpt-5&quot;,</p>
          </div>
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <span className="text-[#9d95a8]">✓ Evidence, affected files, and patch attached</span>
            <span className="rounded-full bg-[#f6f4f8] px-3 py-1 text-[11px] font-semibold text-[#120f17]">Review</span>
          </div>
        </div>
        <div className="border-t border-[#36313c] bg-[#131019] px-4 py-2.5 text-[11px] text-[#9d95a8]">
          {isPr
            ? "Auto-PR stays disabled on new repositories until your team opts in."
            : "Notify-only is the default. Nothing merges without your team."}
        </div>
      </div>
    </div>
  );
}
