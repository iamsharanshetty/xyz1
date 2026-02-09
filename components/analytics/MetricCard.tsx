"use client";

import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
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

    return (
        <Card className="relative overflow-hidden transition-all duration-500 shadow-sm hover:shadow-lg border-border/50 animate-in fade-in slide-in-from-bottom-4">
            <CardContent className="p-6">
                <div className="flex justify-between items-start mb-2">
                    <p className="text-sm font-medium text-muted-foreground">{title}</p>
                </div>

                <div className="flex items-baseline gap-2 mb-2">
                    <h3 className={cn(
                        "text-3xl font-bold tracking-tight text-foreground transition-all duration-300",
                        isPulsing && "animate-pulse"
                    )}>
                        {value}
                    </h3>
                </div>

                <div className="flex items-center gap-2">
                    <div className={cn(
                        "flex items-center gap-1 text-xs font-medium",
                        isPositive && "text-emerald-600",
                        !isPositive && !isNeutral && "text-red-600",
                        isNeutral && "text-muted-foreground"
                    )}>
                        {isPositive && <TrendingUp className="h-3 w-3" />}
                        {!isPositive && !isNeutral && <TrendingDown className="h-3 w-3" />}
                        {isNeutral && <Minus className="h-3 w-3" />}
                        {trend}
                    </div>
                    {subLabel && (
                        <p className="text-xs text-muted-foreground">{subLabel}</p>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
