"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckIcon } from "@/components/icons";
import { EASE, Reveal } from "@/components/reveal";
import type { ReactNode } from "react";

/* ================= Beta steps ================= */

const STEPS = [
  {
    n: "01",
    title: "Request access",
    desc: "Tell us which SDKs and packages you ship with. We manually review each request so we can support the first cohort properly.",
  },
  {
    n: "02",
    title: "Install on one test repo",
    desc: "Approved teams get an onboarding link for the GitHub App and install it on a single repository first. No YAML or token required.",
  },
  {
    n: "03",
    title: "Review your first result",
    desc: "Picket indexes the default branch and delivers a matching change in GitHub. Every new repo starts in notify-only mode.",
  },
];

export function BetaSteps() {
  return (
    <section className="relative mx-auto w-full max-w-[1000px] px-5 py-14 sm:px-8 sm:py-20">
      <Reveal className="mx-auto max-w-[660px] text-center">
        <p className="eyebrow">Private beta</p>
        <h2 className="mt-3 text-[clamp(30px,4vw,52px)] font-[580] tracking-[-0.045em] text-white">
          From request to first result.
        </h2>
        <p className="mx-auto mt-4 max-w-[50ch] text-balance text-[15.5px] leading-[1.65] text-[#bcb6c4]">
          A small first cohort, close to the product. Free while we make detection, explanations, and GitHub delivery
          dependable in real repositories.
        </p>
      </Reveal>

      <div className="mt-10 grid gap-3.5 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <Reveal key={s.n} delay={i * 0.08}>
            <div className="group h-full rounded-[18px] border border-[#36313c] bg-[#1b1820] p-5 transition-colors duration-300 hover:border-[#d6b8fc]/30">
              <div className="flex items-center justify-between">
                <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-[#d6b8fc]/10 px-2 font-mono text-[11px] font-semibold text-[#d6b8fc] ring-1 ring-[#d6b8fc]/20">
                  {s.n}
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#36313c] transition-colors group-hover:bg-[#d6b8fc]" />
              </div>
              <h3 className="mt-5 text-[16px] font-semibold tracking-[-0.02em] text-white">{s.title}</h3>
              <p className="mt-2 text-[13.5px] leading-[1.6] text-[#bcb6c4]">{s.desc}</p>
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal delay={0.1} className="mt-6">
        <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-dashed border-[#d6b8fc]/20 bg-[#d6b8fc]/[0.03] px-5 py-4 sm:flex-row">
          <p className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[13px] text-[#bcb6c4]">
            <span className="flex items-center gap-1.5">
              <CheckIcon className="text-[#8fe3c0]" /> Free during the private beta
            </span>
            <span className="flex items-center gap-1.5">
              <CheckIcon className="text-[#8fe3c0]" /> Hands-on setup help
            </span>
            <span className="flex items-center gap-1.5">
              <CheckIcon className="text-[#8fe3c0]" /> You decide before anything reaches main
            </span>
          </p>
          <Link href="/beta" className="group inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-[#d6b8fc] hover:text-white">
            Read the beta guide
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </Reveal>
    </section>
  );
}

/* ================= FAQ ================= */

type FaqItem = { q: string; a: ReactNode };

const FAQ_ITEMS: FaqItem[] = [
  {
    q: "How do I get into the private beta?",
    a: "Request early access below. We review each request by hand to keep the first cohort small, then email approved teams their onboarding link for the GitHub App.",
  },
  {
    q: "What does notify-only mean?",
    a: "It is Picket's default delivery mode: Picket opens a single, reviewable GitHub Issue with what broke, the affected call sites, and a proposed patch. Auto-PR is opt-in and stays off on new repositories until your team has reviewed a real result.",
  },
  {
    q: "Which SDKs and languages are supported?",
    a: "The private beta ships with OpenAI, Anthropic, and Google Gemini SDKs, backed by Python and TypeScript/JavaScript adapters. The release watcher, vendor registry, and AST pipeline are SDK-agnostic — tell us which other npm or PyPI packages matter to your stack and your request counts as a vote for what comes next.",
  },
  {
    q: "How does Picket detect a breaking change?",
    a: "A release watcher polls npm, PyPI, and GitHub Releases for configured SDKs, extracts API surfaces from published tarballs and wheels, and diffs signatures. Changes are classified with heuristics plus an LLM fallback and every decision is audit-logged. Vendors can also send HMAC-signed webhooks.",
  },
  {
    q: "Will Picket ever edit or merge code silently?",
    a: "No. Picket never merges. Every proposed patch is validated by five checks plus an independent second model opinion, and failed validation downgrades the delivery to notify-only so a human reviews anything that reaches your repository.",
  },
  {
    q: "What if the proposed fix is wrong?",
    a: "Treat every result as a proposal: review the diff, run your normal checks, and close the Issue or PR if it is not right. Your default branch is never changed without a human merging it.",
  },
  {
    q: "Can we self-host Picket?",
    a: "Yes. Picket runs with Docker Compose and Postgres using your own GitHub App credentials, with the webhook exposed through your preferred HTTPS endpoint. The self-hosting section of the docs has the steps.",
  },
  {
    q: "How is our code handled?",
    a: (
      <>
        Picket reads only repositories you select and stores indexed call-site metadata in Postgres. When LLM-assisted
        classification or validation is enabled, the relevant change evidence and code context may be sent to the
        configured model provider. Details live in our{" "}
        <Link href="/privacy" className="text-[#d6b8fc] underline underline-offset-2 hover:text-white">
          privacy note
        </Link>
        .
      </>
    ),
  },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="relative mx-auto w-full max-w-[1000px] px-5 py-16 sm:px-8 sm:py-24">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <Reveal>
          <div className="lg:sticky lg:top-[110px]">
            <p className="eyebrow">FAQ</p>
            <h2 className="mt-3 text-[clamp(32px,3.8vw,50px)] font-[580] leading-[1.05] tracking-[-0.045em] text-white">
              Before you connect a repo.
            </h2>
            <p className="mt-4 max-w-[30ch] text-[15px] leading-[1.65] text-[#bcb6c4]">
              What access looks like, how deliveries work, and what Picket will never do.
            </p>

            {/* small orbit emblem echoing the hero */}
            <div className="relative mt-9 hidden h-[190px] w-[220px] lg:block" aria-hidden>
              <div className="absolute left-1/2 top-1/2 h-[150px] w-[150px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#d6b8fc]/15 bg-[radial-gradient(circle_at_35%_30%,rgba(166,122,224,0.35),rgba(27,24,32,0.9)_62%)] shadow-[0_0_60px_-12px_rgba(114,65,181,0.6)]" />
              <div className="animate-turn-slow absolute left-1/2 top-1/2 h-[186px] w-[186px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#d6b8fc]/25">
                <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#d6b8fc] shadow-[0_0_12px_rgba(214,184,252,0.9)]" />
              </div>
              <div className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[12px] bg-gradient-to-br from-[#d6b8fc] via-[#8b5fbf] to-[#4b2d7c] text-sm font-bold text-white shadow-[inset_0_1px_rgba(255,255,255,0.45),0_0_30px_rgba(214,184,252,0.4)]">
                P
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13.5px]">
              <a href="mailto:hello@picket.dev" className="inline-flex items-center gap-1.5 font-medium text-[#f6f4f8] transition-colors hover:text-[#d6b8fc]">
                Ask us anything
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <Link href="/docs" className="text-[#9d95a8] transition-colors hover:text-white">
                Read the docs
              </Link>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <div>
            {FAQ_ITEMS.map((item, i) => {
              const isOpen = open === i;
              return (
                <div key={item.q} className="border-b border-[#36313c] first:border-t">
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${i}`}
                    className="grid w-full grid-cols-[34px_1fr_auto] items-baseline gap-3 py-5 text-left"
                  >
                    <span className={`font-mono text-[11.5px] transition-colors ${isOpen ? "text-[#d6b8fc]" : "text-[#7f7789]"}`}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className={`text-[15.5px] font-medium leading-[1.4] tracking-[-0.02em] transition-colors sm:text-[18px] ${isOpen ? "text-white" : "text-[#bcb6c4]"}`}>
                      {item.q}
                    </span>
                    <span className={`flex h-6 w-6 items-center justify-center self-center transition-transform duration-300 ${isOpen ? "rotate-45 text-[#d6b8fc]" : "text-[#9d95a8]"}`}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={`faq-panel-${i}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.36, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <div className="max-w-[64ch] pb-6 pl-[46px] text-[14.5px] leading-[1.65] text-[#bcb6c4]">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ================= Enquiry ================= */

const VENDOR_TAGS = ["OpenAI", "Anthropic", "Google", "Mistral", "Other"];

export function Enquiry() {
  const [submitted, setSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <section id="enquire" className="relative overflow-hidden py-20 sm:py-28">
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
        <div className="absolute left-1/2 top-1/2 h-[520px] w-[1000px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(114,65,181,0.24),transparent_68%)] blur-2xl" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#d6b8fc]/25 to-transparent" />
      </div>

      <div className="mx-auto w-full max-w-[640px] px-5 text-center">
        <Reveal>
          <p className="eyebrow">Early access</p>
          <h2 className="mt-3 text-[clamp(32px,4.4vw,56px)] font-[580] leading-[1.05] tracking-[-0.045em] text-white">
            Never read a changelog <span className="text-[#bcb6c4]">by hand again.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-[48ch] text-balance text-[15.5px] leading-[1.65] text-[#bcb6c4]">
            Request a place in the private beta. We reply by email once your team is approved.
          </p>
        </Reveal>

        <Reveal delay={0.1} className="mt-9">
          <AnimatePresence mode="wait">
            {!submitted ? (
              <motion.form
                key="form"
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  setSubmitting(true);
                  try {
                    const response = await fetch("/api/beta-requests", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ email, vendors: tags }),
                    });
                    const result = await response.json().catch(() => ({}));
                    if (!response.ok) throw new Error(result.error || "We could not save your request.");
                    setSubmitted(true);
                  } catch (submitError) {
                    setError(
                      submitError instanceof Error
                        ? submitError.message
                        : "We could not save your request. Please try again.",
                    );
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="mx-auto max-w-[560px] text-left"
              >
                <div
                  className={`flex items-center gap-2 rounded-full border bg-[#17141c]/85 p-1.5 pl-5 shadow-[inset_0_1px_rgba(255,255,255,0.06)] transition-colors ${
                    error ? "border-[#c0445c]" : "border-[#f6eaff]/[0.16] focus-within:border-[#d6b8fc]/70"
                  }`}
                >
                  <label htmlFor="beta-email" className="sr-only">
                    Work email
                  </label>
                  <input
                    id="beta-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    type="email"
                    required
                    autoComplete="email"
                    className="h-11 min-w-0 flex-1 bg-transparent text-[15.5px] text-white outline-none placeholder:text-[#8d8599]"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary group flex-none px-5 disabled:cursor-wait disabled:opacity-60"
                  >
                    {submitting ? "Saving…" : "Request access"}
                    {!submitting && <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" />}
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {VENDOR_TAGS.map((tag) => {
                    const on = tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setTags((c) => (c.includes(tag) ? c.filter((x) => x !== tag) : [...c, tag]))}
                        className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-all duration-200 ${
                          on
                            ? "border-[#d6b8fc] bg-[#d6b8fc]/10 text-[#f6f4f8] shadow-[0_0_20px_-8px_rgba(214,184,252,0.6)]"
                            : "border-[#36313c] bg-[#1b1820]/70 text-[#9d95a8] hover:border-[#f6eaff]/25 hover:text-white"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-center font-mono text-[10.5px] text-[#7f7789]">
                  Optional — select the SDKs you ship with, or choose Other for any npm / PyPI package.
                </p>

                {error && (
                  <p role="alert" className="mt-3 text-center text-[12.5px] text-[#ffb3be]">
                    {error}
                  </p>
                )}

                <p className="mt-6 text-center text-[12px] leading-5 text-[#7f7789]">
                  No spam. We only use your email to follow up on beta access. Read our{" "}
                  <Link href="/privacy" className="text-[#bcb6c4] underline underline-offset-2 hover:text-white">
                    privacy note
                  </Link>
                  .
                </p>
              </motion.form>
            ) : (
              <motion.div
                key="success"
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.5, ease: EASE }}
                className="mx-auto max-w-[520px] rounded-[22px] border border-[#d6b8fc]/20 bg-[#1b1820]/70 p-8 backdrop-blur"
              >
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.1, type: "spring", stiffness: 300, damping: 20 }}
                  className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#d6b8fc] text-[#120f17] shadow-[0_0_36px_rgba(214,184,252,0.45)]"
                >
                  <CheckIcon width={20} height={20} />
                </motion.div>
                <h3 className="mt-5 text-[24px] font-semibold tracking-[-0.03em] text-white">You&apos;re on the list.</h3>
                <p className="mx-auto mt-2 max-w-[40ch] text-[14.5px] leading-[1.65] text-[#bcb6c4]">
                  We&apos;ll email <span className="text-white">{email}</span> with next steps. Access is reviewed manually so
                  the first cohort gets proper support.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </Reveal>
      </div>
    </section>
  );
}
