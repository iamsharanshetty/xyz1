import { getAgentStats, getAgents, getRecentActivity } from "@/lib/actions/agents";
import RealtimeStats from "@/components/dashboard/RealtimeStats";
import RealtimeAgentList from "@/components/dashboard/RealtimeAgentList";
import RealtimeActivity from "@/components/dashboard/RealtimeActivity";

export async function StatsBlock({ userId, orgId }: { userId: string | undefined, orgId?: string }) {
    const stats = await getAgentStats(userId, orgId);
    return <RealtimeStats initialStats={stats} />
}

export async function AgentsBlock({ userId, orgId }: { userId: string | undefined, orgId?: string }) {
    const agents = await getAgents(userId, orgId);
    return <RealtimeAgentList initialAgents={agents as any[]} />
}

export async function ActivityBlock({ userId, orgId }: { userId: string | undefined, orgId?: string }) {
    const activity = await getRecentActivity(userId, orgId);
    return <RealtimeActivity initialActivity={activity} />
}
