"use client";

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
import { cn } from "@/lib/utils";

interface ChartData {
    date: string;
    value: number;
}

interface AnalyticsChartProps {
    title: string;
    data?: ChartData[];
    color?: string;
    className?: string;
}

const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
        return (
            <div className="rounded-lg border bg-background/95 backdrop-blur-sm px-3 py-2 shadow-lg ring-1 ring-border/50">
                <p className="text-xs font-medium text-muted-foreground mb-1">{label}</p>
                <div className="flex items-center gap-2">
                    <span
                        className="h-2 w-2 rounded-full ring-2 ring-background"
                        style={{ backgroundColor: payload[0].color }}
                    />
                    <span className="font-semibold text-lg tabular-nums text-foreground tracking-tight">
                        {payload[0].value}
                    </span>
                </div>
            </div>
        );
    }
    return null;
};

export function AnalyticsChart({ title, data = [], color = "#7c3aed", className }: AnalyticsChartProps) {
    // Sanitize ID to ensure it works with SVG url reference (no parenthesis or special chars)
    const gradientId = `gradient-${title.replace(/[^a-zA-Z0-9]/g, '-').replace(/-+/g, '-').toLowerCase()}`;

    // Fallback data if none provided
    const chartData = data.length > 0 ? data : [
        { date: "Mon", value: 10 },
        { date: "Tue", value: 25 },
        { date: "Wed", value: 15 },
        { date: "Thu", value: 30 },
        { date: "Fri", value: 45 },
        { date: "Sat", value: 35 },
        { date: "Sun", value: 55 },
    ];

    return (
        <Card className={cn("overflow-hidden transition-all duration-500 hover:shadow-lg border-border/50", className)}>
            <CardHeader className="pb-4">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                    {title}
                </CardTitle>
            </CardHeader>
            <CardContent className="pl-0 pb-0">
                <div className="h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                            data={chartData}
                            margin={{ top: 10, right: 10, left: -20, bottom: 20 }}
                        >
                            <defs>
                                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                                    <stop offset="95%" stopColor={color} stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.4} />
                            <XAxis
                                dataKey="date"
                                tickLine={false}
                                axisLine={false}
                                tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                                dy={10}
                            />
                            <YAxis
                                tickLine={false}
                                axisLine={false}
                                tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                                tickFormatter={(value) => `${value}`}
                            />
                            <Tooltip
                                contentStyle={{
                                    backgroundColor: 'hsl(var(--popover))',
                                    border: '1px solid hsl(var(--border))',
                                    borderRadius: 'var(--radius)',
                                    color: 'hsl(var(--popover-foreground))',
                                    fontSize: '12px'
                                }}
                                itemStyle={{ color: color }}
                                cursor={{ stroke: 'hsl(var(--muted-foreground))', strokeOpacity: 0.2 }}
                                formatter={(value: number) => [value, "Conversations"]}
                            />
                            <Area
                                type="monotone"
                                dataKey="value"
                                stroke={color}
                                strokeWidth={2}
                                fillOpacity={1}
                                fill={`url(#${gradientId})`}
                                animationDuration={1500}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </CardContent>
        </Card>
    );
}
