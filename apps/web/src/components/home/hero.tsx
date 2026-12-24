"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, SdkMark } from "@/components/icons";
import { EASE } from "@/components/reveal";

const HERO_SDKS = [
  { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" },
  { id: "gemini", name: "Google Gemini" },
  { id: "every", name: "every SDK" },
];

const STARS = Array.from({ length: 64 }, (_, i) => {
  const x = (i * 37.7 + 11) % 100;
  const y = (i * 53.3 + 7) % 78;
  const size = i % 7 === 0 ? 2.4 : i % 3 === 0 ? 1.6 : 1;
  const duration = 3.2 + ((i * 13) % 40) / 10;
  const delay = ((i * 29) % 50) / 10;
  return { x, y, size, duration, delay };
});

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden pb-[190px] pt-12 sm:pb-[220px] sm:pt-16">
      <HeroBackdrop />

      <div className="relative mx-auto w-full max-w-[980px] px-5 text-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.08, ease: EASE }}
        >
          <Link
            href="/docs#supported-sdks"
            className="group inline-flex items-center gap-2.5 rounded-full border border-[#f6eaff]/[0.14] bg-[#17141c]/70 px-3.5 py-1.5 text-[12.5px] font-medium text-[#d4cedd] shadow-[inset_0_1px_rgba(255,255,255,0.07)] backdrop-blur transition-colors hover:border-[#d6b8fc]/35 hover:text-white"
          >
            <span className="text-[#d6b8fc]">Private beta</span>
            <span className="h-3 w-px bg-[#f6eaff]/20" />
            <span>Python + TS/JS parity is live</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#9d95a8] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-white" />
          </Link>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.18, ease: EASE }}
          className="mx-auto mt-7 max-w-[880px] text-[clamp(34px,7.2vw,84px)] font-[570] leading-[1.05] tracking-[-0.048em] text-white"
        >
          <span className="block">Picket keeps up with</span>
          <span className="mt-1 flex h-[1.16em] items-center justify-center">
            <RotatingSdk />
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.32, ease: EASE }}
          className="mx-auto mt-5 max-w-[600px] text-balance text-[15.5px] leading-[1.65] text-[#d4cedd] sm:text-[18px]"
        >
          Picket watches the SDKs and packages your product depends on — starting with fast-moving AI SDKs — maps each
          upstream breaking change to the call sites it actually affects, and delivers a focused, validated fix to
          GitHub for your team to review.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.44, ease: EASE }}
          className="mx-auto mt-8 flex w-full max-w-[340px] flex-col items-stretch justify-center gap-2.5 sm:max-w-none sm:flex-row sm:items-center"
        >
          <a href="#enquire" className="btn-primary group px-6">
            Request early access
            <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" />
          </a>
          <a href="#inside" className="btn-secondary px-6">
            See how it works
            <ArrowRight />
          </a>
        </motion.div>

        <motion.dl
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.56, ease: EASE }}
          aria-label="Picket facts"
          className="relative mx-auto mt-7 grid w-full max-w-[420px] grid-cols-2 items-center divide-x divide-[#d6b8fc]/20 text-center"
        >
          <div className="flex flex-col-reverse gap-0.5 px-4">
            <dt className="text-[12px] uppercase tracking-[0.12em] text-[#9d95a8]">languages</dt>
            <dd className="text-[14px] font-semibold text-[#f6f4f8] sm:text-[15px]">Python · TS/JS</dd>
          </div>
          <div className="flex flex-col-reverse gap-0.5 px-4">
            <dt className="text-[12px] uppercase tracking-[0.12em] text-[#9d95a8]">delivery default</dt>
            <dd className="text-[14px] font-semibold text-[#f6f4f8] sm:text-[15px]">Notify-only</dd>
          </div>
        </motion.dl>
      </div>
    </section>
  );
}

