import Link from "next/link";
import { cn } from "@/lib/utils";
import { getAgents, getAgentStats, getRecentActivity } from "@/lib/actions/agents";
import { Button } from "@/components/ui/Button";
import { Plus, Rocket } from "lucide-react";
import { Card } from "@/components/ui/Card";

import RealtimeStats from "@/components/dashboard/RealtimeStats";
import RealtimeAgentList from "@/components/dashboard/RealtimeAgentList";
import RealtimeActivity from "@/components/dashboard/RealtimeActivity";

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
    const { createClient } = await import("@/lib/supabase/server");
    const { cookies } = await import("next/headers");

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const cookieStore = await cookies();
    const orgId = cookieStore.get("active_org_id")?.value;

    // Fetch all dashboard data in parallel
    const [stats, agents, activity] = await Promise.all([
        getAgentStats(user?.id, orgId),
        getAgents(user?.id, orgId),
        getRecentActivity(user?.id, orgId)
    ]);

    return (
        <div className="space-y-8 animate-in fade-in duration-700">
            {/* Page Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">Overview</h1>
                    <p className="text-muted-foreground mt-1">Welcome back. Here's what's happening today.</p>
                </div>
                <Link href="/dashboard/create">
                    <Button className="bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/20">
                        <Plus className="w-4 h-4 mr-2" />
                        New Agent
                    </Button>
                </Link>
            </div>

            {/* 1. Realtime Stats */}
            <RealtimeStats initialStats={stats} />

            <div className="grid lg:grid-cols-3 gap-8">
                {/* 2. Main Chart Section & Agent List */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Realtime Agent List */}
                    <RealtimeAgentList initialAgents={agents as any[]} />
                </div>

                {/* 3. Right Sidebar / Insights */}
                <div className="space-y-6">
                    <Card className="rounded-3xl border-none shadow-xl overflow-hidden relative group">
                        <div className="absolute inset-0 bg-gradient-to-br from-violet-600 via-purple-600 to-blue-600 opacity-90 transition-opacity group-hover:opacity-100" />
                        <div className="absolute inset-0 bg-[url('/noise.png')] opacity-20 mix-blend-overlay" />
                        <div className="absolute top-0 right-0 w-48 h-48 bg-white/20 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />
                        <div className="absolute bottom-0 left-0 w-32 h-32 bg-indigo-500/30 rounded-full blur-2xl -ml-10 -mb-10 pointer-events-none" />

                        <div className="p-8 relative z-10">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-2 bg-white/20 backdrop-blur-md rounded-lg shadow-inner">
                                    <Rocket className="w-6 h-6 text-white" />
                                </div>
                                <h3 className="text-xl font-bold text-white tracking-tight">Upgrade to Pro</h3>
                            </div>

                            <p className="text-blue-50/90 text-sm mb-6 leading-relaxed font-medium">
                                Unlock unlimited agents, advanced analytics, and custom LLM fine-tuning to scale your business.
                            </p>

                            <Link href="/pricing" className="block">
                                <Button className="w-full bg-white text-violet-700 hover:bg-blue-50 border-none font-bold shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-0.5">
                                    View Plans
                                </Button>
                            </Link>
                        </div>
                    </Card>
                </div>
            </div>

            {/* Realtime Activity Feed - Full Width */}
            <div className="w-full">
                <RealtimeActivity initialActivity={activity} />
            </div>
        </div>
    )
}

