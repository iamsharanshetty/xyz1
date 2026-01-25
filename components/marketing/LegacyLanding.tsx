import { Hero } from "@/components/marketing/Hero"
import { Features } from "@/components/marketing/Features"
import { HowItWorks } from "@/components/marketing/HowItWorks"
import { Stats } from "@/components/marketing/Stats"
import { Comparison } from "@/components/marketing/Comparison"
import { Testimonials } from "@/components/marketing/Testimonials"
import { CallToAction } from "@/components/marketing/CallToAction"

export function LegacyLanding() {
    return (
        <main className="flex-1 -mt-16">
            <Hero />
            <Features />
            <HowItWorks />
            <Stats />
            <Comparison />
            <Testimonials />
            <CallToAction />
        </main>
    )
}
