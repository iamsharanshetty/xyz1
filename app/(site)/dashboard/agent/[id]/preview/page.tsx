import { getAgent as getAgentById } from "@/lib/actions/agents";
import { notFound } from "next/navigation";
import { AgentChatPage } from "@/components/agents/AgentChatPage";

interface PageProps {
    params: Promise<{ id: string }>;
}

export default async function AgentPreviewPage({ params }: PageProps) {
    const { id } = await params;
    const agent = await getAgentById(id) as any;

    if (!agent) {
        return notFound();
    }

    return (
        <AgentChatPage
            agentId={agent.id}
            agentName={agent.settings?.displayName || agent.name}
            agentUrl={agent.settings?.url}
            initialLogoUrl={agent.settings?.logoUrl}
            initialPrimaryColor={agent.settings?.primaryColor}
            backHref={`/dashboard/agent/${agent.id}`}
        />
    );
}
