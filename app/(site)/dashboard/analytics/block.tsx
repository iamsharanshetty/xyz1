import { createClient } from "@/lib/supabase/server";
import RealtimeAnalyticsBoard from "@/components/analytics/RealtimeAnalyticsBoard";

export default async function AnalyticsBlock({ orgId }: { orgId: string }) {
    const supabase = await createClient();

    // 1. Fetch Agents for Filter
    const { data: agents } = await supabase
        .from("agents")
        .select("id, name")
        .eq("organization_id", orgId);

    const activeAgentIds = agents?.map(a => a.id) || [];

    if (activeAgentIds.length === 0) {
        return <RealtimeAnalyticsBoard initialEvents={[]} initialAgents={[]} />
    }

    // 2. Parallel Fetch: Conversations & Leads
    const [recentConvsResult, recentLeadsResult] = await Promise.all([
        supabase
            .from("conversations")
            .select("id, created_at, agent_id, metadata")
            .in("agent_id", activeAgentIds)
            .order("created_at", { ascending: false })
            .limit(20),
        supabase
            .from("leads")
            .select("id, captured_at, agent_id, metadata")
            .in("agent_id", activeAgentIds)
            .order("captured_at", { ascending: false })
            .limit(20)
    ]);

    const recentConvs = recentConvsResult.data || [];
    const recentLeads = recentLeadsResult.data || [];

    // Merge and map to generic events
    const convEvents = recentConvs.map(c => ({
        id: c.id,
        event_type: "conversation",
        created_at: c.created_at || new Date().toISOString(),
        agent_id: c.agent_id,
        metadata: c.metadata
    }));

    const leadEvents = recentLeads.map(l => ({
        id: l.id,
        event_type: "lead",
        created_at: l.captured_at || new Date().toISOString(), // Map captured_at to created_at for sorting
        agent_id: l.agent_id,
        metadata: l.metadata
    }));

    const initialEvents = [...convEvents, ...leadEvents]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 50);

    return (
        <RealtimeAnalyticsBoard
            initialEvents={initialEvents}
            initialAgents={agents || []}
        />
    );
}
