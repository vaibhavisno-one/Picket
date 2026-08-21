"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import {
  motion,
  useInView,
  useMotionValue,
  useMotionTemplate,
  useReducedMotion,
  useScroll,
  useSpring,
} from "framer-motion";

const EASE = [0.22, 1, 0.36, 1] as const;

export default function Home() {
  return (
    <div className="min-h-screen bg-white font-sans text-zinc-900 antialiased">
      <ScrollProgress />
      <Nav />
      <main>
        <Hero />
        <ChangelogTicker />
        <HowItWorks />
        <Showcase />
        <Vendors />
        <Waitlist />
      </main>
      <Footer />
    </div>
  );
}

/* ------------------------- scroll progress ------------------------- */

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    restDelta: 0.001,
  });
  return (
    <motion.div
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-[60] h-0.5 origin-left bg-gradient-to-r from-green-500 via-emerald-400 to-indigo-400"
    />
  );
}

/* ------------------------------ Nav ------------------------------ */

function Nav() {
  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="sticky top-0 z-50"
    >
      <div className="border-b border-zinc-100 bg-white/80 px-6 py-4 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
          <Logo />

          <nav className="hidden items-center gap-8 text-sm text-zinc-600 sm:flex">
            <NavLink href="#how">How it works</NavLink>
            <NavLink href="#showcase">See a fix</NavLink>
            <NavLink href="#vendors">Vendors</NavLink>
          </nav>

          <motion.a
            href="#waitlist"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            className="rounded-lg bg-green-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-green-600"
          >
            Join waitlist
          </motion.a>
        </div>
      </div>
    </motion.header>
  );
}

function Logo() {
  return (
    <a href="#" className="flex items-center gap-2">
      <motion.div
        whileHover={{ rotate: -10, scale: 1.05 }}
        transition={{ type: "spring", stiffness: 300 }}
        className="flex h-7 w-7 items-center justify-center"
      >
        <Image
          src="/logo.png"
          alt="Picket Logo"
          width={28}
          height={28}
          className="h-full w-full object-contain "
        />
      </motion.div>

      <span className="text-[15px] font-semibold tracking-tight">

      </span>
    </a>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      className="relative text-zinc-600 transition-colors hover:text-zinc-900 after:absolute after:-bottom-1 after:left-0 after:h-px after:w-0 after:bg-zinc-900 after:transition-all hover:after:w-full"
    >
      {children}
    </a>
  );
}

/* ------------------------------ Hero ------------------------------ */

function Hero() {
  const reduced = useReducedMotion();
  const mx = useMotionValue(-600);
  const my = useMotionValue(-600);
  const glowBg = useMotionTemplate`radial-gradient(600px circle at ${mx}px ${my}px, rgba(16,185,129,0.10), transparent 65%)`;

  return (
    <section
      className="relative overflow-hidden"
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set(e.clientX - r.left);
        my.set(e.clientY - r.top);
      }}
    >
      <BackgroundScene />
      <motion.div
        style={{ background: glowBg }}
        className="pointer-events-none absolute inset-0 z-0"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-6xl px-6 pb-24 pt-16 text-center sm:pt-24">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mx-auto inline-flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-medium text-green-700"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-pulse-dot absolute inline-flex h-full w-full rounded-full bg-green-500" />
          </span>
          Live &nbsp;&middot;&nbsp; watching openai/openai-python
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2, ease: EASE }}
          className="mx-auto mt-6 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight text-zinc-900 sm:text-6xl"
        >
          Changelogs move.
          <br />
          <span className="text-shimmer">Your codebase doesn&apos;t have to.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4, ease: EASE }}
          className="mx-auto mt-6 max-w-xl text-lg leading-8 text-zinc-600"
        >
          Picket reads every LLM provider changelog and rewrites your call sites
          before the break reaches production — then opens the pull request. Zero
          config. Zero archaeology. Just merged fixes.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.55, ease: EASE }}
          className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          <motion.a
            href="#waitlist"
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.98 }}
            className="w-full rounded-xl bg-green-500 px-7 py-3 text-sm font-medium text-white shadow-lg shadow-green-500/20 transition-colors hover:bg-green-600 sm:w-auto"
          >
            Join the waitlist
          </motion.a>
          <motion.a
            href="#showcase"
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.98 }}
            className="w-full rounded-xl border border-green-300 bg-white px-7 py-3 text-sm font-medium text-green-800 transition-colors hover:border-green-400 hover:bg-green-50 sm:w-auto"
          >
            See a real fix
          </motion.a>
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.75 }}
          className="mt-6 text-xs text-zinc-400"
        >
          The self-healing dependency bot &middot; 2-minute setup &middot; no credit card
        </motion.p>

        <HeroScene reduced={reduced} />
      </div>
    </section>
  );
}

