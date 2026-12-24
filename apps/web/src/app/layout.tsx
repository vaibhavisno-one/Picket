import type { Metadata } from "next";
import { DM_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/navbar";
import SiteFooter from "@/components/site-footer";
import type { ReactNode } from "react";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Picket — Keep fast-moving SDKs from breaking production",
  description:
    "Picket watches the SDKs and packages your product depends on, maps breaking changes to the call sites they affect, and delivers a focused, validated change to GitHub. Private beta live for OpenAI, Anthropic, and Google Gemini.",
  metadataBase: new URL("https://picket.dev"),
  openGraph: {
    title: "Picket — Keep fast-moving SDKs from breaking production",
    description:
      "Track real package signature changes, find the call sites they affect, and review a validated fix in GitHub. Notify-only by default.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${dmSans.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-[#120f17] font-sans text-[#f6f4f8] selection:bg-[#d6b8fc] selection:text-[#120f17]">
        <Navbar />
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