function RotatingSdk() {
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!inView || reduce) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % HERO_SDKS.length);
    }, 2800);
    return () => window.clearInterval(id);
  }, [inView, reduce]);

  const sdk = HERO_SDKS[index];

  return (
    <span ref={ref} className="inline-flex items-center justify-center" aria-live="off">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={sdk.id}
          initial={reduce ? false : { opacity: 0, y: 18, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={reduce ? undefined : { opacity: 0, y: -16, filter: "blur(4px)" }}
          transition={{ duration: 0.28, ease: EASE }}
          className="inline-flex items-center gap-[0.22em] whitespace-nowrap bg-gradient-to-b from-white via-white to-[#d9c7f5] bg-clip-text text-transparent"
        >
          <SdkMark id={sdk.id} className="h-[0.86em] w-[0.86em] text-[1em]" />
          <span>{sdk.name}</span>
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function HeroBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden [mask-image:linear-gradient(to_bottom,black_0%,black_78%,transparent_100%)]"
    >
      <div className="absolute inset-0 bg-[#08060d]" />
      <div className="absolute inset-0 bg-[radial-gradient(115%_85%_at_50%_-12%,rgba(100,62,152,0.5),rgba(40,26,64,0.25)_42%,transparent_68%),radial-gradient(80%_55%_at_50%_105%,rgba(114,65,181,0.42),transparent_65%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(246,234,255,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(246,234,255,0.045)_1px,transparent_1px)] bg-[size:76px_76px] [mask-image:radial-gradient(ellipse_72%_62%_at_50%_16%,#000_28%,transparent_82%)]" />

      <div className="absolute inset-0">
        {STARS.map((s, i) => (
          <span
            key={i}
            className="animate-twinkle absolute rounded-full bg-white"
            style={{
              left: `${s.x}%`,
              top: `${s.y}%`,
              width: s.size,
              height: s.size,
              opacity: 0.5,
              ["--twinkle-duration" as string]: `${s.duration}s`,
              ["--twinkle-delay" as string]: `${s.delay}s`,
            }}
          />
        ))}
      </div>

      {/* orbital arcs */}
      <svg className="absolute left-1/2 top-[34%] h-[520px] w-[1500px] -translate-x-1/2 opacity-60" viewBox="0 0 1500 520" fill="none">
        <ellipse cx="750" cy="260" rx="640" ry="180" stroke="url(#orbit-stroke)" strokeWidth="1" />
        <ellipse cx="750" cy="260" rx="500" ry="136" stroke="url(#orbit-stroke)" strokeWidth="1" strokeDasharray="3 8" />
        <circle r="4" fill="#d6b8fc">
          <animateMotion dur="14s" repeatCount="indefinite" path="M 110 260 A 640 180 0 1 1 1390 260 A 640 180 0 1 1 110 260" />
        </circle>
        <defs>
          <linearGradient id="orbit-stroke" x1="110" y1="260" x2="1390" y2="260" gradientUnits="userSpaceOnUse">
            <stop stopColor="#d6b8fc" stopOpacity="0" />
            <stop offset="0.5" stopColor="#d6b8fc" stopOpacity="0.45" />
            <stop offset="1" stopColor="#d6b8fc" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* planet horizon */}
      <div className="absolute left-1/2 top-[63%] h-[980px] w-[1700px] -translate-x-1/2 rounded-[100%] border-t border-[#e3ceff]/30 bg-[radial-gradient(ellipse_at_50%_0%,rgba(196,164,244,0.28),rgba(74,46,112,0.22)_28%,rgba(19,14,28,0.75)_56%,#0b0810_78%)] shadow-[0_-50px_140px_-30px_rgba(166,122,224,0.55)]" />
      <div className="absolute left-1/2 top-[63%] h-[980px] w-[1700px] -translate-x-1/2 rounded-[100%] bg-[repeating-linear-gradient(to_bottom,transparent_0_54px,rgba(214,184,252,0.07)_54px_55px)] [mask-image:linear-gradient(to_bottom,black,transparent_45%)]" />

      <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-b from-transparent to-[#120f17]" />
    </div>
  );
}
