"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

type Post = {
  id: string;
  title: string;
  excerpt: string;
  tag: string;
  date: string;
  read: string;
  featured?: boolean;
  gradient: string;
};

const POSTS: Post[] = [
  {
    id: "asymmetric-encryption",
    title: "The asymmetric encryption problem",
    excerpt: "In my 2nd year of college I learned about asymmetric encryption — public and private keys. If you encrypt with a private key then only private key can... We apply the same lens to changelogs: not all breaks are visible.",
    tag: "Engineering",
    date: "Aug 18, 2025",
    read: "5 min",
    featured: true,
    gradient: "from-emerald-500/20 via-teal-500/10 to-transparent",
  },
  {
    id: "problem-conventional-learning",
    title: "The problem with conventional learning",
    excerpt: "Conventionally we are taught to learn in a linear way. If you wanted to learn web sockets, first learn TCP → HTTP → Handshake. But linear breaks when one layer shifts under you.",
    tag: "Changelog",
    date: "Aug 12, 2025",
    read: "6 min",
    gradient: "from-violet-500/20 via-indigo-500/10 to-transparent",
  },
  {
    id: "unconventional-way",
    title: "The unconventional way",
    excerpt: "FAFO: Fuck Around and Find Out. Ship, break, patch, ship again. The fastest teams don't study infinitely — they build feedback loops that heal faster than they break.",
    tag: "Culture",
    date: "Aug 05, 2025",
    read: "4 min",
    gradient: "from-amber-500/20 via-orange-500/10 to-transparent",
  },
  {
    id: "non-linear-learning",
    title: "Benefits of non-linear learning",
    excerpt: "Information maps, tight loops, and just-in-time depth. Why jumping between docs beats reading cover-to-cover when the API is moving under you.",
    tag: "Engineering",
    date: "Jul 29, 2025",
    read: "7 min",
    gradient: "from-cyan-500/20 via-blue-500/10 to-transparent",
  },
  {
    id: "openai-v4-postmortem",
    title: "OpenAI v4.0.0 post-mortem: how we fixed 1,200 repos in 14s each",
    excerpt: "completions.create died at midnight. Our watcher caught it at 00:07, mapped 1.2k repos, and shipped fixes before standup. Here's the timeline.",
    tag: "Changelog",
    date: "Jul 21, 2025",
    read: "8 min",
    gradient: "from-red-500/20 via-rose-500/10 to-transparent",
  },
  {
    id: "foolproof-framework",
    title: "A foolproof framework (FAFO edition)",
    excerpt: "A checklist for staying sane when SDKs move fast: isolate, automate, never memorize a changelog. System > memory.",
    tag: "Guide",
    date: "Jul 14, 2025",
    read: "5 min",
    gradient: "from-zinc-500/20 via-zinc-500/10 to-transparent",
  },
];

const TAGS = ["All", "Engineering", "Changelog", "Culture", "Guide"] as const;

