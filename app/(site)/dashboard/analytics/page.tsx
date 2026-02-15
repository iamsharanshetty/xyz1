import { getAnalyticsEvents, getAgents } from "@/lib/actions/agents";
import dynamic from "next/dynamic";

const RealtimeAnalyticsBoard = dynamic(() => import("@/components/analytics/RealtimeAnalyticsBoard"), {
    ssr: true, // Keep SSR true for SEO/Initial data but load it as a separate chunk
    loading: () => <div className="p-20 text-center animate-pulse text-muted-foreground bg-muted/20 rounded-xl border border-dashed">Loading Analytics Engine...</div>
});

export default async function AnalyticsPage() {
    const agents = await getAgents();
    const initialEvents = await getAnalyticsEvents(); // Still fetch globally for initial render or hydration

    return (
        <div className="space-y-8 pt-2 pb-10 animate-in fade-in duration-500">
            {/* Header Controls are now inside RealtimeAnalyticsBoard for state management */}
            <div className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Analytics</h1>
                <p className="text-muted-foreground">Monitor performance and engagement metrics across all agents.</p>
            </div>

            <RealtimeAnalyticsBoard
                initialEvents={initialEvents as any[]}
                initialAgents={agents as any[]}
            />
        </div>
    );
}
