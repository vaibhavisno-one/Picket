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
    gradient: "from-[#7241b5]/30 via-[#d6b8fc]/10 to-transparent",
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
    id: "signature-diffs",
    title: "Why we diff package signatures instead of reading release notes",
    excerpt: "A release note says what the vendor remembered to write down. The published tarball and wheel say what actually shipped. Here is how Picket extracts and compares API surfaces.",
    tag: "Changelog",
    date: "Jul 21, 2025",
    read: "8 min",
    gradient: "from-[#8b5cf6]/25 via-[#d6b8fc]/10 to-transparent",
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
  
  const featured = POSTS.find((p) => p.featured)!;
  const filtered = POSTS.filter((p) => {
    const tagOk = activeTag === "All" || p.tag === activeTag;
    const qOk = !q || (p.title + p.excerpt).toLowerCase().includes(q.toLowerCase());
    return tagOk && qOk;
  });

  return (
    <div className="min-h-screen bg-[#120f17] text-[#f6f4f8] selection:bg-[#d6b8fc] selection:text-[#120f17]">
      {/* header */}
      <section className="relative overflow-hidden border-b border-[#2b2634]">
        <div className="pointer-events-none absolute inset-0">
           <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff04_1px,transparent_1px),linear-gradient(to_bottom,#ffffff04_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_70%,transparent_110%)]" />
           <div className="absolute left-1/2 top-[-20%] h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-white/[0.02] blur-[80px]" />
        </div>

        <div className="relative mx-auto max-w-6xl px-6 pb-10 pt-10 sm:pt-12">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#9d95a8]">Journal · Changelog · Notes</p>
              <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-white sm:text-5xl">
                Notes on <span className="font-light text-[#9d95a8]">keeping up</span> with SDKs and packages.
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[#bcb6c4]">
                Engineering notes on signature diffs, AST indexing, and building a dependency bot that stays quiet until an SDK or package change actually matters.
              </p>
            </div>

            <div className="w-full sm:w-[360px]">
              <div className="flex items-center gap-2 rounded-full border border-[#36313c] bg-[#1b1820] px-2 py-1.5">
                <span className="pl-2 text-[#9d95a8]">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                </span>
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search posts..."
                  className="flex-1 bg-transparent text-sm text-white placeholder:text-[#7f7789] outline-none"
                />
                {q && (
                  <button onClick={() => setQ("")} className="rounded-full bg-[#26222d] px-2.5 py-1 text-xs text-[#d9d3e0] hover:bg-[#3a3445]">
                    Clear
                  </button>
                )}
              </div>
              <p className="mt-2 text-center text-xs text-[#7f7789]">{filtered.length} posts · Updated as we ship</p>
            </div>
          </div>

          {/* tags */}
          <div className="mt-8 flex flex-wrap items-center gap-2">
            {TAGS.map((t) => (
              <button
                key={t}
                onClick={() => setActiveTag(t)}
                className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${activeTag === t ? "border-[#d6b8fc] bg-[#d6b8fc] text-[#120f17]" : "border-[#36313c] bg-[#1b1820] text-[#bcb6c4] hover:text-white hover:border-[#4b4159]"}`}
              >
                {t}
              </button>
            ))}
            <span className="ml-2 hidden text-xs text-[#7f7789] sm:inline">Filters are client-side · instant</span>
          </div>
        </div>
      </section>

      {/* featured */}
      <section className="mx-auto max-w-6xl px-6 py-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="group relative overflow-hidden rounded-[24px] border border-[#36313c] bg-[#1b1820]"
        >
          <div className={`absolute inset-0 bg-gradient-to-br ${featured.gradient} opacity-60`} />
          <div className="absolute inset-0 bg-gradient-to-t from-[#120f17] via-[#120f17]/40 to-transparent" />
          <div className="relative grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.2fr_0.9fr] lg:p-10">
            <div>
              <div className="inline-flex items-center gap-2">
                <span className="rounded-full bg-[#d6b8fc] px-2.5 py-1 text-xs font-semibold text-[#120f17]">Featured</span>
                <span className="rounded-full border border-[#4b4159] bg-[#1b1820] px-2.5 py-1 text-xs font-medium text-[#d9d3e0]">{featured.tag}</span>
                <span className="text-xs text-[#9d95a8]">{featured.date} · {featured.read}</span>
              </div>
              <h2 className="mt-4 text-2xl font-semibold leading-tight tracking-[-0.02em] text-white sm:text-3xl lg:text-[32px]">
                {featured.title}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[#bcb6c4] line-clamp-3">{featured.excerpt}</p>
              <div className="mt-6 flex items-center gap-3">
                <Link href={`#${featured.id}`} className="btn-primary group inline-flex items-center gap-2 px-5 py-2.5 text-sm">
                  Read story <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#120f17]/15 text-[#120f17]">→</span>
                </Link>
                <span className="text-xs text-[#9d95a8]">Non-linear · FAFO</span>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-[#36313c] bg-[#151219] p-4">
              <p className="font-mono text-xs tracking-widest text-[#9d95a8]">TABLE OF CONTENTS · PREVIEW</p>
              <div className="mt-3 space-y-2">
                {[
                  "The problem with conventional learning",
                  "The asymmetric encryption",
                  "Other issues with linear learning",
                  "The unconventional way",
                  "Information Map",
                  "Benefits of non-linear learning",
                ].slice(0, 5).map((t, i) => (
                  <div key={t} className={`rounded-lg px-3 py-2 text-sm ${i === 0 ? "bg-[#d6b8fc] text-[#120f17] font-medium" : "text-[#9d95a8]"}`}>
                    {t}
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#36313c] pt-3">
                <span className="flex items-center gap-2 text-xs text-[#9d95a8]"><span className="h-1.5 w-1.5 rounded-full bg-[#d6b8fc]" /> The problem with conventional...</span>
                <span className="h-5 w-5 rounded-full border-2 border-[#4b4159] border-t-[#d6b8fc] animate-spin" />
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* grid */}
      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-[#9d95a8]">Latest posts</h3>
          <p className="text-xs text-[#7f7789]">{filtered.length} / {POSTS.length} shown</p>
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
                className="group relative overflow-hidden rounded-2xl border border-[#36313c] bg-[#1b1820] p-5 hover:border-[#4b4159] transition-colors"
              >
                <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${post.gradient} opacity-0 group-hover:opacity-100 transition-opacity`} />
                <div className="relative">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#26222d] px-2.5 py-1 text-xs font-medium text-[#d9d3e0]">{post.tag}</span>
                    <span className="text-xs text-[#9d95a8]">{post.read}</span>
                    <span className="ml-auto text-xs text-[#7f7789]">{post.date}</span>
                  </div>
                  <h4 className="mt-4 line-clamp-2 text-[15px] font-semibold leading-6 text-white group-hover:text-[#f6f4f8]">{post.title}</h4>
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#bcb6c4]">{post.excerpt}</p>
                  <div className="mt-4 flex items-center gap-2 text-xs font-medium text-[#d9d3e0]">
                    <span className="h-6 w-6 rounded-full bg-gradient-to-br from-[#d6b8fc] to-[#4b2d7c] text-white flex items-center justify-center text-[10px] font-bold">P</span>
                    Picket team
                    <span className="ml-auto inline-flex items-center gap-1 text-[#9d95a8] group-hover:text-white">Read →</span>
                  </div>
                </div>
              </motion.article>
            ))}
          </motion.div>
        </AnimatePresence>

        {filtered.length === 0 && (
          <div className="mt-12 rounded-2xl border border-dashed border-[#36313c] bg-[#1b1820]/30 p-12 text-center">
            <p className="text-sm font-medium text-white">No posts match</p>
            <p className="mt-1 text-sm text-[#9d95a8]">Try a different tag or clear search.</p>
            <button onClick={() => { setActiveTag("All"); setQ(""); }} className="btn-primary mt-4 px-4 py-2 text-sm">Clear filters</button>
          </div>
        )}

        {/* beta CTA */}
        <div className="mt-12 rounded-[24px] border border-[#36313c] bg-[#1b1820] p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h4 className="text-lg font-semibold text-white">Want to follow along?</h4>
              <p className="mt-1 max-w-md text-sm leading-6 text-[#bcb6c4]">Join the private beta or email us and we&apos;ll let you know when we publish new engineering notes.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/#enquire" className="btn-primary px-5 py-2.5 text-sm">Request access →</Link>
              <a href="mailto:hello@picket.dev" className="btn-secondary px-5 py-2.5 text-sm">Email us</a>
            </div>
          </div>
        </div>

        <div className="mt-8 flex justify-center gap-3">
          <Link href="/docs" className="btn-secondary px-5 py-2.5 text-sm">
            Explore docs →
          </Link>
          <Link href="/integration" className="btn-primary px-5 py-2.5 text-sm">
            View integrations
          </Link>
        </div>
      </section>
    </div>
  );
}
