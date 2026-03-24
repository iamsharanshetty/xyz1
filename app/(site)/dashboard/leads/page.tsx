import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LeadsClient } from "./LeadsClient";

export const metadata = {
    title: "Leads & Appointments | Alenta AI",
    description: "Manage your captured leads and appointments",
};

export default async function LeadsPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        redirect("/login");
    }

    const cookieStore = await cookies();
    let orgId = cookieStore.get("active_org_id")?.value;

    if (!orgId) {
        const { ensurePersonalOrganization } = await import("@/lib/actions/organization");
        orgId = (await ensurePersonalOrganization()) || undefined;
    }

    if (!orgId) {
        return <div>Error loading organization context</div>;
    }

    // Fetch agents for this org first to get their IDs
    const { data: agents } = await supabase
        .from("agents")
        .select("id, name")
        .eq("organization_id", orgId);
        
    const activeAgentIds = agents?.map(a => a.id) || [];
    
    let leads: any[] = [];
    if (activeAgentIds.length > 0) {
        const { data } = await supabase
            .from("leads")
            .select('*')
            .in("agent_id", activeAgentIds)
            .order("captured_at", { ascending: false });
            
        // Map agent names into the leads
        leads = (data || []).map(lead => {
            const agent = agents?.find(a => a.id === lead.agent_id);
            return {
                ...lead,
                agent_name: agent?.name || "Unknown Agent"
            };
        });
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="mb-6 md:mb-8">
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">Leads & Appointments</h1>
                <p className="text-muted-foreground mt-2">
                    Manage the leads and appointments captured natively by your agents.
                </p>
            </div>

            <Suspense fallback={<div className="h-64 rounded-xl border border-border/40 bg-card/30 animate-pulse"></div>}>
                <LeadsClient initialLeads={leads} />
            </Suspense>
        </div>
    );
}
