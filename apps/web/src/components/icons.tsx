import type { SVGProps } from "react";

export function ArrowRight(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

export function CheckIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function PicketGlyph({ className = "" }: { className?: string }) {
  return (
    <span
      className={`flex items-center justify-center rounded-[9px] bg-gradient-to-br from-[#d6b8fc] via-[#8b5fbf] to-[#4b2d7c] font-bold text-white shadow-[inset_0_1px_rgba(255,255,255,0.45)] ${className}`}
    >
      P
    </span>
  );
}

export function SdkMark({ id, className = "" }: { id: string; className?: string }) {
  return (
    <span
      className={`relative inline-flex flex-none items-center justify-center overflow-hidden rounded-[22%] border border-white/20 bg-[linear-gradient(155deg,#f4eeff_0%,#b9a9d0_22%,#40354f_45%,#e6d8f8_62%,#8a7aa0_82%,#2b2435_100%)] text-[#1b1523] shadow-[inset_0_1px_rgba(255,255,255,0.65),0_6px_18px_-6px_rgba(214,184,252,0.55)] ${className}`}
    >
      <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,transparent_35%,rgba(255,255,255,0.55)_50%,transparent_65%)]" />
      {id === "openai" && (
        <svg viewBox="0 0 24 24" className="relative h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
          <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />
          <circle cx="12" cy="12" r="3.1" fill="#f1e8ff" />
        </svg>
      )}
      {id === "anthropic" && (
        <svg viewBox="0 0 24 24" className="relative h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M5 19 10.4 5h2.2L18 19" />
          <path d="M7.4 14.4h8.2" />
          <path d="M19.5 5v14" strokeWidth="1.6" opacity="0.55" />
        </svg>
      )}
      {id === "gemini" && (
        <svg viewBox="0 0 24 24" className="relative h-[62%] w-[62%]" fill="currentColor">
          <path d="M12 2.5c.7 4.9 4.6 8.8 9.5 9.5-4.9.7-8.8 4.6-9.5 9.5-.7-4.9-4.6-8.8-9.5-9.5 4.9-.7 8.8-4.6 9.5-9.5Z" />
        </svg>
      )}
      {id === "every" && (
        <svg viewBox="0 0 24 24" className="relative h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m8 7-4 5 4 5" />
          <path d="m16 7 4 5-4 5" />
          <path d="m13.5 5-3 14" />
        </svg>
      )}
    </span>
  );
}
