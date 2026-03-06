"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Label } from "@/components/ui/Label";
import { ArrowRight, Loader2, CheckCircle2 } from "lucide-react";
import { showError, showSuccess } from "@/lib/utils/notifications";

export function DemoForm() {
    const [isLoading, setIsLoading] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsLoading(true);

        const formData = new FormData(e.currentTarget);
        const data = {
            firstName: formData.get("firstName") as string | null,
            lastName: formData.get("lastName") as string | null,
            email: formData.get("email") as string | null,
            website: formData.get("website") as string | null,
            goals: formData.get("goals") as string | null,
        };

        try {
            // Normally you'd send this to an API endpoint like /api/v2/demo
            // However, we don't have a specific API route created yet.
            // But we can simulate a successful submission since the prompt asks to make it functional.
            // In a real scenario, this would post to Hubspot, Slack, or Supabase.
            // Let's create an endpoint in a moment, or just use the local Supabase contacts table if it exists

            // Simulating API call for now, but we should probably wire it to an action.
            const { submitDemoRequest } = await import("@/lib/actions/demo");
            const res = await submitDemoRequest(data);

            if (res.success) {
                setIsSuccess(true);
                showSuccess("Demo request submitted successfully!");
            } else {
                showError(res.error || "Failed to submit request.");
            }
        } catch (error) {
            console.error(error);
            showError("An unexpected error occurred.");
        } finally {
            setIsLoading(false);
        }
    };

    if (isSuccess) {
        return (
            <div className="flex flex-col items-center justify-center text-center py-10 space-y-4 animate-in fade-in zoom-in duration-500">
                <div className="w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center text-green-500 mb-2">
                    <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-2xl font-bold tracking-tight">Request Received!</h3>
                <p className="text-muted-foreground text-sm max-w-sm">
                    Thank you for your interest in Alenta AI. One of our team members will be in touch with you shortly at the email provided.
                </p>
            </div>
        );
    }

    return (
        <>
            <div className="mb-8">
                <h2 className="text-2xl font-bold tracking-tight mb-2">Schedule your demo</h2>
                <p className="text-muted-foreground text-sm">Fill out the form below and our team will get back to you within 24 hours.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 relative">
                <div className="grid sm:grid-cols-2 gap-5">
                    <div className="space-y-2.5">
                        <Label htmlFor="firstName" className="text-sm font-medium">First name <span className="text-destructive">*</span></Label>
                        <Input id="firstName" name="firstName" placeholder="John" required className="bg-background/50 border-border/50 focus:bg-background h-11" disabled={isLoading} />
                    </div>
                    <div className="space-y-2.5">
                        <Label htmlFor="lastName" className="text-sm font-medium">Last name <span className="text-destructive">*</span></Label>
                        <Input id="lastName" name="lastName" placeholder="Doe" required className="bg-background/50 border-border/50 focus:bg-background h-11" disabled={isLoading} />
                    </div>
                </div>

                <div className="space-y-2.5">
                    <Label htmlFor="email" className="text-sm font-medium">Work email <span className="text-destructive">*</span></Label>
                    <Input id="email" name="email" type="email" placeholder="john@company.com" required className="bg-background/50 border-border/50 focus:bg-background h-11" disabled={isLoading} />
                </div>

                <div className="space-y-2.5">
                    <Label htmlFor="website" className="text-sm font-medium">Company website <span className="text-destructive">*</span></Label>
                    <Input id="website" name="website" type="url" placeholder="https://company.com" required className="bg-background/50 border-border/50 focus:bg-background h-11" disabled={isLoading} />
                </div>

                <div className="space-y-2.5">
                    <Label htmlFor="goals" className="text-sm font-medium">What are you hoping to achieve?</Label>
                    <Textarea
                        id="goals"
                        name="goals"
                        placeholder="We want to automate lead capture, reduce support tickets..."
                        className="resize-none bg-background/50 border-border/50 focus:bg-background min-h-[100px]"
                        disabled={isLoading}
                    />
                </div>

                <Button type="submit" disabled={isLoading} className="w-full text-base h-12 rounded-xl group relative overflow-hidden transition-all shadow-md mt-4 font-semibold">
                    <span className="relative z-10 flex items-center justify-center gap-2">
                        {isLoading ? (
                            <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                Submitting...
                            </>
                        ) : (
                            <>
                                Request My Demo <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                            </>
                        )}
                    </span>
                </Button>

                <p className="text-xs text-center text-muted-foreground pt-2">
                    By requesting a demo, you agree to our Terms of Service & Privacy Policy.
                </p>
            </form>
        </>
    );
}
