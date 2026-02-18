import { getAgentsWithStats } from "@/lib/actions/agents";
import RealtimeAgentGrid from "@/components/agents/RealtimeAgentGrid";

export default async function AgentsGridBlock({ userId }: { userId: string | undefined }) {
    const agents = await getAgentsWithStats(userId);
    return <RealtimeAgentGrid initialAgents={agents as any[]} />;
}
