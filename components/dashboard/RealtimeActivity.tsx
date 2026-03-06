"use client";

import { useEffect, useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/Card";
import { Activity, MessageSquare, Bot, User } from "lucide-react";
import { cn } from "@/lib/utils";

export default function RealtimeActivity({ initialActivity }: { initialActivity: any[] }) {
    // To handle real-time updates for "Recent Activity", we will subscribe to the 'analytics_events' table.
    // However, since we don't have a direct 'getRecentActivity' function exposed yet (it was mocked),
    // we will start by rendering the static received initialActivity, and then append new events.

    // For this demonstration, we'll assume the initialActivity array structure matches what we expect from the DB.

    const [activities, setActivities] = useState<any[]>(initialActivity);
    const [realtimeError, setRealtimeError] = useState(false);
    const supabase = useMemo(() => createClient(), []);

    useEffect(() => {
        const channel = supabase
            .channel('realtime_activity_feed')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'analytics_events' },
                (payload) => {
                    console.log('Activity: New event detected', payload);
                    if (payload.eventType === 'INSERT') {
                        const newEvent = payload.new;
                        const meta = newEvent.metadata as any;
                        let description = `New event: ${newEvent.event_type}`;

                        if (newEvent.event_type === 'agent_created') {
                            description = `New agent <strong>${meta?.agent_name || 'Agent'}</strong> created`;
                        } else if (newEvent.event_type === 'message_sent') {
                            description = `User message received by <strong>${meta?.agent_name || 'Agent'}</strong>`;
                        } else if (newEvent.event_type === 'lead_captured') {
                            description = `New lead <strong>${meta?.lead_name || 'captured'}</strong> from ${meta?.agent_name || 'Agent'}`;
                        }

                        const activityItem = {
                            id: newEvent.id,
                            description: description,
                            timestamp: newEvent.created_at || new Date().toISOString(),
                        };

                        setActivities((prev) => [activityItem, ...prev].slice(0, 10));
                    }
                }
            )
            .subscribe((status, err) => {
                if (status === 'SUBSCRIBED') {
                    setRealtimeError(false);
                } else if (status === 'CHANNEL_ERROR') {
                    console.error('[RealtimeActivity] Channel error — live activity unavailable', err);
                    setRealtimeError(true);
                } else if (status === 'TIMED_OUT') {
                    console.error('[RealtimeActivity] Connection timed out');
                    setRealtimeError(true);
                }
            });

        return () => {
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    return (
        <Card className="rounded-3xl border border-border/50 dark:border-white/5 shadow-sm dark:shadow-none bg-white/50 dark:bg-black/20 backdrop-blur-sm overflow-hidden h-full">
            <div className="p-6 border-b border-border/10 flex items-center justify-between">
                <div>
                    <h3 className="font-bold text-lg text-foreground tracking-tight">Recent Activity</h3>
                    <p className="text-sm text-muted-foreground font-medium">Live updates from your workspace</p>
                </div>
                {realtimeError && (
                    <span className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-1 rounded-full font-medium">
                        ⚠ Realtime offline
                    </span>
                )}
            </div>
            <div className="p-0">
                <div className="max-h-[500px] overflow-y-auto custom-scrollbar p-6 space-y-8">
                    {activities.length === 0 ? (
                        <div className="text-left py-6">
                            <p className="text-sm text-muted-foreground font-medium">No recent activity.</p>
                        </div>
                    ) : (
                        activities.map((activity, i) => {
                            // Determine icon based on content (naive check, better to pass type)
                            let Icon = Activity;
                            let iconColor = "text-slate-500";
                            let iconBg = "bg-slate-500/10";

                            if (activity.description.includes("message")) {
                                Icon = MessageSquare;
                                iconColor = "text-violet-500";
                                iconBg = "bg-violet-500/10";
                            } else if (activity.description.includes("agent")) {
                                Icon = Bot;
                                iconColor = "text-primary";
                                iconBg = "bg-primary/10";
                            } else if (activity.description.includes("lead")) {
                                Icon = User;
                                iconColor = "text-emerald-500";
                                iconBg = "bg-emerald-500/10";
                            }

                            return (
                                <div key={activity.id || i} className="relative flex gap-4 animate-in fade-in slide-in-from-left-2 duration-300 group">
                                    {/* Vertical Line */}
                                    {i !== activities.length - 1 && (
                                        <div className="absolute left-[19px] top-10 bottom-[-32px] w-[2px] bg-border/40 group-hover:bg-border/60 transition-colors" />
                                    )}

                                    <div className={cn("relative z-10 w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm transition-transform group-hover:scale-110", iconBg)}>
                                        <Icon className={cn("w-5 h-5", iconColor)} />
                                    </div>

                                    <div className="flex-1 pt-0.5">
                                        <div className="flex items-center justify-between mb-1">
                                            <p className="text-sm font-medium text-foreground">
                                                {activity.description.split(/(<strong>.*?<\/strong>)/g).map((part: string, i: number) => {
                                                    if (part.startsWith("<strong>") && part.endsWith("</strong>")) {
                                                        return <strong key={i} className="font-semibold text-primary/90">{part.replace(/<\/?strong>/g, '')}</strong>;
                                                    }
                                                    return <span key={i}>{part}</span>;
                                                })}
                                            </p>
                                            <span className="text-[10px] text-muted-foreground font-medium bg-secondary/50 px-2 py-0.5 rounded-full whitespace-nowrap ml-2">
                                                {formatTimeAgo(activity.timestamp)}
                                            </span>
                                        </div>
                                        <p className="text-xs text-muted-foreground/80 line-clamp-1">
                                            {activity.description.includes("message") ? "User engaged via chat widget" :
                                                activity.description.includes("lead") ? "captured via organic traffic" : "System automated action"}
                                        </p>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </Card>
    );
}

function formatTimeAgo(dateString: string) {
    const date = new Date(dateString);
    // Guard against invalid date strings (bad DB values return NaN)
    if (isNaN(date.getTime())) return "Unknown";

    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return "Just now";

    const diffInMinutes = Math.floor(diffInSeconds / 60);
    if (diffInMinutes < 60) return `${diffInMinutes} min${diffInMinutes > 1 ? 's' : ''} ago`;

    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) return `${diffInHours} hour${diffInHours > 1 ? 's' : ''} ago`;

    const diffInDays = Math.floor(diffInHours / 24);
    if (diffInDays === 1) return "Yesterday";
    if (diffInDays < 7) return `${diffInDays} days ago`;

    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
