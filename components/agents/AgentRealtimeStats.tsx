"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Activity } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface AgentRealtimeStatsProps {
    agentId: string;
    initialStats: {
        totalMessages: number;
        lastActive: string | null;
    };
}

export function AgentRealtimeStats({ agentId, initialStats }: AgentRealtimeStatsProps) {
    const [stats, setStats] = useState(initialStats);
    const supabase = createClient();

    useEffect(() => {
        const channel = supabase
            .channel(`agent_stats_${agentId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'conversations',
                    filter: `agent_id=eq.${agentId}`
                },
                (payload) => {
                    // Update stats on new conversation
                    setStats(prev => ({
                        totalMessages: prev.totalMessages + 2, // User + Assistant
                        lastActive: payload.new.created_at
                    }));
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [agentId, supabase]);

    return (
        <Card className="glass-card rounded-2xl overflow-hidden border-none shadow-lg">
            <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                    <Activity className="w-5 h-5 text-purple-500" /> Stats
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                    Real-time performance metrics
                </p>
            </CardHeader>
            <CardContent className="space-y-2">
                <div className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground">Total Messages</span>
                    <span className="font-bold">{stats.totalMessages}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground">Last Active</span>
                    <span className="font-bold">
                        {stats.lastActive
                            ? formatDistanceToNow(new Date(stats.lastActive), { addSuffix: true })
                            : "Never"}
                    </span>
                </div>
            </CardContent>
        </Card>
    );
}
