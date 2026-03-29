
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/server";
import AgentsGridBlock from "./block";
import { StatsSkeleton } from "@/components/skeletons/DashboardSkeletons";

import { redirect } from "next/navigation";

export const dynamic = 'force-dynamic';

export default async function PreviousAgentsPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return redirect("/login");
    }

    // Fetch profile for plan info
    const { getUserProfile } = await import("@/lib/actions/user");
    const profile = await getUserProfile(user.id);
    const isReseller = profile?.plan_tier?.toLowerCase() === 'reseller' || profile?.plan_tier?.toLowerCase() === 'existing';

    // Fetch agents count and first agent
    const { data: agents } = await supabase
        .from("agents")
        .select("id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });

    const agentsCount = agents?.length || 0;

    // Handle redirection for non-resellers
    if (!isReseller) {
        if (agentsCount === 1 && agents) {
            return redirect(`/dashboard/agent/${agents[0].id}`);
        } else if (agentsCount === 0) {
            return redirect("/dashboard/create");
        }
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">
                        {isReseller ? "My Agents" : "My Agent"}
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        {isReseller 
                            ? "Manage and monitor your deployed AI agents." 
                            : "Manage and monitor your deployed AI agent."}
                    </p>
                </div>
                <Link href="/dashboard/create">
                    <Button className="bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/20">
                        <Plus className="w-4 h-4 mr-2" />
                        New Agent
                    </Button>
                </Link>
            </div>

            <Suspense fallback={<StatsSkeleton />}>
                <AgentsGridBlock userId={user?.id} />
            </Suspense>
        </div>
    );
}