export default function Blogs() {
  const [activeTag, setActiveTag] = useState<(typeof TAGS)[number]>("All");
  const [q, setQ] = useState("");
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  const featured = POSTS.find((p) => p.featured)!;
  const filtered = POSTS.filter((p) => {
    const tagOk = activeTag === "All" || p.tag === activeTag;
    const qOk = !q || (p.title + p.excerpt).toLowerCase().includes(q.toLowerCase());
    return tagOk && qOk;
  });

  return (
    <div className="min-h-screen bg-[#080808] text-zinc-100 selection:bg-white selection:text-black">
      {/* header */}
      <section className="relative overflow-hidden border-b border-zinc-900">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff06_1px,transparent_1px),linear-gradient(to_bottom,#ffffff06_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_70%,transparent_110%)]" />
          <div className="absolute left-1/2 top-[-20%] h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-white/[0.03] blur-[80px]" />
        </div>

        <div className="relative mx-auto max-w-6xl px-6 pb-10 pt-10 sm:pt-12">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Journal · Changelog · Notes</p>
              <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-white sm:text-5xl">
                Thoughts on <span className="font-light text-zinc-500">self-healing</span> code.
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
                Engineering notes on watching changelogs, non-linear learning, and building bots that fix things while you sleep.
              </p>
            </div>

            <div className="w-full sm:w-[360px]">
              <div className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-2 py-1.5">
                <span className="pl-2 text-zinc-500">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                </span>
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search posts..."
                  className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
                />
                {q && (
                  <button onClick={() => setQ("")} className="rounded-full bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-700">
                    Clear
                  </button>
                )}
              </div>
              <p className="mt-2 text-center text-xs text-zinc-600">{filtered.length} posts · Updated weekly</p>
            </div>
          </div>

          {/* tags */}
          <div className="mt-8 flex flex-wrap items-center gap-2">
            {TAGS.map((t) => (
              <button
                key={t}
                onClick={() => setActiveTag(t)}
                className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${activeTag === t ? "border-white bg-white text-black" : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-700"}`}
              >
                {t}
              </button>
            ))}
            <span className="ml-2 hidden text-xs text-zinc-600 sm:inline">Filters are client-side · instant</span>
          </div>
        </div>
      </section>

      {/* featured */}
      <section className="mx-auto max-w-6xl px-6 py-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="group relative overflow-hidden rounded-[24px] border border-zinc-800 bg-zinc-900"
        >
          <div className={`absolute inset-0 bg-gradient-to-br ${featured.gradient} opacity-60`} />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/40 to-transparent" />
          <div className="relative grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.2fr_0.9fr] lg:p-10">
            <div>
              <div className="inline-flex items-center gap-2">
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-black">Featured</span>
                <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300">{featured.tag}</span>
                <span className="text-xs text-zinc-500">{featured.date} · {featured.read}</span>
              </div>
              <h2 className="mt-4 text-2xl font-semibold leading-tight tracking-[-0.02em] text-white sm:text-3xl lg:text-[32px]">
                {featured.title}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400 line-clamp-3">{featured.excerpt}</p>
              <div className="mt-6 flex items-center gap-3">
                <Link href={`#${featured.id}`} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black hover:bg-zinc-100">
                  Read story <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black text-white">→</span>
                </Link>
                <span className="text-xs text-zinc-500">Non-linear · FAFO</span>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-[#0f0f10] p-4">
              <p className="font-mono text-xs tracking-widest text-zinc-500">TABLE OF CONTENTS · PREVIEW</p>
              <div className="mt-3 space-y-2">
                {[
                  "The problem with conventional learning",
                  "The asymmetric encryption",
                  "Other issues with linear learning",
                  "The unconventional way",
                  "Information Map",
                  "Benefits of non-linear learning",
                ].slice(0, 5).map((t, i) => (
                  <div key={t} className={`rounded-lg px-3 py-2 text-sm ${i === 0 ? "bg-white text-black font-medium" : "text-zinc-500"}`}>
                    {t}
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-zinc-800 pt-3">
                <span className="flex items-center gap-2 text-xs text-zinc-500"><span className="h-1.5 w-1.5 rounded-full bg-white" /> The problem with conventional...</span>
                <span className="h-5 w-5 rounded-full border-2 border-zinc-700 border-t-white animate-spin" />
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* grid */}
      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-zinc-500">Latest posts</h3>
          <p className="text-xs text-zinc-600">{filtered.length} / {POSTS.length} shown</p>
        </div>

        <AnimatePresence mode="popLayout">
          <motion.div layout className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.filter((p) => !p.featured || activeTag !== "All" || q).map((post) => (
              <motion.article
                key={post.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 12 }}
                transition={{ duration: 0.3 }}
                className="group relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 p-5 hover:border-zinc-700 transition-colors"
              >
                <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${post.gradient} opacity-0 group-hover:opacity-100 transition-opacity`} />
                <div className="relative">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-300">{post.tag}</span>
                    <span className="text-xs text-zinc-500">{post.read}</span>
                    <span className="ml-auto text-xs text-zinc-600">{post.date}</span>
                  </div>
                  <h4 className="mt-4 line-clamp-2 text-[15px] font-semibold leading-6 text-white group-hover:text-zinc-100">{post.title}</h4>
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-zinc-400">{post.excerpt}</p>
                  <div className="mt-4 flex items-center gap-2 text-xs font-medium text-zinc-300">
                    <span className="h-6 w-6 rounded-full bg-white text-black flex items-center justify-center text-[10px] font-bold">P</span>
                    Picket team
                    <span className="ml-auto inline-flex items-center gap-1 text-zinc-500 group-hover:text-white">Read →</span>
                  </div>
                </div>
              </motion.article>
            ))}
          </motion.div>
        </AnimatePresence>

        {filtered.length === 0 && (
          <div className="mt-12 rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-12 text-center">
            <p className="text-sm font-medium text-white">No posts match</p>
            <p className="mt-1 text-sm text-zinc-500">Try a different tag or clear search.</p>
            <button onClick={() => { setActiveTag("All"); setQ(""); }} className="mt-4 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">Clear filters</button>
          </div>
        )}

        {/* newsletter */}
        <div className="mt-12 rounded-[24px] border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h4 className="text-lg font-semibold text-white">Get the changelog digest</h4>
              <p className="mt-1 max-w-md text-sm leading-6 text-zinc-400">One email when something actually broke and was fixed. No spam, no fluff. Like Picket itself — silent unless useful.</p>
            </div>
            {!subscribed ? (
              <form
                onSubmit={(e) => { e.preventDefault(); if (email) setSubscribed(true); }}
                className="flex w-full max-w-md items-center gap-2 rounded-full border border-zinc-800 bg-[#0f0f10] p-1.5"
              >
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  type="email"
                  required
                  className="flex-1 bg-transparent px-4 text-sm text-white placeholder-zinc-500 outline-none"
                />
                <button type="submit" className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-black hover:bg-zinc-100">
                  Subscribe
                </button>
              </form>
            ) : (
              <div className="rounded-full bg-emerald-500/15 px-5 py-3 text-sm font-medium text-emerald-300 ring-1 ring-emerald-500/20">
                ✓ You’re on the list — check {email}
              </div>
            )}
          </div>
        </div>

        <div className="mt-8 flex justify-center gap-3">
          <Link href="/docs" className="rounded-full border border-zinc-800 bg-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white">
            Explore docs →
          </Link>
          <Link href="/integration" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black hover:bg-zinc-100">
            View integrations
          </Link>
        </div>
      </section>
    </div>
  );
}
