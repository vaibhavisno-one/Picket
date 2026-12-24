"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useInView } from "framer-motion";
import { ArrowRight, CheckIcon } from "@/components/icons";
import { EASE, Reveal } from "@/components/reveal";

const CHECKS = [
  { title: "Patch applies cleanly", note: "git apply --check in isolation" },
  { title: "Syntax parses", note: "Python / TypeScript AST" },
  { title: "Diff stays scoped", note: "no unrelated edits or secrets" },
  { title: "Existing tests", note: "pytest · vitest detected" },
  { title: "Second opinion", note: "independent model pass" },
];

export function ValidatorSection() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });

  return (
    <section id="validator" className="relative mx-auto w-full max-w-[1180px] px-5 py-16 sm:px-8 sm:py-24">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-20">
        <Reveal>
          <p className="eyebrow">Patch validator</p>
          <h2 className="mt-3 text-[clamp(34px,4.6vw,68px)] font-[560] leading-[1.04] tracking-[-0.045em] text-white">
            A fixer that checks its own work.
          </h2>
          <p className="mt-5 max-w-[40ch] text-[16px] leading-[1.65] text-[#bcb6c4]">
            Every proposed patch runs through five checks before delivery. If a patch cannot apply cleanly, fails a
            check, or the independent second opinion is unconvinced, Picket downgrades to notify-only instead of
            shipping noise.
          </p>
          <ul className="mt-7 space-y-3">
            {[
              "No silent merges — a human always reviews the diff.",
              "Deterministic checks wrap every model-assisted step.",
              "Failed validation becomes a clean report, never a broken PR.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-[14.5px] leading-[1.55] text-[#d4cedd]">
                <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-[#d6b8fc]/25 bg-[#d6b8fc]/10 text-[#d6b8fc]">
                  <CheckIcon width={11} height={11} />
                </span>
                {item}
              </li>
            ))}
          </ul>
          <Link href="/docs#auto-fix" className="btn-secondary group mt-8 px-6">
            Read the fix docs
            <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </Reveal>

        <Reveal delay={0.12}>
          <div ref={ref} className="relative">
            <div className="pointer-events-none absolute -inset-8 -z-10 rounded-[40px] bg-[radial-gradient(ellipse_at_center,rgba(114,65,181,0.24),transparent_68%)] blur-2xl" />
            <div className="overflow-hidden rounded-[20px] border border-[#f6eaff]/[0.12] bg-[#151219] shadow-[0_40px_90px_-40px_rgba(0,0,0,0.95)]">
              <div className="flex items-center justify-between border-b border-[#36313c] bg-[#17141c] px-4 py-3">
                <span className="flex items-center gap-2 font-mono text-[11.5px] text-[#e6e1ee]">
                  <span className="h-2 w-2 rounded-full bg-[#d6b8fc] animate-pulse-dot" />
                  patch-validator
                </span>
                <span className="font-mono text-[10px] text-[#8d8599]">run #482</span>
              </div>

              <div className="p-4 sm:p-5">
                <div className="rounded-xl border border-[#2f2a38] bg-[#0f0d15] p-4 font-mono text-[11.5px] leading-6 sm:text-[12px]">
                  <p className="text-[#8d8599]">src/ai/chat.ts</p>
                  <p className="text-[#ff9eaa]">− client.chat.completions.create({"{"} model: &quot;gpt-5&quot; {"}"})</p>
                  <p className="text-[#8fe3c0]">+ client.chat.completions.create({"{"} model_name: &quot;gpt-5&quot; {"}"})</p>
                  <div className="my-2 border-t border-dashed border-[#2f2a38]" />
                  <p className="text-[#8d8599]">app/llm/router.py</p>
                  <p className="text-[#ff9eaa]">−   model=model,</p>
                  <p className="text-[#8fe3c0]">+   model_name=model,</p>
                </div>

                <div className="mt-4 space-y-2">
                  {CHECKS.map((c, i) => (
                    <motion.div
                      key={c.title}
                      initial={{ opacity: 0, x: -10 }}
                      animate={inView ? { opacity: 1, x: 0 } : {}}
                      transition={{ delay: 0.15 + i * 0.12, duration: 0.4, ease: EASE }}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#302a3a] bg-[#17141c] px-3.5 py-2.5"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-[#7ee2b8]/15 text-[#8fe3c0]">
                          <CheckIcon width={11} height={11} />
                        </span>
                        <span className="truncate text-[12.5px] font-medium text-[#e6e1ee]">{c.title}</span>
                      </span>
                      <span className="hidden truncate font-mono text-[10px] text-[#8d8599] sm:block">{c.note}</span>
                    </motion.div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6b8fc]/25 bg-[#d6b8fc]/[0.06] px-3.5 py-2.5">
                  <span className="font-mono text-[10.5px] text-[#e3d2fb]">5 / 5 checks passed · validator: verified</span>
                  <span className="font-mono text-[10px] text-[#9d95a8]">failure → notify-only</span>
                </div>
              </div>
            </div>

            <motion.span
              initial={{ opacity: 0, scale: 0.8, rotate: -14 }}
              animate={inView ? { opacity: 1, scale: 1, rotate: -5 } : {}}
              transition={{ delay: 0.85, duration: 0.45, ease: EASE }}
              className="absolute -bottom-4 -left-3 hidden items-center gap-1.5 rounded-full border border-[#d6b8fc]/30 bg-[#241d31] px-3.5 py-2 font-mono text-[10.5px] font-semibold text-[#e9dbfd] shadow-[0_16px_40px_-16px_rgba(0,0,0,0.9)] sm:inline-flex"
            >
              <CheckIcon className="text-[#8fe3c0]" /> second opinion attached
            </motion.span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
