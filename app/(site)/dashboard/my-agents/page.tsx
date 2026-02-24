
import { getAgentsWithStats } from "@/lib/actions/agents";
import RealtimeAgentGrid from "@/components/agents/RealtimeAgentGrid";

import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { Plus } from "lucide-react";

export const dynamic = 'force-dynamic';

export default async function PreviousAgentsPage() {
    const agents = await getAgentsWithStats();
    // Trigger rebuild to fix styles


    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">My Agents</h1>
                    <p className="text-muted-foreground mt-1">Manage and monitor your deployed AI agents.</p>
                </div>
                <Link href="/dashboard/create">
                    <Button className="bg-purple-600 hover:bg-purple-700 text-white shadow-lg shadow-purple-500/20">
                        <Plus className="w-4 h-4 mr-2" />
                        New Agent
                    </Button>
                </Link>
            </div>

            <RealtimeAgentGrid initialAgents={agents as any[]} />
        </div>
    );
}
