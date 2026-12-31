import { BallStage } from "@/components/ball/BallStage";
import { CourtSection } from "@/components/landing/CourtSection";
import { FinalCta } from "@/components/landing/FinalCta";
import { Hero } from "@/components/landing/Hero";
import { WeekBoard } from "@/components/landing/WeekBoard";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteNav } from "@/components/site/SiteNav";
import { SmoothScroll } from "@/components/site/SmoothScroll";

export default function Home() {
  return (
    <>
      <SmoothScroll />
      <SiteNav />
      <BallStage />
      <main id="main">
        <Hero />
        <CourtSection />
        <WeekBoard />
        <FinalCta />
      </main>
      <SiteFooter />
    </>
  );
}