function BackgroundScene() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <div className="animate-orb absolute -top-40 left-1/2 h-[520px] w-[840px] -translate-x-1/2 rounded-full bg-gradient-to-br from-green-100 via-blue-50 to-transparent blur-3xl" />
      <div className="animate-orb-slow absolute right-[-6rem] top-48 h-72 w-72 rounded-full bg-indigo-100/70 blur-3xl" />
      <div className="animate-orb absolute bottom-[-4rem] left-[-6rem] h-72 w-72 rounded-full bg-emerald-50 blur-3xl" />
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgb(0 0 0 / 0.06) 1px, transparent 0)",
          backgroundSize: "28px 28px",
          maskImage:
            "radial-gradient(ellipse 70% 55% at 50% 0%, black, transparent)",
          WebkitMaskImage:
            "radial-gradient(ellipse 70% 55% at 50% 0%, black, transparent)",
        }}
      />
    </div>
  );
}

/* ---------------------- hero animated scene ---------------------- */

function HeroScene({ reduced }: { reduced: boolean | null }) {
  return (
    <div className="relative mx-auto mt-20 max-w-3xl">
      <FloatingCard
        className="animate-float-a -left-8 top-16 z-20 hidden lg:-left-24 lg:block"
        delay={0.9}
        reduced={reduced}
        label="openai-python v1.60.0"
        accent="red"
        lines={[
          "BREAKING: completions.create →",
          "chat.completions.create",
        ]}
      />
      <FloatingCard
        className="animate-float-b -right-8 top-40 z-20 hidden lg:-right-24 lg:block"
        delay={1.15}
        reduced={reduced}
        label="anthropic-sdk v0.27.0"
        accent="amber"
        lines={["BREAKING: auth header now", "requires 'Bearer ' prefix"]}
      />

      <div className="relative">
        <svg
          className="pointer-events-none absolute inset-0 -z-0 h-full w-full"
          aria-hidden="true"
        >
          <path
            d="M -40 140 Q 140 40 320 80"
            fill="none"
            stroke="#10b981"
            strokeWidth="1.5"
            className="dash-flow"
            opacity="0.5"
          />
          <path
            d="M 500 190 Q 400 300 340 260"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1.5"
            className="dash-flow"
            opacity="0.5"
          />
        </svg>
        <motion.div
          initial={{ opacity: 0, y: 48 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.7, ease: EASE }}
        >
          <PRCard inHero />
        </motion.div>
      </div>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.4, duration: 0.6 }}
        className="mt-6 text-xs font-medium uppercase tracking-widest text-zinc-400"
      >
        A change lands in the wild &rarr; a fix lands on your pull request
      </motion.p>
    </div>
  );
}

function FloatingCard({
  className,
  label,
  lines,
  accent,
  reduced,
  delay,
}: {
  className?: string;
  label: string;
  lines: string[];
  accent: "red" | "amber";
  reduced: boolean | null;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay }}
      className={`absolute ${className}`}
      whileHover={{ y: -6, rotate: reduced ? 0 : -1 }}
    >
      <div className="w-64 rounded-xl border border-zinc-200 bg-white shadow-xl shadow-zinc-900/10">
        <div className="flex items-center justify-between border-b border-zinc-100 px-3.5 py-2">
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-700">
            <GithubIcon className="h-3.5 w-3.5 text-zinc-500" />
            {label}
          </span>
          <span
            className={`h-1.5 w-1.5 rounded-full ${accent === "red" ? "bg-red-500" : "bg-amber-500"
              } animate-pulse-dot`}
          />
        </div>
        <div className="px-3.5 py-3 text-left">
          {lines.map((l, i) => (
            <p key={i} className={`font-mono text-[11px] leading-5 ${i === 0 ? "font-semibold text-zinc-900" : "text-zinc-500"}`}>
              {l}
            </p>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

/* --------------------------- PR screenshot --------------------------- */

const DIFF_LINES = [
  { type: "context", text: '  client = OpenAI(' },
  { type: "removed", text: '-    api_key=os.getenv("OPENAI_API_KEY"),' },
  { type: "removed", text: '-    model="gpt-4",' },
  { type: "added", text: '+    model="gpt-4o-mini",' },
  { type: "removed", text: '-    temperature=0.9,' },
  { type: "added", text: '+    temperature=0.7,  # moved to config' },
  { type: "context", text: "  )" },
  { type: "removed", text: '-  resp = client.completions.create(...)' },
  { type: "added", text: '+  resp = client.chat.completions.create(...)' },
];

function PRCard({ inHero = false }: { inHero?: boolean }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });
  const active = inHero || isInView;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.8, ease: EASE }}
      whileHover={{ y: -4 }}
      className="relative rounded-2xl border border-zinc-200 bg-white text-left shadow-2xl shadow-zinc-900/10 transition-shadow hover:shadow-3xl"
    >
      <div className="flex items-center gap-2 border-b border-zinc-100 px-5 py-3.5">
        <span className="h-3 w-3 rounded-full bg-zinc-200" />
        <span className="h-3 w-3 rounded-full bg-zinc-200" />
        <span className="h-3 w-3 rounded-full bg-zinc-200" />
        <div className="ml-3 flex items-center gap-2 text-xs text-zinc-400">
          <GithubIcon className="h-3.5 w-3.5 text-zinc-500" />
          picket[bot] &middot; github.com
        </div>
        <motion.span
          animate={reduced ? {} : { scale: [1, 1.04, 1] }}
          transition={{ duration: 2.4, repeat: Infinity }}
          className="ml-auto rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700"
        >
          ● Open
        </motion.span>
      </div>

      <div className="px-5 py-4">
        <p className="text-sm font-medium text-zinc-900">
          fix(sdk): migrate to openai v4 chat completions API
        </p>
        <p className="mt-0.5 text-xs text-zinc-400">
          Automated by Picket &middot; 2 files changed &middot; breaking change in openai v4.0.0
        </p>
      </div>

      <div className="border-t border-zinc-100">
        {DIFF_LINES.map((line, i) => (
          <DiffLine key={i} line={line} index={i} active={active} />
        ))}
      </div>

      <div className="flex items-center border-t border-zinc-100 px-5 py-2.5">
        <motion.span
          initial={{ opacity: 0 }}
          animate={active ? { opacity: 1 } : {}}
          transition={{ delay: reduced ? 0 : 0.9 }}
          className="text-xs text-zinc-400"
        >
          ✓ Tests pass &middot; ready for one-click merge
        </motion.span>
        <div className="ml-auto flex items-center gap-1.5">
          <StatusDot className="animate-pulse-dot bg-green-500" d={0} />
          <StatusDot className="animate-pulse-dot bg-green-500" d={0.2} />
          <StatusDot className="animate-pulse-dot bg-green-500" d={0.4} />
          <span className="ml-1 text-xs text-zinc-500">2 review checks</span>
        </div>
      </div>
    </motion.div>
  );
}

