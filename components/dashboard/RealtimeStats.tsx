"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client"; // Assumes we have a client-side supabase helper
import { Card } from "@/components/ui/Card";
import { Bot, Activity, MessageSquare, ThumbsUp, TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatsData {
    total: number;
    active: number;
    messages: number;
    successRate?: number;
    successTrend?: number;
}

export default function RealtimeStats({ initialStats }: { initialStats: StatsData }) {
    const [stats, setStats] = useState<StatsData>(initialStats);
    const supabase = createClient();

    useEffect(() => {
        // Debug: Check environment variables
        console.log('[RealtimeStats] Environment check:', {
            hasSupabaseUrl: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
            hasAnonKey: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
            supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.substring(0, 30) + '...',
        });

        const handleStatsChange = async (payload: any) => {
            console.log('[RealtimeStats] Change detected:', {
                table: payload.table,
                eventType: payload.eventType,
                timestamp: new Date().toISOString()
            });
            try {
                const { getAgentStats } = await import("@/lib/actions/agents");
                const newStats = await getAgentStats();
                console.log('[RealtimeStats] Stats refreshed:', newStats);
                setStats(newStats);
            } catch (error) {
                console.error("[RealtimeStats] Failed to refresh stats:", error);
            }
        };

        console.log('[RealtimeStats] Setting up realtime subscription...');

        const channel = supabase
            .channel('realtime_stats_updates')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'agents' },
                handleStatsChange
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'conversations' },
                handleStatsChange
            )
            .subscribe((status, err) => {
                console.log('[RealtimeStats] Subscription status:', status);
                if (err) {
                    console.error('[RealtimeStats] Subscription error:', err);
                }
                if (status === 'SUBSCRIBED') {
                    console.log('✅ [RealtimeStats] Successfully subscribed to realtime updates');
                } else if (status === 'CHANNEL_ERROR') {
                    console.error('❌ [RealtimeStats] Channel error - realtime connection failed');
                } else if (status === 'TIMED_OUT') {
                    console.error('❌ [RealtimeStats] Connection timed out');
                } else if (status === 'CLOSED') {
                    console.warn('⚠️ [RealtimeStats] Channel closed');
                }
            });

        return () => {
            console.log('[RealtimeStats] Cleaning up subscription');
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    return (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <Card className="rounded-3xl border-none shadow-lg bg-gradient-to-br from-white/80 to-white/50 dark:from-slate-900/80 dark:to-slate-900/50 backdrop-blur-md overflow-hidden relative group hover:shadow-xl transition-all duration-300">
                <div className="absolute top-0 right-0 p-4 opacity-50 group-hover:opacity-100 transition-opacity">
                    <div className="p-2 bg-blue-500/10 rounded-xl">
                        <Bot className="w-5 h-5 text-blue-500" />
                    </div>
                </div>
                <div className="p-6">
                    <p className="text-sm font-medium text-muted-foreground mb-1">Total Agents</p>
                    <h3 className="text-3xl font-bold text-foreground tracking-tight">{stats.total}</h3>
                    <div className="mt-4 flex items-center text-xs text-muted-foreground">
                        <span className="inline-block w-2 H-2 rounded-full bg-blue-500 mr-2"></span>
                        Deployed across sites
                    </div>
                </div>
                <div className="absolute bottom-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            </Card>

            <Card className="rounded-3xl border-none shadow-lg bg-gradient-to-br from-white/80 to-white/50 dark:from-slate-900/80 dark:to-slate-900/50 backdrop-blur-md overflow-hidden relative group hover:shadow-xl transition-all duration-300">
                <div className="absolute top-0 right-0 p-4 opacity-50 group-hover:opacity-100 transition-opacity">
                    <div className="p-2 bg-emerald-500/10 rounded-xl">
                        <Activity className="w-5 h-5 text-emerald-500" />
                    </div>
                </div>
                <div className="p-6">
                    <p className="text-sm font-medium text-muted-foreground mb-1">Active Agents</p>
                    <h3 className="text-3xl font-bold text-foreground tracking-tight">{stats.active}</h3>
                    <div className="mt-4 flex items-center text-xs text-muted-foreground">
                        <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 mr-2 animate-pulse"></span>
                        Currently live
                    </div>
                </div>
                <div className="absolute bottom-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-500/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            </Card>

            <Card className="rounded-3xl border-none shadow-lg bg-gradient-to-br from-white/80 to-white/50 dark:from-slate-900/80 dark:to-slate-900/50 backdrop-blur-md overflow-hidden relative group hover:shadow-xl transition-all duration-300">
                <div className="absolute top-0 right-0 p-4 opacity-50 group-hover:opacity-100 transition-opacity">
                    <div className="p-2 bg-violet-500/10 rounded-xl">
                        <MessageSquare className="w-5 h-5 text-violet-500" />
                    </div>
                </div>
                <div className="p-6">
                    <p className="text-sm font-medium text-muted-foreground mb-1">Conversations</p>
                    <h3 className="text-3xl font-bold text-foreground tracking-tight">{stats.messages.toLocaleString()}</h3>
                    <div className="mt-4 flex items-center text-xs text-muted-foreground">
                        Total interactions
                    </div>
                </div>
                <div className="absolute bottom-0 left-0 w-full h-1 bg-gradient-to-r from-violet-500/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            </Card>

            <Card className="rounded-3xl border-none shadow-lg bg-gradient-to-br from-white/80 to-white/50 dark:from-slate-900/80 dark:to-slate-900/50 backdrop-blur-md overflow-hidden relative group hover:shadow-xl transition-all duration-300">
                <div className="absolute top-0 right-0 p-4 opacity-50 group-hover:opacity-100 transition-opacity">
                    <div className="p-2 bg-amber-500/10 rounded-xl">
                        <ThumbsUp className="w-5 h-5 text-amber-500" />
                    </div>
                </div>
                <div className="p-6">
                    <p className="text-sm font-medium text-muted-foreground mb-1">Success Rate</p>
                    <h3 className="text-3xl font-bold text-foreground tracking-tight">{stats.successRate ?? 0}%</h3>
                    <div className="mt-4 flex items-center text-xs font-medium">
                        {(stats.successTrend || 0) >= 0 ? (
                            <span className="text-emerald-500 flex items-center gap-1">
                                <TrendingUp className="w-3 h-3" />
                                {stats.successTrend ? `+${stats.successTrend}%` : '0%'}
                            </span>
                        ) : (
                            <span className="text-rose-500 flex items-center gap-1">
                                <TrendingDown className="w-3 h-3" />
                                {stats.successTrend}%
                            </span>
                        )}
                        <span className="text-muted-foreground ml-2 font-normal">vs last week</span>
                    </div>
                </div>
                <div className="absolute bottom-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            </Card>
        </div>
    );
}

function StatCard({ title, value, description, icon, trend, trendUp }: any) {
    // ... same as before ...
    return (
        <Card className="rounded-2xl border-border/50 bg-card shadow-sm p-6 flex flex-col justify-between hover:shadow-md transition-all duration-300 group">
            <div className="flex justify-between items-start mb-4">
                <div className="p-2 bg-secondary/50 rounded-lg group-hover:bg-blue-500/10 transition-colors">
                    {icon}
                </div>
                {trend && (
                    <span className={cn("text-xs font-medium px-2 py-1 rounded-full", trendUp ? "bg-green-500/10 text-green-600" : "bg-red-500/10 text-red-600")}>
                        {trend}
                    </span>
                )}
            </div>
            <div>
                <p className="text-sm font-medium text-muted-foreground mb-1">{title}</p>
                <h3 className="text-3xl font-bold text-foreground tracking-tight">{value}</h3>
                <p className="text-xs text-muted-foreground mt-2">{description}</p>
            </div>
        </Card>
    )
}
