"use client";

import { motion, useScroll, useSpring } from "framer-motion";
import { Hero } from "@/components/home/hero";
import { DemoSection } from "@/components/home/demo";
import { InsidePicket } from "@/components/home/inside";
import { BreakWall, FeatureBento } from "@/components/home/bento";
import { ValidatorSection } from "@/components/home/validator";
import { BetaSteps, Enquiry, Faq } from "@/components/home/closing";

export default function Home() {
  return (
    <div className="relative overflow-x-clip bg-[#120f17] text-[#f6f4f8] selection:bg-[#d6b8fc] selection:text-[#120f17]">
      <ScrollProgress />
      <main>
        <Hero />
        <DemoSection />
        <InsidePicket />
        <FeatureBento />
        <BreakWall />
        <ValidatorSection />
        <BetaSteps />
        <Faq />
        <Enquiry />
      </main>
    </div>
  );
}

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 });
  return (
    <motion.div
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-[70] h-[2px] origin-left bg-gradient-to-r from-[#7241b5] via-[#d6b8fc] to-[#f6f4f8]"
    />
  );
}
