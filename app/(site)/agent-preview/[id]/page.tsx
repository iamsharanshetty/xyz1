import { getAgent as getAgentById } from "@/lib/actions/agents";
import { notFound } from "next/navigation";
import { AgentChatPage } from "@/components/agents/AgentChatPage";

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

    return (
        <AgentChatPage
            agentId={agent.id}
            agentName={settings.displayName || agent.name}
            agentUrl={websiteUrl}
            backHref={`/dashboard/agent/${agent.id}`}
            status={agent.status}
            // Saved settings passed first — AgentChatPage fills gaps from website
            initialLogoUrl={settings.logoUrl || ""}
            initialPrimaryColor={settings.primaryColor || ""}
            initialSecondaryColor={settings.secondaryColor || ""}
            initialBackgroundColor={settings.backgroundColor || ""}
            welcomeMessage={settings.welcomeMessage}
            fontFamily={settings.fontFamily}
            chatBubbleShape={settings.chatBubbleShape}
            headerStyle={settings.headerStyle}
            suggestedQuestions={settings.suggestedQuestions}
        />
    );
}
