"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { MessageSquare, MousePointerClick, UserPlus, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

interface ActivityItem {
    id: string;
    type: "message" | "click" | "signup" | "view";
    user?: {
        name: string;
        avatar?: string;
        email: string;
    };
    description: string;
    timestamp: string;
    metadata?: any;
}

interface PremiumActivityFeedProps {
    activities: ActivityItem[];
    className?: string;
}

const getIcon = (type: string) => {
    switch (type) {
        case "message":
            return <MessageSquare className="h-4 w-4 text-primary" />;
        case "click":
            return <MousePointerClick className="h-4 w-4 text-orange-500" />;
        case "signup":
            return <UserPlus className="h-4 w-4 text-green-500" />;
        default:
            return <Zap className="h-4 w-4 text-purple-500" />;
    }
};

const getBadgeVariant = (type: string) => {
    switch (type) {
        case "message":
            return "default";
        case "click":
            return "secondary";
        case "signup":
            return "outline";
        default:
            return "secondary";
    }
};

export function PremiumActivityFeed({ activities, className }: PremiumActivityFeedProps) {
    // Animation for new items could be added here

    return (
        <Card className={cn(
            "h-full overflow-hidden border-border/50 bg-background/50 backdrop-blur-xl hover:shadow-lg transition-all duration-300",
            className
        )}>
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-medium flex items-center gap-2">
                        <ActivityIcon />
                        Real-time Feed
                    </CardTitle>
                    <Badge variant="outline" className="animate-pulse bg-green-500/10 text-green-500 border-green-500/20">
                        <span className="flex h-1.5 w-1.5 rounded-full bg-green-500 mr-1.5"></span>
                        Live
                    </Badge>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                <ScrollArea className="h-[400px] px-6 pb-6">
                    <div className="space-y-6">
                        {activities.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-[200px] text-muted-foreground text-sm">
                                <Zap className="h-8 w-8 mb-2 opacity-20" />
                                <p>Waiting for live events...</p>
                            </div>
                        ) : (
                            activities.map((activity, index) => (
                                <div key={activity.id} className="relative pl-10 pb-6 last:pb-0 group">
                                    {/* Timeline line */}
                                    {index !== activities.length - 1 && (
                                        <div className="absolute left-[15px] top-6 bottom-[-6px] w-[2px] bg-gradient-to-b from-border to-transparent rounded-full" />
                                    )}

                                    {/* Timeline dot */}
                                    <div className="absolute left-[3px] top-1 h-6 w-6 rounded-full flex items-center justify-center z-10 shadow-sm mix-blend-luminosity hover:mix-blend-normal transition-all duration-300">
                                        <div className="absolute inset-0 rounded-full opacity-20" style={{
                                            backgroundColor: activity.type === 'message' ? '#8C36D1' :
                                                activity.type === 'click' ? '#f97316' :
                                                    activity.type === 'signup' ? '#22c55e' : '#a855f7'
                                        }} />
                                        {getIcon(activity.type)}
                                    </div>

                                    <div className="flex flex-col gap-1.5 mt-0.5">
                                        <div className="flex items-center justify-between">
                                            <p className="text-sm font-semibold text-foreground tracking-tight">
                                                {activity.user?.name || "Anonymous Visitor"}
                                            </p>
                                            <span className="text-[11px] font-medium text-muted-foreground/70 tracking-wider uppercase tabular-nums">
                                                {new Date(activity.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                        <p className="text-[13px] text-muted-foreground/90 leading-snug">
                                            {activity.description}
                                        </p>
                                        {activity.metadata && (
                                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                                                {Object.entries(activity.metadata).map(([key, value]) => {
                                                    // Don't show timestamp in metadata since we show it above
                                                    if (key === 'timestamp') return null;
                                                    return (
                                                        <Badge key={key} variant="secondary" className="px-2 py-0.5 text-[10px] font-medium bg-secondary/50 hover:bg-secondary text-secondary-foreground/80 border-transparent transition-colors rounded-md">
                                                            <span className="opacity-60 mr-1 capitalize">{key.replace(/_/g, ' ')}:</span>
                                                            {String(value)}
                                                        </Badge>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </ScrollArea>
            </CardContent>
        </Card>
    );
}

function ActivityIcon() {
    return (
        <div className="relative">
            <div className="absolute -inset-1 rounded-full bg-primary/20 animate-ping" />
            <Zap className="h-4 w-4 text-primary relative z-10" />
        </div>
    )
}
