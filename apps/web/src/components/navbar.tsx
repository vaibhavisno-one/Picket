"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/docs", label: "Docs" },
  { href: "/blogs", label: "Blog" },
  { href: "/integration", label: "Integration" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      {/* top floating pill */}
      <div className="fixed top-4 left-1/2 z-50 w-[calc(100%-24px)] max-w-6xl -translate-x-1/2">
        <motion.nav
          initial={{ y: -16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-center justify-between rounded-full border border-zinc-800 bg-zinc-900/70 px-2 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.5),0_1px_0_rgba(255,255,255,0.06)_inset] backdrop-blur-xl sm:px-3"
        >
          {/* left: logo */}
          <Link href="/" className="flex items-center gap-2.5 pl-2 sm:pl-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-zinc-900">
              <span className="text-[13px] font-bold tracking-tight">P</span>
            </div>
            <span className="hidden text-[15px] font-semibold tracking-tight text-white sm:inline">
              Picket
            </span>
            <span className="hidden rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-medium tracking-widest text-zinc-400 sm:inline">
              BETA
            </span>
          </Link>

          {/* center: links - desktop */}
          <div className="hidden items-center gap-1 rounded-full bg-zinc-800/80 p-1 sm:flex">
            {NAV_LINKS.map((l) => {
              const active = pathname === l.href;
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`relative rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-white text-zinc-900 shadow-sm"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </div>

          {/* right */}
          <div className="flex items-center gap-2">
            <Link
              href="/docs"
              className="hidden rounded-full px-4 py-2 text-sm font-medium text-zinc-400 transition-colors hover:text-white sm:inline-flex"
            >
              GitHub
            </Link>
            <Link
              href="#waitlist"
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-zinc-900 transition-all hover:bg-zinc-100 active:scale-[0.98]"
            >
              <span className="hidden sm:inline">Join waitlist</span>
              <span className="sm:hidden">Join</span>
              <span className="hidden h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-white sm:flex">
                <ArrowIcon />
              </span>
            </Link>

            {/* mobile hamburger */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-800 text-zinc-300 sm:hidden"
              aria-label="Toggle menu"
            >
              <motion.div animate={mobileOpen ? "open" : "closed"}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <motion.path d="M4 6h16" variants={{ closed: { d: "M4 6h16" }, open: { d: "M6 6L18 18" } }} />
                  <motion.path d="M4 12h16" variants={{ closed: { opacity: 1 }, open: { opacity: 0 } }} />
                  <motion.path d="M4 18h16" variants={{ closed: { d: "M4 18h16" }, open: { d: "M6 18L18 6" } }} />
                </svg>
              </motion.div>
            </button>
          </div>
        </motion.nav>

        {/* mobile dropdown */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="mt-2 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/95 shadow-2xl backdrop-blur-xl sm:hidden"
            >
              <div className="flex flex-col p-2">
                {NAV_LINKS.map((l) => {
                  const active = pathname === l.href;
                  return (
                    <Link
                      key={l.href}
                      href={l.href}
                      onClick={() => setMobileOpen(false)}
                      className={`rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                        active ? "bg-white text-zinc-900" : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      }`}
                    >
                      {l.label}
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {/* spacer so content not hidden */}
      <div className="h-[72px]" />
    </>
  );
}

function ArrowIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M5 12h14" strokeLinecap="round" />
      <path d="M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
