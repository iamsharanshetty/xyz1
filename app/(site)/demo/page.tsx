import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Label } from "@/components/ui/Label";
import { Sparkles, ArrowRight, Zap, MessageSquare, CalendarCheck } from "lucide-react";

export const metadata = {
    title: "Request a Demo | Alenta AI",
    description: "Get a personalized walkthrough of Alenta AI and see how to convert more visitors.",
};

export default function DemoPage() {
    return (
        <div className="min-h-screen bg-background text-foreground flex flex-col transition-colors selection:bg-primary/30">
            <Navbar />

            <main className="flex-1 relative overflow-hidden py-16 sm:py-24">
                {/* Ambient glowing backgrounds */}
                <div className="absolute top-0 right-0 w-[500px] md:w-[800px] h-[400px] md:h-[600px] bg-primary/5 rounded-full blur-[100px] pointer-events-none -translate-y-1/2 translate-x-1/3" />
                <div className="absolute bottom-0 left-0 w-[500px] md:w-[800px] h-[400px] md:h-[600px] bg-blue-500/5 rounded-full blur-[100px] pointer-events-none translate-y-1/3 -translate-x-1/3" />

                <div className="container mx-auto px-4 max-w-7xl relative z-10">
                    <div className="grid lg:grid-cols-2 gap-16 lg:gap-24 items-center">

                        {/* Left Side: Copy & Benefits */}
                        <div className="space-y-10 lg:pr-8">
                            <div className="space-y-6">
                                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-foreground leading-[1.1]">
                                    Ready to convert more visitors?
                                </h1>

                                <p className="text-xl text-muted-foreground leading-relaxed max-w-lg">
                                    Get a personalized 30-minute walkthrough. We'll show you exactly how Alenta AI turns your passive website traffic into qualified, booked leads.
                                </p>
                            </div>

                            <div className="space-y-6 pt-4 border-t border-border/40">
                                <h3 className="text-lg font-semibold">What to expect on your demo:</h3>
                                <div className="grid gap-6">
                                    <div className="flex gap-4 items-start">
                                        <div className="p-3 rounded-2xl bg-yellow-500/10 border border-yellow-500/20 text-yellow-500 shadow-sm shrink-0">
                                            <Zap className="w-6 h-6" />
                                        </div>
                                        <div className="space-y-1">
                                            <h4 className="font-semibold text-lg">Instant Deployment Showcase</h4>
                                            <p className="text-muted-foreground">Watch us train an AI representative on your exact website content in less than 60 seconds.</p>
                                        </div>
                                    </div>

                                    <div className="flex gap-4 items-start">
                                        <div className="p-3 rounded-2xl bg-primary/10 border border-primary/20 text-primary shadow-sm shrink-0">
                                            <MessageSquare className="w-6 h-6" />
                                        </div>
                                        <div className="space-y-1">
                                            <h4 className="font-semibold text-lg">Live Qualification</h4>
                                            <p className="text-muted-foreground">Experience human-like conversations that actively capture and qualify your visitors into leads.</p>
                                        </div>
                                    </div>

                                    <div className="flex gap-4 items-start">
                                        <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-500 shadow-sm shrink-0">
                                            <CalendarCheck className="w-6 h-6" />
                                        </div>
                                        <div className="space-y-1">
                                            <h4 className="font-semibold text-lg">Seamless Conversions</h4>
                                            <p className="text-muted-foreground">See how the AI seamlessly books meetings directly onto your sales team's calendar.</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right Side: Demo Form Container */}
                        <div className="relative w-full max-w-xl mx-auto lg:mr-0">
                            {/* Glow behind the form */}
                            <div className="absolute -inset-1 bg-gradient-to-br from-primary/20 via-primary/5 to-blue-500/20 rounded-[2.5rem] blur-xl opacity-70" />

                            <div className="bg-card/60 backdrop-blur-2xl border border-border/50 p-6 sm:p-10 rounded-3xl shadow-2xl relative">
                                <div className="mb-8">
                                    <h2 className="text-2xl font-bold tracking-tight mb-2">Schedule your demo</h2>
                                    <p className="text-muted-foreground text-sm">Fill out the form below and our team will get back to you within 24 hours.</p>
                                </div>

                                <form className="space-y-6">
                                    <div className="grid sm:grid-cols-2 gap-5">
                                        <div className="space-y-2.5">
                                            <Label htmlFor="firstName" className="text-sm font-medium">First name <span className="text-destructive">*</span></Label>
                                            <Input id="firstName" placeholder="John" required className="bg-background/50 border-border/50 focus:bg-background h-11" />
                                        </div>
                                        <div className="space-y-2.5">
                                            <Label htmlFor="lastName" className="text-sm font-medium">Last name <span className="text-destructive">*</span></Label>
                                            <Input id="lastName" placeholder="Doe" required className="bg-background/50 border-border/50 focus:bg-background h-11" />
                                        </div>
                                    </div>

                                    <div className="space-y-2.5">
                                        <Label htmlFor="email" className="text-sm font-medium">Work email <span className="text-destructive">*</span></Label>
                                        <Input id="email" type="email" placeholder="john@company.com" required className="bg-background/50 border-border/50 focus:bg-background h-11" />
                                    </div>

                                    <div className="space-y-2.5">
                                        <Label htmlFor="website" className="text-sm font-medium">Company website <span className="text-destructive">*</span></Label>
                                        <Input id="website" type="url" placeholder="https://company.com" required className="bg-background/50 border-border/50 focus:bg-background h-11" />
                                    </div>

                                    <div className="space-y-2.5">
                                        <Label htmlFor="goals" className="text-sm font-medium">What are you hoping to achieve?</Label>
                                        <Textarea
                                            id="goals"
                                            placeholder="We want to automate lead capture, reduce support tickets..."
                                            className="resize-none bg-background/50 border-border/50 focus:bg-background min-h-[100px]"
                                        />
                                    </div>

                                    <Button type="submit" className="w-full text-base h-12 rounded-xl group relative overflow-hidden transition-all shadow-md mt-4 font-semibold">
                                        <span className="relative z-10 flex items-center justify-center gap-2">
                                            Request My Demo <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                        </span>
                                    </Button>

                                    <p className="text-xs text-center text-muted-foreground pt-2">
                                        By requesting a demo, you agree to our Terms of Service & Privacy Policy.
                                    </p>
                                </form>
                            </div>
                        </div>

                    </div>
                </div>
            </main>

            <Footer />
        </div>
    );
}