function StatusDot({ className, d }: { className: string; d: number }) {
  return (
    <span
      className={`h-1.5 w-1.5 rounded-full ${className}`}
      style={{ animationDelay: `${d}s` }}
    />
  );
}

function DiffLine({
  line,
  index,
  active,
}: {
  line: { type: string; text: string };
  index: number;
  active: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: "-40px" });

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, x: -8 }}
      animate={active || isInView ? { opacity: 1, x: 0 } : {}}
      transition={{ duration: 0.35, delay: index * 0.05 }}
      className={`flex items-center gap-3 px-5 py-1 font-mono text-xs ${stylesFor(line.type)}`}
    >
      <span className="w-4 select-none opacity-50">
        {line.type === "added" ? "+" : line.type === "removed" ? "−" : " "}
      </span>
      <span className="truncate">{line.text}</span>
    </motion.div>
  );
}

function stylesFor(type: string) {
  switch (type) {
    case "added":
      return "bg-green-50 text-green-800";
    case "removed":
      return "bg-red-50 text-red-700";
    default:
      return "bg-transparent text-zinc-600";
  }
}

/* ------------------------- changelog ticker ------------------------- */

const TICKER_ITEMS = [
  { vendor: "openai", text: "v4.0.0 — completions API deprecated", kind: "breaking" },
  { vendor: "anthropic", text: "v0.27.0 — new auth header format", kind: "breaking" },
  { vendor: "google", text: "v5.1.0 — generateContent renamed", kind: "breaking" },
  { vendor: "mistral", text: "v1.2.0 — chat stream shape changed", kind: "breaking" },
  { vendor: "openai", text: "v4.1.0 — assistant tools signature change", kind: "breaking" },
  { vendor: "groq", text: "v0.9.0 — retry defaults updated", kind: "minor" },
  { vendor: "cohere", text: "v3.0.0 — embed endpoints merged", kind: "breaking" },
  { vendor: "anthropic", text: "v0.28.0 — thinking blocks added", kind: "minor" },
];

