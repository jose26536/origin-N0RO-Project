import NavBar from "./_components/nav-bar";
import HeroSection from "./_components/hero-section";
import PipelineSection from "./_components/pipeline-section";
import WhyNoroPanel from "./_components/why-noro-panel";
import DescribeIdeaPanel from "./_components/describe-idea-panel";
import AiWorkersSection from "./_components/ai-workers-section";
import TrustedLogos from "./_components/trusted-logos";
import CtaBlock from "./_components/cta-block";
import SiteFooter from "./_components/site-footer";

export default function MarketingPage() {
  return (
    <div className="marketing-root min-h-dvh">
      <NavBar />
      <main>
        <HeroSection />
        <PipelineSection />
        <section className="py-16 sm:py-20">
          <div className="mx-auto grid max-w-[1180px] gap-6 px-5 sm:px-8 lg:grid-cols-2">
            <WhyNoroPanel />
            <DescribeIdeaPanel />
          </div>
        </section>
        <AiWorkersSection />
        <TrustedLogos />
        <CtaBlock />
      </main>
      <SiteFooter />
    </div>
  );
}
