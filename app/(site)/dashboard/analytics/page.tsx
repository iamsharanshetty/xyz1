import { createClient } from "@/lib/supabase/server";
import RealtimeAnalyticsBoard from "@/components/analytics/RealtimeAnalyticsBoard";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata = {
    title: "Analytics | Alenta AI",
    description: "Real-time performance metrics and insights",
};

export default async function AnalyticsPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        redirect("/login");
    }

    const cookieStore = await cookies();
    let orgId = cookieStore.get("active_org_id")?.value;

    if (!orgId) {
        // Fallback or redirect if no org context
        // Usually ensured by layout, but safe to check
        const { ensurePersonalOrganization } = await import("@/lib/actions/organization");
        orgId = (await ensurePersonalOrganization()) || undefined;
    }

    if (!orgId) {
        return <div>Error loading organization context</div>;
    }

    // 1. Fetch Agents for Filter
    const { data: agents } = await supabase
        .from("agents")
        .select("id, name")
        .eq("organization_id", orgId);

    // 2. Fetch Initial Recent Activity (Union of Conversations and Leads)
    // We'll fetch them separately and merge/sort to match the board's expected format
    const activeAgentIds = agents?.map(a => a.id) || [];

    if (activeAgentIds.length === 0) {
        return (
            <div className="p-8">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">Analytics</h1>
                    <p className="text-muted-foreground mt-2">
                        Real-time insights and performance metrics
                    </p>
                </div>
                <RealtimeAnalyticsBoard initialEvents={[]} initialAgents={[]} />
            </div>
        )
    }

    // A. Conversations
    const { data: recentConvs } = await supabase
        .from("conversations")
        .select("id, created_at, agent_id, metadata")
        .in("agent_id", activeAgentIds)
        .order("created_at", { ascending: false })
        .limit(20);

    // B. Leads
    const { data: recentLeads } = await supabase
        .from("leads")
        .select("id, captured_at, agent_id, metadata")
        .in("agent_id", activeAgentIds)
        .order("captured_at", { ascending: false })
        .limit(20);

    // Merge and map to generic events
    const convEvents = (recentConvs || []).map(c => ({
        id: c.id,
        event_type: "conversation",
        created_at: c.created_at,
        agent_id: c.agent_id,
        metadata: c.metadata
    }));

    const leadEvents = (recentLeads || []).map(l => ({
        id: l.id,
        event_type: "lead",
        created_at: l.captured_at, // Map captured_at to created_at for sorting
        agent_id: l.agent_id,
        metadata: l.metadata
    }));

    const initialEvents = [...convEvents, ...leadEvents]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 50);

    return (
        <div className="p-8">
            <div className="mb-8">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Analytics</h1>
                <p className="text-muted-foreground mt-2">
                    Real-time insights and performance metrics
                </p>
            </div>

            <RealtimeAnalyticsBoard
                initialEvents={initialEvents}
                initialAgents={agents || []}
            />
        </div>
    );
}
