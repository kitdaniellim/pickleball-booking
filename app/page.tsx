import { BallStage } from "@/components/ball/BallStage";
import { Availability } from "@/components/landing/Availability";
import { CourtSection } from "@/components/landing/CourtSection";
import { Faq } from "@/components/landing/Faq";
import { FinalCta } from "@/components/landing/FinalCta";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Rates } from "@/components/landing/Rates";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteNav } from "@/components/site/SiteNav";
import { SmoothScroll } from "@/components/site/SmoothScroll";

export default function Home() {
  return (
    <>
      <SmoothScroll />
      <SiteNav />
      <BallStage />
      <main>
        <Hero />
        <CourtSection />
        <HowItWorks />
        <Rates />
        <Availability />
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
