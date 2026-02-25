"use client";

import { TrendingUp, TrendingDown, Activity } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

interface MetricCardProps {
    title: string;
    value: string;
    trend: string;
    subLabel?: string;
    trendDirection: "up" | "down" | "neutral";
    isPulsing?: boolean;
}

export function MetricCard({
    title,
    value,
    trend,
    subLabel,
    trendDirection,
    isPulsing,
}: MetricCardProps) {
    const isPositive = trendDirection === "up";
    const isNeutral = trendDirection === "neutral";

    // Clean up the trend string to remove hardcoded signs
    const cleanTrend = trend.replace(/^[+-]/, '');

    return (
        <Card className="relative overflow-hidden transition-all duration-500 shadow-sm hover:shadow-lg border border-border/40 bg-card/40 backdrop-blur-xl group">
            {/* Subtle premium gradient background */}
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

            <CardContent className="p-6 relative z-10">
                <div className="flex justify-between items-start mb-4">
                    <p className="text-sm font-semibold text-muted-foreground tracking-tight">{title}</p>
                    <div className="p-2 bg-secondary/50 rounded-lg text-muted-foreground shadow-sm">
                        <Activity className="h-4 w-4 opacity-50" />
                    </div>
                </div>

                <div className="flex flex-col gap-3">
                    <div className="flex items-baseline gap-2">
                        <h3 className={cn(
                            "text-4xl font-extrabold tracking-tight text-foreground transition-all duration-300",
                            isPulsing && "animate-pulse"
                        )}>
                            {value}
                        </h3>
                    </div>

                    <div className="flex items-center gap-2.5 mt-1">
                        <div className={cn(
                            "flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold shadow-sm border",
                            isPositive && "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
                            !isPositive && !isNeutral && "bg-red-500/10 text-red-600 border-red-500/20",
                            isNeutral && "bg-secondary text-muted-foreground border-border/50"
                        )}>
                            {isPositive && <TrendingUp className="h-3 w-3" />}
                            {!isPositive && !isNeutral && <TrendingDown className="h-3 w-3" />}
                            {isNeutral && <span className="font-bold text-sm leading-none opacity-80 mt-[1px]">±</span>}
                            <span>{cleanTrend}</span>
                        </div>
                        {subLabel && (
                            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{subLabel}</p>
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

