"use client";

import { TrendingUp, TrendingDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

interface MetricCardProps {
    title: string;
    value: string;
    trend: string;
    subLabel?: string;
    trendDirection: "up" | "down";
}

export function MetricCard({
    title,
    value,
    trend,
    subLabel,
    trendDirection,
}: MetricCardProps) {
    const isPositive = trendDirection === "up";

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                    {title}
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{value}</div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                    <span
                        className={cn(
                            "flex items-center gap-1 font-medium",
                            isPositive ? "text-green-600 dark:text-green-400" : "text-red-500 dark:text-red-400"
                        )}
                    >
                        {isPositive ? (
                            <TrendingUp className="h-3 w-3" />
                        ) : (
                            <TrendingDown className="h-3 w-3" />
                        )}
                        {trend}
                    </span>
                    {subLabel && <span>{subLabel}</span>}
                </div>
            </CardContent>
        </Card>
    );
}
