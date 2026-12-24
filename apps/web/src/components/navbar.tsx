"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

const PRODUCT_LINKS = [
  { href: "/#inside", label: "How it works", desc: "Release diffing, AST indexing, adapters, delivery" },
  { href: "/#demo", label: "Live demo", desc: "Watch a breaking change become a reviewable fix" },
  { href: "/#validator", label: "Patch validator", desc: "Five checks plus an independent second opinion" },
  { href: "/beta", label: "Beta guide", desc: "From beta request to your first result" },
];

const NAV_LINKS = [
  { href: "/docs", label: "Docs" },
  { href: "/integration", label: "Integrations" },
  { href: "/blogs", label: "Blog" },
];

function isRouteActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Navbar() {
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const mobileOpen = menuPath === pathname;
  const [scrolled, setScrolled] = useState(false);
  const [productPath, setProductPath] = useState<string | null>(null);
  const productOpen = productPath === pathname;
  const productActive = pathname === "/" || isRouteActive(pathname, "/beta");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProductPath(null);
        setMenuPath(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <div className="fixed inset-x-0 top-3 z-50 px-3 sm:top-4 sm:px-6">
        <motion.nav
          aria-label="Primary"
          initial={{ y: -22, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.7, ease: [0.19, 1, 0.22, 1], delay: 0.05 }}
          className={`mx-auto flex w-full max-w-[1180px] items-center justify-between gap-2 rounded-full border px-2 py-2 backdrop-blur-xl transition-shadow duration-500 sm:px-2.5 ${
            scrolled
              ? "border-[#f6eaff]/[0.16] bg-[#17141c]/90 shadow-[inset_0_1px_rgba(255,255,255,0.08),0_14px_40px_-16px_rgba(0,0,0,0.65)]"
              : "border-[#f6eaff]/[0.1] bg-[#17141c]/65 shadow-[inset_0_1px_rgba(255,255,255,0.06)]"
          }`}
        >
          <Link href="/" className="group flex items-center gap-2.5 pl-2 sm:pl-3" aria-label="Picket home">
            <span className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-[10px] bg-gradient-to-br from-[#d6b8fc] via-[#8b5fbf] to-[#4b2d7c] text-[13px] font-bold text-white shadow-[inset_0_1px_rgba(255,255,255,0.45),0_4px_12px_rgba(114,65,181,0.4)] transition-transform duration-300 group-hover:scale-105">
              P
              <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,transparent_30%,rgba(255,255,255,0.4)_50%,transparent_70%)] opacity-60" />
            </span>
            <span className="text-[17px] font-semibold tracking-[-0.04em] text-[#f6f4f8]">Picket</span>
            <span className="hidden rounded-full border border-[#d6b8fc]/25 bg-[#d6b8fc]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#d6b8fc] sm:inline">
              Beta
            </span>
          </Link>

          <div className="hidden items-center gap-0.5 rounded-full border border-[#f6eaff]/[0.08] bg-[#26222d]/60 p-1 lg:flex">
            <div className="relative">
              <button
                type="button"
                onClick={() => setProductPath(productOpen ? null : pathname)}
                aria-expanded={productOpen}
                aria-haspopup="menu"
                className={`relative flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13.5px] font-medium transition-colors duration-200 ${
                  productActive || productOpen ? "text-[#f6f4f8]" : "text-[#bcb6c4] hover:text-[#f6f4f8]"
                }`}
              >
                {productActive && !productOpen && (
                  <motion.span
                    layoutId="nav-active-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#342f3c] shadow-[inset_0_1px_rgba(255,255,255,0.08)]"
                  />
                )}
                {productOpen && (
                  <span className="absolute inset-0 rounded-full bg-[#342f3c] shadow-[inset_0_1px_rgba(255,255,255,0.08)]" />
                )}
                <span className="relative">Product</span>
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`relative transition-transform duration-200 ${productOpen ? "rotate-180" : ""}`}
                  aria-hidden
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              <AnimatePresence>
                {productOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onMouseDown={() => setProductPath(null)}
                      aria-hidden
                    />
                    <motion.div
                      role="menu"
                      aria-label="Product"
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute left-1/2 top-[calc(100%+14px)] z-50 w-[360px] -translate-x-1/2 rounded-[20px] border border-[#f6eaff]/[0.14] bg-[#17141c] p-2 shadow-[inset_0_1px_rgba(255,255,255,0.08),0_24px_60px_-20px_rgba(0,0,0,0.85)]"
                    >
                      {PRODUCT_LINKS.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          onClick={() => setProductPath(null)}
                          className="group flex items-start justify-between gap-3 rounded-2xl px-3.5 py-3 transition-colors hover:bg-[#26222d]"
                        >
                          <span>
                            <span className="block text-[13.5px] font-medium text-[#f6f4f8]">{item.label}</span>
                            <span className="mt-0.5 block text-[12px] leading-5 text-[#9d95a8]">{item.desc}</span>
                          </span>
                          <span className="mt-1 text-[#8d8599] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#d6b8fc]">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                              <path d="M5 12h14" />
                              <path d="m12 5 7 7-7 7" />
                            </svg>
                          </span>
                        </Link>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {NAV_LINKS.map((l) => {
              const active = isRouteActive(pathname, l.href);
              return (
                <Link
                  key={l.label}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative rounded-full px-4 py-1.5 text-[13.5px] font-medium transition-colors duration-200 ${
                    active ? "text-[#f6f4f8]" : "text-[#bcb6c4] hover:text-[#f6f4f8]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#342f3c] shadow-[inset_0_1px_rgba(255,255,255,0.08)]"
                    />
                  )}
                  <span className="relative">{l.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 pr-0.5">
            <Link
              href="/beta"
              className="hidden rounded-full px-3.5 py-2 text-[13.5px] font-medium text-[#bcb6c4] transition-colors hover:text-[#f6f4f8] sm:inline-flex"
            >
              Beta guide
            </Link>
            <Link
              href="/#enquire"
              className="group inline-flex items-center gap-1.5 rounded-full bg-[#7241b5] px-4 py-2 text-[13.5px] font-semibold text-white shadow-[inset_0_1px_rgba(255,255,255,0.18)] transition-all duration-200 hover:bg-[#8250c8] hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.4),0_0_24px_rgba(114,65,181,0.5)] active:scale-[0.98] sm:px-5"
            >
              <span className="hidden sm:inline">Request access</span>
              <span className="sm:hidden">Join beta</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden
              >
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </Link>

            <button
              type="button"
              onClick={() => setMenuPath(mobileOpen ? null : pathname)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#f6eaff]/[0.12] bg-[#26222d] text-[#e6e1ee] transition-colors hover:bg-[#342f3c] lg:hidden"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                {mobileOpen ? (
                  <>
                    <path d="M6 6l12 12" />
                    <path d="M18 6L6 18" />
                  </>
                ) : (
                  <>
                    <path d="M4 7h16" />
                    <path d="M4 12h16" />
                    <path d="M4 17h16" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </motion.nav>

        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              id="mobile-menu"
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto mt-2 max-h-[calc(100vh-112px)] w-full max-w-[1180px] overflow-y-auto rounded-[22px] border border-[#f6eaff]/[0.14] bg-[#17141c] p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] lg:hidden"
            >
              <div className="flex flex-col">
                <p className="px-4 pb-1 pt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#8d8599]">Product</p>
                {PRODUCT_LINKS.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setMenuPath(null)}
                    className="rounded-2xl px-4 py-3 transition-colors hover:bg-[#26222d]"
                  >
                    <span className="block text-[15px] font-medium text-[#f6f4f8]">{l.label}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-[#9d95a8]">{l.desc}</span>
                  </Link>
                ))}
                <div className="my-2 h-px bg-[#f6eaff]/[0.08]" />
                {NAV_LINKS.map((l) => {
                  const active = isRouteActive(pathname, l.href);
                  return (
                    <Link
                      key={l.label}
                      href={l.href}
                      onClick={() => setMenuPath(null)}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-2xl px-4 py-3 text-[15px] font-medium transition-colors ${
                        active
                          ? "bg-[#342f3c] text-[#f6f4f8]"
                          : "text-[#d4cedd] hover:bg-[#26222d] hover:text-white"
                      }`}
                    >
                      {l.label}
                    </Link>
                  );
                })}
                <Link
                  href="/#enquire"
                  onClick={() => setMenuPath(null)}
                  className="btn-secondary mt-2 w-full px-5 py-2.5 text-sm"
                >
                  Request early access
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="h-[68px] sm:h-[76px]" aria-hidden />
    </>
  );
}
