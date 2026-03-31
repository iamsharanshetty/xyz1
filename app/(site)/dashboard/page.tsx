import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { Plus, Rocket } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatsBlock, AgentsBlock, ActivityBlock } from "./blocks";
import { StatsSkeleton, AgentListSkeleton, ActivitySkeleton } from "@/components/skeletons/DashboardSkeletons";

export default async function DashboardPage() {
    const { createClient } = await import("@/lib/supabase/server");
    const { cookies } = await import("next/headers");
    const { getUserProfile } = await import("@/lib/actions/user");

    const supabase = await createClient();
    const cookieStore = await cookies();

    // Parallelize initial checks
    const [{ data: { user } }, orgId] = await Promise.all([
        supabase.auth.getUser(),
        Promise.resolve(cookieStore.get("active_org_id")?.value)
    ]);

    if (!user) {
        const { redirect } = await import("next/navigation");
        return redirect("/login");
    }

    // Fetch profile for plan info
    const profile = await getUserProfile(user.id);
    const isReseller = profile?.plan_tier?.toLowerCase() === 'reseller' || profile?.plan_tier?.toLowerCase() === 'existing';

    // Restriction: Overview is for resellers only
    if (!isReseller) {
        const { redirect } = await import("next/navigation");
        return redirect("/dashboard/previous-agents");
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-700">
            {/* Page Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">Overview</h1>
                    <p className="text-muted-foreground mt-1">Welcome back. Here's what's happening today.</p>
                </div>
                <Link href="/dashboard/create">
                    <Button className="bg-purple-600 hover:bg-purple-700 text-white shadow-lg shadow-purple-500/20">
                        <Plus className="w-4 h-4 mr-2" />
                        New Agent
                    </Button>
                </Link>
            </div>

            {/* 1. Realtime Stats */}
            <Suspense fallback={<StatsSkeleton />}>
                <StatsBlock userId={user?.id} orgId={orgId} />
            </Suspense>

            <div className="grid lg:grid-cols-3 gap-8">
                {/* 2. Main Chart Section & Agent List */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Realtime Agent List */}
                    <Suspense fallback={<AgentListSkeleton />}>
                        <AgentsBlock userId={user?.id} orgId={orgId} />
                    </Suspense>
                </div>

                {/* 3. Right Sidebar / Insights */}
                <div className="space-y-6">
                    <Card className="rounded-3xl border-none shadow-xl overflow-hidden relative group">
                        <div className="absolute inset-0 bg-gradient-to-br from-primary via-purple-600 to-violet-600 opacity-90 transition-opacity group-hover:opacity-100" />
                        <div className="absolute inset-0 opacity-20 mix-blend-overlay pointer-events-none" style={{
                            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='5' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E")`,
                        }} />
                        <div className="absolute top-0 right-0 w-48 h-48 bg-white/20 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />
                        <div className="absolute bottom-0 left-0 w-32 h-32 bg-purple-500/30 rounded-full blur-2xl -ml-10 -mb-10 pointer-events-none" />

                        <div className="p-8 relative z-10">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-2 bg-white/20 backdrop-blur-md rounded-lg shadow-inner">
                                    <Rocket className="w-6 h-6 text-white" />
                                </div>
                                <h3 className="text-xl font-bold text-white tracking-tight">Upgrade to Pro</h3>
                            </div>

                            <p className="text-purple-50/90 text-sm mb-6 leading-relaxed font-medium">
                                Unlock unlimited agents, advanced analytics, and custom LLM fine-tuning to scale your business.
                            </p>

                            <Link href="/pricing" className="block">
                                <Button className="w-full bg-white text-primary hover:bg-purple-50 border-none font-bold shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-0.5">
                                    View Plans
                                </Button>
                            </Link>
                        </div>
                    </Card>
                </div>
            </div>

            {/* Realtime Activity Feed - Full Width */}
            <div className="w-full">
                <Suspense fallback={<ActivitySkeleton />}>
                    <ActivityBlock userId={user?.id} orgId={orgId} />
                </Suspense>
            </div>
        </div>
    )
}

