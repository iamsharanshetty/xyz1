import { getAgent as getAgentById } from "@/lib/actions/agents";
import { notFound, redirect } from "next/navigation";
import { AgentChatPage } from "@/components/agents/AgentChatPage";
import { createClient } from "@/lib/supabase/server";
import { AlertCircle, ArrowRight } from "lucide-react";
import Link from "next/link";

interface PageProps {
    params: Promise<{ id: string }>;
}

export default async function AgentPreviewPage({ params }: PageProps) {
    const { id } = await params;
    const agent = (await getAgentById(id)) as any;

    if (!agent) {
        return notFound();
    }

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    const isAnonymous = !user || user.is_anonymous;

    return (
        <div className="relative h-[calc(100vh)] md:h-[calc(100vh-64px)] w-full flex flex-col overflow-hidden">
            {isAnonymous && (
                <div className="bg-background border-b border-primary/20 text-foreground px-4 py-3 shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3 z-50">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="h-5 w-5 text-primary shrink-0" />
                        <p className="text-sm font-medium">
                            You are previewing this agent in a temporary session. By continuing, you agree to our{" "}
                            <Link href="/terms" className="underline hover:text-primary transition-colors">
                                Terms & Conditions
                            </Link>{" "}
                            and{" "}
                            <Link href="/privacy" className="underline hover:text-primary transition-colors">
                                Privacy Policy
                            </Link>. To save your agent, please create an account.
                        </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <Link
                            href={`/onboarding?redirect=/dashboard/agent/${agent.id}`}
                            className="text-xs font-semibold bg-primary hover:bg-primary/90 text-white px-3 py-1.5 rounded-md transition-colors flex items-center gap-1"
                        >
                            Get Started <ArrowRight className="w-3 h-3" />
                        </Link>
                        <Link
                            href="/pricing"
                            className="text-xs font-semibold bg-secondary hover:bg-secondary/80 text-foreground px-3 py-1.5 rounded-md transition-colors"
                        >
                            Subscribe
                        </Link>
                    </div>
                </div>
            )}

            <div className="flex-1 relative min-h-0 bg-background overflow-hidden">
                {isAnonymous && (
                    <div className="absolute inset-0 pointer-events-none z-[49] bg-background/5" />
                )}
                <AgentChatPage
                    agentId={agent.id}
                    agentName={agent.settings?.displayName || agent.name}
                    agentUrl={agent.settings?.url}
                    initialLogoUrl={agent.settings?.logoUrl}
                    initialPrimaryColor={agent.settings?.primaryColor}
                    backHref={`/dashboard/agent/${agent.id}`}
                    isPreview={true}
                />
            </div>
        </div>
    );
}
