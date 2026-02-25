
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/server";
import AgentsGridBlock from "./block";
import { StatsSkeleton } from "@/components/skeletons/DashboardSkeletons";

export const dynamic = 'force-dynamic';

export default async function PreviousAgentsPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">My Agents</h1>
                    <p className="text-muted-foreground mt-1">Manage and monitor your deployed AI agents.</p>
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
