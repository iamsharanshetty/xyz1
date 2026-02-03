"use client";

import { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from "recharts";
import { Activity } from "lucide-react";

interface AnalyticsEvent {
    id: string;
    event_type: string;
    created_at: string;
    [key: string]: any;
}

interface LiveActivityChartProps {
    events: AnalyticsEvent[];
}

export function LiveActivityChart({ events }: LiveActivityChartProps) {
    const [currentTime, setCurrentTime] = useState(Date.now());

    // Update time every second to keep the graph moving
    useEffect(() => {
        const interval = setInterval(() => setCurrentTime(Date.now()), 1000);
        return () => clearInterval(interval);
    }, []);

    // Generate data for the last 60 seconds
    const data = useMemo(() => {
        const now = new Date();
        const sixtySecondsAgo = new Date(now.getTime() - 60000);

        // Initialize buckets for each second
        const buckets = new Map<number, number>();
        for (let i = 0; i < 60; i++) {
            const t = new Date(now.getTime() - i * 1000);
            t.setMilliseconds(0);
            buckets.set(t.getTime(), 0);
        }

        // Fill buckets with events
        events.forEach(e => {
            const t = new Date(e.created_at);
            if (t >= sixtySecondsAgo) {
                t.setMilliseconds(0);
                const timeKey = t.getTime();
                // Find nearest bucket (should be exact if strict, but safety check)
                if (buckets.has(timeKey)) {
                    buckets.set(timeKey, (buckets.get(timeKey) || 0) + 1);
                }
            }
        });

        // Convert to array and sort
        return Array.from(buckets.entries())
            .map(([time, value]) => ({
                time,
                value,
                label: new Date(time).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
            }))
            .sort((a, b) => a.time - b.time);

    }, [events, currentTime]); // Re-calc when events change or clock ticks

    // Calculate current "Activity Level" (events in last 10s)
    const currentActivityLevel = useMemo(() => {
        const tenSecondsAgo = Date.now() - 10000;
        return events.filter(e => new Date(e.created_at).getTime() > tenSecondsAgo).length;
    }, [events, currentTime]);

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-muted-foreground animate-pulse" />
                    <CardTitle className="text-base font-medium">
                        Live Activity Monitor
                    </CardTitle>
                </div>
                <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                        <span className={`animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75 ${currentActivityLevel > 0 ? 'duration-1000' : 'duration-[3000ms]'}`}></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                    </span>
                    <span className="text-xs font-mono text-muted-foreground">
                        {currentActivityLevel > 0 ? `${currentActivityLevel} events/10s` : 'Deep Sleep'}
                    </span>
                </div>
            </CardHeader>
            <CardContent className="pl-2">
                <div className="h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                            data={data}
                            margin={{ top: 5, right: 0, left: 0, bottom: 0 }}
                        >
                            <defs>
                                <linearGradient id="liveActivityGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                            <Tooltip
                                contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', color: '#f8fafc' }}
                                itemStyle={{ color: '#60a5fa' }}
                                labelStyle={{ color: '#94a3b8' }}
                            />
                            <Area
                                isAnimationActive={false}
                                type="monotone"
                                dataKey="value"
                                stroke="#3b82f6"
                                strokeWidth={2}
                                fill="url(#liveActivityGradient)"
                            />
                            <XAxis
                                dataKey="label"
                                hide
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                <div className="flex justify-between px-6 text-[10px] text-slate-500 font-mono mt-2">
                    <span>60 seconds ago</span>
                    <span>LIVE</span>
                </div>
            </CardContent>
        </Card>
    );
}
