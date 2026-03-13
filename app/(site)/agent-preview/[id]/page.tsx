import { getAgent as getAgentById } from "@/lib/actions/agents";
import { notFound } from "next/navigation";
import { AgentChatPage } from "@/components/agents/AgentChatPage";
import { fetchWebsiteBrandingWithFallback } from "@/lib/services/branding";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface PageProps {
    params: Promise<{ id: string }>;
}

export default async function AgentPreviewPage({ params }: PageProps) {
    const { id } = await params;
    const agent = await getAgentById(id) as any;

    if (!agent) {
        return notFound();
    }

    const settings = agent.settings || {};
    const websiteUrl = settings.url || agent.website_url || "";

    // Server-side branding fetch — runs before the page renders, so no
    // flickering. Saved settings always take priority; if they're missing,
    // we fall back to live-scraping + Clearbit logo + domain-colour heuristics.
    let serverBranding: {
        logoUrl?: string;
        primaryColor?: string;
        secondaryColor?: string;
        backgroundColor?: string;
        fontFamily?: string;
    } = {};

    if (websiteUrl) {
        try {
            serverBranding = await fetchWebsiteBrandingWithFallback(websiteUrl);
        } catch {
            // silent — UI defaults will be used
        }
    }

    // Merge: saved DB settings win, then server-fetched branding, then empty
    const resolvedLogoUrl = settings.logoUrl || serverBranding.logoUrl || "";
    const resolvedPrimaryColor = settings.primaryColor || serverBranding.primaryColor || "";
    const resolvedSecondaryColor = settings.secondaryColor || serverBranding.secondaryColor || "";
    const resolvedBackgroundColor = settings.backgroundColor || serverBranding.backgroundColor || "";
    const resolvedFontFamily = settings.fontFamily || serverBranding.fontFamily || undefined;

    return (
        <AgentChatPage
            agentId={agent.id}
            agentName={settings.displayName || agent.name}
            agentUrl={websiteUrl}
            backHref={`/dashboard/agent/${agent.id}`}
            status={agent.status}
            initialLogoUrl={resolvedLogoUrl}
            initialPrimaryColor={resolvedPrimaryColor}
            initialSecondaryColor={resolvedSecondaryColor}
            initialBackgroundColor={resolvedBackgroundColor}
            welcomeMessage={settings.welcomeMessage}
            fontFamily={resolvedFontFamily}
            chatBubbleShape={settings.chatBubbleShape}
            headerStyle={settings.headerStyle}
            suggestedQuestions={settings.suggestedQuestions}
            isPreview={true}
        />
    );
}