function ChangelogTicker() {
  return (
    <FadeInSection className="border-y border-zinc-100 bg-zinc-50/70 py-5">
      <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-white to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-white to-transparent" />
        <div className="animate-marquee flex w-max items-center gap-10 pr-10">
          {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, i) => (
            <div key={i} className="flex items-center gap-2.5 whitespace-nowrap">
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${item.kind === "breaking"
                  ? "bg-red-100 text-red-700"
                  : "bg-zinc-200 text-zinc-600"
                  }`}
              >
                {item.kind}
              </span>
              <span className="font-mono text-xs text-zinc-400">{item.vendor}</span>
              <span className="text-xs text-zinc-600">{item.text}</span>
              <span className="pl-6 text-zinc-300">→</span>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-zinc-400">
        The firehose Picket reads for you every day — so your repo doesn&apos;t have to.
      </p>
    </FadeInSection>
  );
}

/* ---------------------------- How it works ---------------------------- */

function HowItWorks() {
  return (
    <FadeInSection id="how" className="mx-auto max-w-6xl px-6 py-24">
      <div className="mx-auto max-w-2xl text-center">
        <SectionLabel>How it works</SectionLabel>
        <SectionTitle>
          Set it up once. <span className="text-shimmer">It patches forever.</span>
        </SectionTitle>
        <SectionText>
          No config files. No CI edits. No learning a new DSL. And no AI
          gimmick — the watcher, the diff, the fix generator, the PR. None of it
          cares whether the SDK talks to an LLM. It only cares that the target
          publishes a changelog and breaks things.
        </SectionText>
      </div>

      <Pipeline />

      <div className="mx-auto mt-14 grid max-w-4xl gap-6 sm:grid-cols-4">
        <StepCard
          n="01"
          icon="plug"
          title="Connect"
          desc="Install the GitHub App and pick the repos that use LLM SDKs."
          delay={0}
        />
        <StepCard
          n="02"
          icon="eye"
          title="Watch"
          desc="We monitor changelogs, release notes, and deprecations around the clock."
          delay={0.1}
        />
        <StepCard
          n="03"
          icon="wrench"
          title="Patch"
          desc="When a break lands, we scaffold the minimal fix against your real code."
          delay={0.2}
        />
        <StepCard
          n="04"
          icon="merge"
          title="Merge"
          desc="A passing PR with a clear description. You review in seconds. Ship."
          delay={0.3}
        />
      </div>
    </FadeInSection>
  );
}

function Pipeline() {
  const reduced = useReducedMotion();
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  const nodes = [
    { label: "Changelog", sub: "vendor release notes", color: "text-red-500", icon: "note" },
    { label: "Picket", sub: "reads + maps breaks", color: "text-green-600", icon: "spark" },
    { label: "Diff", sub: "minimal migration", color: "text-indigo-500", icon: "code" },
    { label: "Pull request", sub: "opened for review", color: "text-emerald-500", icon: "merge" },
  ];

  return (
    <div className="mx-auto mt-12 max-w-4xl">
      <svg
        ref={ref}
        viewBox="0 0 800 150"
        className="w-full"
        fill="none"
      >
        <defs>
          <linearGradient id="pipelineGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="50%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <motion.path
          d="M 40 75 H 760"
          stroke="url(#pipelineGrad)"
          strokeWidth="2"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={inView ? { pathLength: 1 } : {}}
          transition={{ duration: reduced ? 0 : 1.6, ease: EASE, delay: 0.2 }}
        />
        {/* traveling pulse */}
        {!reduced && (
          <motion.circle
            r="5"
            fill="#10b981"
            initial={{ offsetDistance: "0%" }}
            animate={inView ? { offsetDistance: "100%" } : {}}
            transition={{ duration: 1.8, ease: "linear", repeat: Infinity, repeatDelay: 0.4 }}
            style={{ offsetPath: 'path("M 60 75 H 760")' }}
          />
        )}
        {nodes.map((node, i) => {
          const x = 80 + i * 220;
          return (
            <motion.g
              key={node.label}
              initial={{ opacity: 0, y: 10 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: reduced ? 0 : 0.35 + i * 0.18, duration: 0.5 }}
            >
              <circle cx={x} cy="75" r="26" fill="white" stroke="#e4e4e7" strokeWidth="1.5" />
              <circle cx={x} cy="75" r="30" className={node.color} fill="currentColor" opacity="0.12" />
              <g transform={`translate(${x - 12}, ${73 - 8})`}>
                <IconNode kind={node.icon} color={node.color} />
              </g>
            </motion.g>
          );
        })}
        {nodes.map((node, i) => (
          <motion.g
            key={`${node.label}-label`}
            initial={{ opacity: 0 }}
            animate={inView ? { opacity: 1 } : {}}
            transition={{ delay: reduced ? 0 : 0.5 + i * 0.18, duration: 0.4 }}
          >
            <text
              x={80 + i * 220}
              y="120"
              textAnchor="middle"
              fontSize="12"
              fontWeight="600"
              fill="#18181b"
            >
              {node.label}
            </text>
            <text
              x={80 + i * 220}
              y="136"
              textAnchor="middle"
              fontSize="9.5"
              fill="#71717a"
            >
              {node.sub}
            </text>
          </motion.g>
        ))}
      </svg>
      <div className="mt-4 flex justify-center gap-3 text-xs text-zinc-400">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse-dot" /> breaking release
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse-dot" /> fix built by Picket
        </span>
      </div>
    </div>
  );
}

/* ------------------------------ Showcase ------------------------------ */

function Showcase() {
  const points = [
    {
      title: "Sees the break, not just the bump",
      desc: "We diff changelogs against your actual usage — quiet minor releases never spam your queue, real breaks always land a PR.",
    },
    {
      title: "Fixes written in your style",
      desc: "Picket reads your imports and call sites, then writes the migration borrowing the patterns already in your codebase.",
    },
    {
      title: "A PR your reviewer will actually like",
      desc: "Small diff, green checks, and a description that explains the what and the why — no guessing required.",
    },
  ];

  return (
    <FadeInSection
      id="showcase"
      className="border-y border-zinc-100 bg-zinc-50/60 py-24"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-6 lg:grid-cols-2">
        <div>
          <SectionLabel>The payoff</SectionLabel>
          <SectionTitle>
            An actual PR, opened while you slept.
          </SectionTitle>
          <p className="mt-4 text-lg leading-8 text-zinc-600">
            openai 4.0.0 deprecated <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-sm text-zinc-800">completions</code> overnight. By morning, Picket had already read your repo and opened the migration.
          </p>
          <div className="mt-8 space-y-6">
            {points.map((p, i) => (
              <motion.div
                key={p.title}
                initial={{ opacity: 0, x: -16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.5, delay: i * 0.08, ease: EASE }}
                className="flex gap-3"
              >
                <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-green-100">
                  <CheckIcon />
                </span>
                <div>
                  <h4 className="font-medium text-zinc-900">{p.title}</h4>
                  <p className="mt-1 text-sm leading-6 text-zinc-600">{p.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
          <motion.a
            href="#waitlist"
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3, duration: 0.5 }}
            whileHover={{ y: -2 }}
            className="mt-10 inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-zinc-700"
          >
            Get the same bot
            <ArrowIcon />
          </motion.a>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 40, rotate: -1 }}
          whileInView={{ opacity: 1, y: 0, rotate: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.8, ease: EASE }}
          className="animate-float-b"
        >
          <PRCard />
        </motion.div>
      </div>
    </FadeInSection>
  );
}

/* ------------------------------ Vendors ------------------------------ */

function Vendors() {
  const groups = [
    {
      label: "Live today",
      note: "OpenAI SDKs are rolling out to waitlist teams now",
      items: [
        { name: "OpenAI", status: "active" as const, mark: "openai" as const },
      ],
    },
    {
      label: "In development",
      note: "Same footprint, next in the queue",
      items: [
        { name: "Anthropic", status: "soon" as const, mark: "anthropic" as const },
        { name: "Google", status: "soon" as const, mark: "google" as const },
        { name: "Mistral", status: "soon" as const, mark: "mistral" as const },
        { name: "Cohere", status: "soon" as const, mark: "cohere" as const },
        { name: "Groq", status: "soon" as const, mark: "groq" as const },
      ],
    },
    {
      label: "Next on the roadmap",
      note: "Same AI-app audience, equally brutal changelogs",
      items: [
        { name: "LangChain", status: "soon" as const, mark: "langchain" as const },
        { name: "Pinecone", status: "soon" as const, mark: "pinecone" as const },
        { name: "Qdrant", status: "soon" as const, mark: "qdrant" as const },
        { name: "Chroma", status: "soon" as const, mark: "chroma" as const },
        { name: "Weaviate", status: "soon" as const, mark: "weaviate" as const },
      ],
    },
  ];

  return (
    <FadeInSection id="vendors" className="mx-auto max-w-6xl px-6 py-24">
      <div className="mx-auto max-w-2xl text-center">
        <SectionLabel>Supported vendors</SectionLabel>
        <SectionTitle>One bot. Every dependency you ship against.</SectionTitle>
        <SectionText>
          LLM SDKs are where Picket starts, not where it stops. Any versioned
          package with a changelog is a candidate — pick where it goes next.
        </SectionText>
      </div>

      <div className="mt-14 space-y-12">
        {groups.map((group) => (
          <div key={group.label}>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.4, ease: EASE }}
              className="flex items-baseline justify-center gap-3"
            >
              <span className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
                {group.label}
              </span>
              <span className="hidden text-xs text-zinc-400 sm:inline">
                &middot; {group.note}
              </span>
            </motion.div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
              {group.items.map((v, i) => (
                <motion.div
                  key={v.name}
                  initial={{ opacity: 0, y: 16, scale: 0.95 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.4, delay: i * 0.07, ease: EASE }}
                  whileHover={{ y: -4, scale: 1.03 }}
                  className="group relative flex items-center gap-2.5 rounded-2xl border border-zinc-200 bg-white px-5 py-3.5 text-sm font-medium text-zinc-700 shadow-sm transition-shadow hover:shadow-lg"
                >
                  <VendorMark mark={v.mark} className="h-6 w-6" />
                  {v.name}
                  {v.status === "soon" ? (
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500 transition-colors group-hover:bg-zinc-200">
                      Soon
                    </span>
                  ) : (
                    <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-green-500 shadow ring-2 ring-white">
                      <CheckIcon className="h-2.5 w-2.5 text-white" />
                    </span>
                  )}
                </motion.div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-40px" }}
        transition={{ duration: 0.5, ease: EASE }}
        className="mx-auto mt-14 flex max-w-3xl flex-wrap items-center justify-center gap-3 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/60 px-6 py-5"
      >
        <span className="text-sm font-medium text-zinc-700">
          Your stack is a candidate? We pick targets by how often they break, who
          pays to not be broken by them, and how bad a botched fix hurts — not by
          how new they are.
        </span>
        <a
          href="#waitlist"
          className="text-sm font-semibold text-green-700 underline-offset-4 transition-colors hover:text-green-600 hover:underline"
        >
          Vote with your waitlist entry &rarr;
        </a>
      </motion.div>
    </FadeInSection>
  );
}

/* ------------------------------ Waitlist ------------------------------ */
function Waitlist() {
  const [submitted, setSubmitted] = useState(false);
  const [sdk, setSdk] = useState<string[]>([]);

  const sdkTags = ["OpenAI", "Anthropic", "Google", "Mistral", "Groq", "Else"];

  function toggleSdk(tag: string) {
    setSdk((cur) =>
      cur.includes(tag)
        ? cur.filter((t) => t !== tag)
        : [...cur, tag]
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
  }

  return (
    <FadeInSection>
      <div className="relative mx-auto max-w-5xl">

        {/* Soft glow extending outside the section */}
        <div
          className="pointer-events-none absolute -inset-12 -z-10 rounded-[60px] blur-3xl"
          style={{
            background: `
              radial-gradient(
                ellipse at 50% 20%,
                rgba(34, 197, 94, 0.14),
                transparent 55%
              ),
              radial-gradient(
                ellipse at 85% 100%,
                rgba(99, 102, 241, 0.10),
                transparent 45%
              )
            `,
          }}
        />

        {/* Main fading background */}
        <div
          className="relative overflow-hidden px-8 py-20 sm:px-12"
          style={{
            background: `
              radial-gradient(
                circle at 50% 0%,
                rgba(34, 197, 94, 0.14),
                transparent 55%
              ),
              radial-gradient(
                circle at 90% 100%,
                rgba(99, 102, 241, 0.09),
                transparent 45%
              ),
              rgba(244, 244, 245, 0.72)
            `,
            maskImage:
              "radial-gradient(ellipse 75% 80% at 50% 50%, black 52%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 75% 80% at 50% 50%, black 52%, transparent 100%)",
          }}
        >

          {/* Subtle dot pattern */}
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, rgb(255 255 255 / 0.10) 1px, transparent 0)",
              backgroundSize: "26px 26px",
              maskImage:
                "radial-gradient(ellipse 60% 60% at 50% 0%, black, transparent)",
              WebkitMaskImage:
                "radial-gradient(ellipse 60% 60% at 50% 0%, black, transparent)",
            }}
          />

          {/* Content */}
          <div className="relative z-10 text-center">

            {submitted ? (
              <SubmittedState />
            ) : (
              <>
                {/* Label */}
                <SectionLabel light>
                  Early access
                </SectionLabel>

                {/* Heading */}
                <h2 className="mx-auto mt-3 max-w-xl text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">
                  Never read a changelog by hand again.
                </h2>

                {/* Description */}
                <p className="mx-auto mt-4 max-w-md text-zinc-600">
                  Join the waitlist. Small teams go first, and the SDKs you
                  select below get prioritized next.
                </p>

                {/* Form */}
                <form
                  onSubmit={handleSubmit}
                  className="mx-auto mt-10 max-w-md space-y-3 text-left"
                >
                  {/* Email + Button */}
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <input
                      type="email"
                      required
                      placeholder="you@company.com"
                      className="
                        w-full
                        rounded-xl
                        border
                        border-zinc-700/70
                        bg-white/60
                        px-4
                        py-3
                        text-sm
                        text-zinc-900
                        placeholder-zinc-500
                        backdrop-blur
                        transition-all
                        focus:border-green-500
                        focus:bg-white/80
                        focus:outline-none
                        focus:ring-2
                        focus:ring-green-500/30
                      "
                    />

                    <motion.button
                      type="submit"
                      whileHover={{
                        scale: 1.03,
                        y: -1,
                      }}
                      whileTap={{
                        scale: 0.97,
                      }}
                      className="
                        w-full
                        whitespace-nowrap
                        rounded-xl
                        bg-green-500
                        px-6
                        py-3
                        text-sm
                        font-semibold
                        text-zinc-950
                        shadow-lg
                        shadow-green-500/20
                        transition-colors
                        hover:bg-green-400
                        sm:w-auto
                      "
                    >
                      Request access
                    </motion.button>
                  </div>

                  {/* Selected SDK message */}
                  {sdk.length > 0 && (
                    <motion.p
                      initial={{
                        opacity: 0,
                        height: 0,
                      }}
                      animate={{
                        opacity: 1,
                        height: "auto",
                      }}
                      className="text-xs font-medium text-zinc-700"
                    >
                      Picking it up — you&apos;ll get priority for:{" "}
                      {sdk.join(", ")}
                    </motion.p>
                  )}

                  {/* SDK selection */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {sdkTags.map((tag) => {
                      const on = sdk.includes(tag);

                      return (
                        <motion.button
                          key={tag}
                          type="button"
                          whileHover={{
                            scale: 1.05,
                          }}
                          whileTap={{
                            scale: 0.95,
                          }}
                          onClick={() => toggleSdk(tag)}
                          className={`
                            rounded-full
                            px-3
                            py-1.5
                            text-xs
                            font-medium
                            border 
                            border-zinc-300
                            transition-all
                            ${on
                              ? "bg-green-500 text-zinc-950 shadow-sm shadow-green-500/20"
                              : "bg-white/50 text-zinc-500 hover:bg-white/80"
                            }
                          `}
                        >
                          {tag}
                        </motion.button>
                      );
                    })}
                  </div>
                </form>

                {/* Disclaimer */}
                <p className="mt-6 text-xs text-zinc-500">
                  No spam. Unsubscribe anytime. By signing up you agree to our
                  terms.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </FadeInSection>
  );
}

function SubmittedState() {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={{ scale: 0.95, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
    >
      <motion.div
        initial={{ scale: 0 }}
        animate={reduced ? { scale: 1 } : { scale: 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 18, delay: 0.1 }}
        className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-500/15 ring-1 ring-green-500/30"
      >
        <motion.svg
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="text-green-400"
          initial={reduced ? {} : { pathLength: 0 }}
          animate={reduced ? {} : { pathLength: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <motion.path
            d="M20 6L9 17l-5-5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ pathLength: reduced ? undefined : undefined }}
          />
        </motion.svg>
      </motion.div>
      <h2 className="mt-6 text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">
        You&apos;re in. Picket&apos;s on the case.
      </h2>
      <p className="mx-auto mt-3 max-w-sm text-zinc-600">
        We&apos;ll email you the moment your SDKs are supported. Meanwhile, keep
        shipping — and let Picket watch the changelogs.
      </p>
    </motion.div>
  );
}

/* ------------------------------ Footer ------------------------------ */

function Footer() {
  return (
    <footer className="border-t border-zinc-100">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 sm:flex-row">
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <Logo />
          <span className="text-zinc-400">&middot; The self-healing dependency bot.</span>
        </div>
        <div className="flex items-center gap-6 text-sm text-zinc-500">
          <a href="#" className="transition-colors hover:text-zinc-900">
            Privacy
          </a>
          <a href="#" className="transition-colors hover:text-zinc-900">
            Terms
          </a>
          <a href="#" className="transition-colors hover:text-zinc-900">
            Twitter
          </a>
        </div>
      </div>
    </footer>
  );
}

/* --------------------------- shared pieces --------------------------- */

function FadeInSection({
  id,
  className,
  children,
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.section
      id={id}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, ease: EASE }}
      className={className}
    >
      {children}
    </motion.section>
  );
}

function SectionLabel({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return (
    <span
      className={`text-xs font-semibold uppercase tracking-widest ${light ? "text-green-400" : "text-green-600"
        }`}
    >
      {children}
    </span>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">
      {children}
    </h2>
  );
}

function SectionText({ children }: { children: React.ReactNode }) {
  return <p className="mx-auto mt-4 max-w-xl text-lg leading-8 text-zinc-600">{children}</p>;
}

/* ---------------------------- custom icons ---------------------------- */

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 .5A11.5 11.5 0 0 0 .5 12a11.5 11.5 0 0 0 7.86 10.92c.58.11.79-.25.79-.56v-2.03c-3.2.7-3.87-1.37-3.87-1.37-.53-1.34-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.35.78 1.05.78 2.12v3.14c0 .31.2.68.8.56A11.5 11.5 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5z" />
    </svg>
  );
}

function CheckIcon({ className = "h-3.5 w-3.5 text-green-600" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
      <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 12h14" strokeLinecap="round" />
      <path d="M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconNode({ kind, color }: { kind: string; color: string }) {
  const stroke = "currentColor";
  const common = { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke, strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (kind) {
    case "note":
      return (
        <svg {...common} className={color}>
          <path d="M9 3h6" />
          <path d="M12 3v3" />
          <rect x="4" y="7" width="16" height="14" rx="2" className="fill-current opacity-10" stroke="currentColor" />
          <path d="M8 12h8M8 16h5" />
        </svg>
      );
    case "spark":
      return (
        <svg {...common} className={color}>
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
          <path d="M12 8.5l1-2.5 1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1z" />
        </svg>
      );
    case "code":
      return (
        <svg {...common} className={color}>
          <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 4.5l-3 15" />
        </svg>
      );
    case "merge":
      return (
        <svg {...common} className={color}>
          <circle cx="6" cy="5" r="2" />
          <circle cx="6" cy="19" r="2" />
          <circle cx="18" cy="18" r="2" />
          <path d="M6 7v10M6 12h8a4 4 0 0 0 4-4v-3" />
        </svg>
      );
    case "plug":
      return (
        <svg {...common} className={color}>
          <path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0V8z" />
          <path d="M12 17v5" />
        </svg>
      );
    case "eye":
      return (
        <svg {...common} className={color}>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      );
    case "wrench":
      return (
        <svg {...common} className={color}>
          <path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6L15 12l-3-3 2.7-2.7z" />
        </svg>
      );
    default:
      return null;
  }
}

/* ---------------------- custom vendor SVG marks ---------------------- */

function VendorMark({ mark, className }: { mark: string; className?: string }) {
  const c = className ?? "h-6 w-6";
  switch (mark) {
    case "openai":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <g fill="none" stroke="currentColor" strokeWidth="1.7" className="text-zinc-800">
            <path d="M16 3l11.3 6.5v13L16 29 4.7 22.5v-13L16 3z" />
            <path d="M16 13a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" />
            <circle cx="22" cy="10" r="1.4" className="fill-green-500 stroke-none" />
            <circle cx="10" cy="22" r="1.4" className="fill-green-500 stroke-none" />
            <circle cx="22" cy="22" r="1.4" className="fill-green-500 stroke-none" />
          </g>
        </svg>
      );
    case "anthropic":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="text-zinc-800">
            <path d="M16 5l11 22h-6l-5-10.2L11 27H5L16 5z" fill="none" />
          </g>
        </svg>
      );
    case "google":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <path d="M26 32' scale(0.5)" />
          <g stroke="none">
            <circle cx="8" cy="24" r="3.4" fill="#4285F4" />
            <circle cx="24" cy="24" r="3.4" fill="#EA4335" />
            <circle cx="8" cy="8" r="3.4" fill="#FBBC05" />
            <circle cx="24" cy="8" r="3.4" fill="#34A853" />
          </g>
        </svg>
      );
    case "mistral":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="text-zinc-800">
            <path d="M6 10h20" />
            <path d="M6 16h20" className="opacity-60" />
            <path d="M6 22h20" className="opacity-30" />
          </g>
        </svg>
      );
    case "cohere":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <g fill="none" stroke="currentColor" className="text-zinc-800">
            <circle cx="16" cy="16" r="11" strokeWidth="1.6" />
            <circle cx="16" cy="16" r="6" strokeWidth="1.6" />
            <circle cx="16" cy="16" r="2" fill="currentColor" stroke="none" className="fill-green-500" />
          </g>
        </svg>
      );
    case "groq":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <path
            d="M18 4L7 18h7l-2 10L23 14h-7l2-10z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
            className="text-zinc-800"
          />
        </svg>
      );
    case "langchain":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <g fill="none" stroke="currentColor" strokeWidth="1.5" className="text-zinc-800">
            <circle cx="16" cy="16" r="11" />
            <path d="M16 7v18M7 16h18" />
            <circle cx="16" cy="16" r="3" className="fill-green-500 stroke-none" />
          </g>
        </svg>
      );
    case "pinecone":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="text-zinc-800">
            <path d="M16 3v8" />
            <path d="M8 9l8 8 8-8" />
            <path d="M16 17v6" />
            <path d="M10 23a6 6 0 0 1 12 0" />
          </g>
        </svg>
      );
    case "qdrant":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="text-zinc-800">
            <path d="M16 3l10 26H6L16 3z" />
            <path d="M16 3l-4 26M16 3l4 26" className="opacity-40" />
          </g>
        </svg>
      );
    case "chroma":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="text-zinc-800">
            <rect x="6" y="6" width="20" height="20" rx="4" />
            <circle cx="16" cy="16" r="4" className="fill-green-500 stroke-none" />
            <path d="M6 22h20" className="opacity-40" />
          </g>
        </svg>
      );
    case "weaviate":
      return (
        <svg viewBox="0 0 32 32" className={c}>
          <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="text-zinc-800">
            <path d="M16 5l7 22h-4l-3-10-3 10H9l7-22z" />
          </g>
        </svg>
      );
    default:
      return null;
  }
}

function StepCard({
  n,
  icon,
  title,
  desc,
  delay,
}: {
  n: string;
  icon: string;
  title: string;
  desc: string;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay, ease: EASE }}
      whileHover={{ y: -4 }}
      className="group relative rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-lg"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white transition-colors duration-300 group-hover:bg-green-600">
        <IconNode kind={icon} color="white" />
      </div>
      <div className="mt-4 font-mono text-[11px] font-semibold text-zinc-400">STEP {n}</div>
      <h3 className="mt-0.5 font-semibold text-zinc-900">{title}</h3>
      <p className="mt-1.5 text-sm leading-6 text-zinc-600">{desc}</p>
    </motion.div>
  );
}
