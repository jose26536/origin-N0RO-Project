import NavBar from "./_components/nav-bar";
import HeroSection from "./_components/hero-section";
import LandingMetrics from "./_components/landing-metrics";
import DataNetworkVisual from "./_components/data-network-visual";
import ReferenceProductsSection from "./_components/reference-products-section";
import NoroPaySection from "./_components/noro-pay-section";
import PricingSection from "./_components/pricing-section";
import CtaBlock from "./_components/cta-block";
import SiteFooter from "./_components/site-footer";
import { PublicMetricsProvider } from "./_components/public-metrics-client";

export default function MarketingPage() {
  return (
    <div className="marketing-root min-h-dvh">
      <NavBar />
      <main>
        <HeroSection />
        <ReferenceProductsSection />
        <PublicMetricsProvider>
          <LandingMetrics />
          <DataNetworkVisual />
        </PublicMetricsProvider>
        <PricingSection />
        <CtaBlock />
        <NoroPaySection />
      </main>
      <SiteFooter />
    </div>
  );
}
