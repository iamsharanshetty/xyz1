"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { MetricCard } from "@/components/analytics/MetricCard";
import dynamic from "next/dynamic";
const AnalyticsChart = dynamic(() => import("@/components/analytics/AnalyticsChart").then(mod => mod.AnalyticsChart), {
    ssr: false,
    loading: () => <div className="h-[350px] w-full bg-muted/50 animate-pulse rounded-lg flex items-center justify-center text-muted-foreground">Loading Graphics...</div>
});
import { PremiumActivityFeed } from "@/components/analytics/PremiumActivityFeed";
import { Calendar, Users, MessageSquare, Zap, UserPlus, SlidersHorizontal } from "lucide-react";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/Select";

interface AnalyticsEvent {
    id: string;
    event_type: string;
    created_at: string;
    metadata?: any;
    agent_id?: string;
    [key: string]: any;
}

interface Agent {
    id: string;
    name: string;
}

interface RealtimeAnalyticsBoardProps {
    initialEvents: AnalyticsEvent[];
    initialAgents: Agent[];
}

export default function RealtimeAnalyticsBoard({ initialEvents, initialAgents }: RealtimeAnalyticsBoardProps) {
    const [events, setEvents] = useState<AnalyticsEvent[]>(initialEvents);
    // Agents data is available but we are strictly showing "all" view now
    const [selectedAgentId] = useState<"all">("all");
    const [timeRange, setTimeRange] = useState<"7d" | "30d" | "90d">("30d");
    const [analyticsData, setAnalyticsData] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [isPulsing, setIsPulsing] = useState(false);

    const supabase = createClient();

    // Fetch analytics data when filters change
    const fetchAnalytics = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/v2/analytics?agentId=${selectedAgentId}&timeRange=${timeRange}`);
            const data = await res.json();
            if (data.success) {
                setAnalyticsData(data.data);
                setIsPulsing(true);
                setTimeout(() => setIsPulsing(false), 2000);
            }
        } catch (error) {
            console.error("Failed to fetch analytics", error);
        } finally {
            setLoading(false);
        }
    }, [selectedAgentId, timeRange]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    // 1. Subscribe to everything (Real-time)
    useEffect(() => {
        const handleGenericChange = (payload: any, type: string) => {

            const newEvent = {
                id: payload.new.id,
                event_type: type,
                created_at: payload.new.created_at || payload.new.captured_at || new Date().toISOString(),
                agent_id: payload.new.agent_id,
                metadata: payload.new.metadata || {}
            } as AnalyticsEvent;

            setEvents((prev) => [newEvent, ...prev].slice(0, 1000));

            // Refresh dashboards if it's relevant to current filter
            if (selectedAgentId === "all" || selectedAgentId === payload.new.agent_id) {
                fetchAnalytics();
            }
        };

        const channel = supabase
            .channel('realtime_analytics_global')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversations' }, (p) => handleGenericChange(p, 'conversation'))
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'leads' }, (p) => handleGenericChange(p, 'lead'))
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'analytics_events' }, (p) => handleGenericChange(p, 'event'))
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [supabase, selectedAgentId, fetchAnalytics]);

    // Filter events
    const filteredEvents = selectedAgentId === "all"
        ? events
        : events.filter(e => e.agent_id === selectedAgentId);

    // Metrics
    const totalEvents = analyticsData?.summary?.totalConversations ?? filteredEvents.length;

    // Fix: Remove fake satisfaction calculation
    const engagementRate = analyticsData?.summary?.satisfactionRate
        ? Math.round(analyticsData.summary.satisfactionRate * 100)
        : 0;

    // Chart Data
    let dailyData = [];
    if (analyticsData?.conversationsByDay) {
        dailyData = analyticsData.conversationsByDay;
    } else {
        // Fix: Remove random data generation, show empty/flat state
        dailyData = Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (6 - i));
            const dateStr = d.toLocaleDateString('en-US', { weekday: 'short' });
            return { date: dateStr, value: 0 };
        });
    }

    const [mounted, setMounted] = useState(false);
    useEffect(() => { setMounted(true); }, []);

    // Transform events for Recent Activity Feed
    const recentActivities = filteredEvents.slice(0, 20).map(e => ({
        id: e.id,
        type: (e.event_type === 'conversation' ? 'message' :
            e.event_type === 'lead' ? 'signup' :
                e.event_type === 'click' ? 'click' : 'view') as any,
        description: e.event_type === 'conversation' ? 'New conversation started' :
            e.event_type === 'lead' ? 'New lead captured' :
                `Event: ${e.event_type}`,
        timestamp: e.created_at,
        metadata: e.metadata,
        user: { name: 'Visitor', email: 'visitor@example.com' }
    }));

    if (!mounted) return <div className="p-10 text-center text-muted-foreground animate-pulse">Initializing Board...</div>;

    return (
        <div className="space-y-6 animate-in fade-in duration-700">
            {/* Controls Bar - Standard */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                    <div className="p-2 bg-muted rounded-md text-foreground">
                        <SlidersHorizontal className="h-5 w-5" />
                    </div>
                    <div>
                        <h2 className="text-lg font-semibold tracking-tight">Overview</h2>
                        <p className="text-xs text-muted-foreground">Monitor your performance metrics</p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {/* Time Range Filter */}
                    <Select value={timeRange} onValueChange={(val: "7d" | "30d" | "90d") => setTimeRange(val)}>
                        <SelectTrigger className="h-9 w-[160px] !border-white/10">
                            <div className="flex items-center gap-2">
                                <Calendar className="h-4 w-4 opacity-50" />
                                <SelectValue />
                            </div>
                        </SelectTrigger>
                        <SelectContent align="end">
                            <SelectItem value="7d">Last 7 Days</SelectItem>
                            <SelectItem value="30d">Last 30 Days</SelectItem>
                            <SelectItem value="90d">Last 90 Days</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Dashboard Grid Layout */}
            {/* Dashboard Grid Layout */}
            <div className="space-y-6">

                {/* Top Row: Metrics (3 Cols) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="animate-in fade-in slide-in-from-bottom-8 duration-700" style={{ animationDelay: '0ms' }}>
                        <MetricCard
                            title="Total Conversations"
                            value={totalEvents.toLocaleString()}
                            trend={totalEvents > 0 ? "+0%" : "0%"}
                            subLabel="Vol."
                            trendDirection="neutral"
                            isPulsing={isPulsing}
                        />
                    </div>
                    <div className="animate-in fade-in slide-in-from-bottom-8 duration-700" style={{ animationDelay: '100ms' }}>
                        <MetricCard
                            title="Leads Captured"
                            value={(analyticsData?.summary?.totalLeads || 0).toLocaleString()}
                            trend={analyticsData?.summary?.totalLeads > 0 ? "+0" : "0"}
                            subLabel="New"
                            trendDirection="neutral"
                            isPulsing={isPulsing}
                        />
                    </div>
                    <div className="animate-in fade-in slide-in-from-bottom-8 duration-700" style={{ animationDelay: '200ms' }}>
                        <MetricCard
                            title="Satisfaction"
                            value={`${engagementRate}%`}
                            trend="0%"
                            subLabel="CSAT"
                            trendDirection="neutral"
                            isPulsing={isPulsing}
                        />
                    </div>
                </div>

                {/* Bottom Row: Main Chart & Feed (4 Cols) */}
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                    {/* Middle Row: Main Chart (3/4 width) & Feed (1/4 width sidebar) */}
                    <div className="lg:col-span-3 space-y-6 animate-in fade-in slide-in-from-bottom-8 duration-1000" style={{ animationDelay: '400ms' }}>
                        <AnalyticsChart
                            title={`Traffic Volume (${timeRange})`}
                            data={dailyData}
                            color="#7c3aed" // Professional Purple
                            className="h-[350px]"
                        />
                    </div>
                    {/* Right Sidebar: Activity Feed */}
                    <div className="lg:col-span-1 animate-in fade-in slide-in-from-bottom-8 duration-1000" style={{ animationDelay: '500ms' }}>
                        <PremiumActivityFeed
                            activities={recentActivities}
                            className="h-full min-h-[500px] lg:max-h-[674px]"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
