import Link from "next/link";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "/#inside" },
      { label: "Live fix demo", href: "/#demo" },
      { label: "Patch validator", href: "/#validator" },
      { label: "Private beta", href: "/beta" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Documentation", href: "/docs" },
      { label: "Integrations", href: "/integration" },
      { label: "Blog", href: "/blogs" },
      { label: "Security & privacy", href: "/privacy" },
    ],
  },
  {
    title: "Get in touch",
    links: [
      { label: "Request early access", href: "/#enquire" },
      { label: "Email the team", href: "mailto:hello@picket.dev" },
      { label: "Support", href: "mailto:hello@picket.dev?subject=Picket%20support" },
    ],
  },
];

export default function SiteFooter() {
  return (
    <footer className="relative mt-auto overflow-hidden border-t border-[#36313c]/70 bg-[#0d0b12]">
      {/* subtle cosmic horizon */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute -bottom-64 left-1/2 h-[420px] w-[1200px] -translate-x-1/2 rounded-[100%] bg-[radial-gradient(ellipse_at_top,rgba(166,122,224,0.22),rgba(90,52,140,0.08)_45%,transparent_70%)]" />
        <div className="absolute -bottom-[278px] left-1/2 h-[560px] w-[1500px] -translate-x-1/2 rounded-[100%] border-t border-[#d6b8fc]/25 bg-[#100d16] shadow-[0_-30px_90px_-30px_rgba(166,122,224,0.35)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_55%,rgba(13,11,18,0.75)_100%)]" />
      </div>

      <div className="relative mx-auto w-full max-w-[1180px] px-6 pb-10 pt-14 sm:px-10">
        <div className="grid gap-10 md:grid-cols-[1.25fr_2fr]">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#d6b8fc] via-[#8b5fbf] to-[#4b2d7c] text-[13px] font-bold text-white shadow-[inset_0_1px_rgba(255,255,255,0.45)]">
                P
              </span>
              <span className="text-[19px] font-semibold tracking-[-0.04em] text-[#f6f4f8]">Picket</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-6 text-[#9d95a8]">
              A GitHub App that watches the SDKs and packages you ship on, maps breaking changes to real call sites, and proposes a validated fix — quietly.
            </p>
            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#d6b8fc]/20 bg-[#d6b8fc]/[0.06] px-3 py-1.5 text-xs font-medium text-[#d6b8fc]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d6b8fc] animate-pulse-dot" />
              Private beta · notify-only by default
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <h2 className="text-[12.5px] font-semibold tracking-[0.02em] text-[#9d95a8]">{col.title}</h2>
                <div className="mt-3 flex flex-col">
                  {col.links.map((l) => (
                    <Link
                      key={l.label}
                      href={l.href}
                      className="inline-flex min-h-8 w-fit items-center text-sm text-[#d4cedd] transition-colors hover:text-[#d6b8fc]"
                    >
                      {l.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[#f6eaff]/[0.08] pt-5 text-xs text-[#8d8599] sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Picket. Invisible until it ships your fix.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="font-mono text-[11px] text-[#7f7789]">python · typescript · javascript</span>
            <span className="hidden h-3 w-px bg-[#36313c] sm:block" />
            <a href="mailto:hello@picket.dev" className="transition-colors hover:text-[#d6b8fc]">
              hello@picket.dev
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
