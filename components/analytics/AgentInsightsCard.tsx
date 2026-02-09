"use client";

import { Card, CardContent } from "@/components/ui/Card";

interface TopicInsight {
    topic: string;
    count: number;
    percentage: number;
}

interface AgentInsightsCardProps {
    insights?: TopicInsight[];
}

export function AgentInsightsCard({ insights = [] }: AgentInsightsCardProps) {
    // Fallback if no data yet
    const displayInsights = insights.length > 0 ? insights : [
        { topic: "No data yet", count: 0, percentage: 0 }
    ];

    return (
        <Card className="rounded-xl border border-slate-100 shadow-sm bg-white p-6 h-full dark:bg-slate-900 dark:border-slate-800">
            <CardContent className="p-0 space-y-6">
                <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                        Topic Insights
                    </h3>
                    <p className="text-xs text-slate-500">
                        Top recurring user questions identified by AI
                    </p>
                </div>

                <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-4">
                        Common Queries (Last 50 msgs)
                    </h4>
                    <div className="space-y-4">
                        {displayInsights.map((item, index) => (
                            <div key={index} className="flex items-center gap-4">
                                <div className="flex-1 text-xs font-bold text-blue-900 dark:text-blue-300 min-w-[140px] truncate" title={item.topic}>
                                    {item.topic}
                                </div>
                                <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-blue-600 rounded-full transition-all duration-1000"
                                        style={{ width: `${item.percentage}%` }}
                                    />
                                </div>
                                <div className="text-xs font-bold text-slate-500 w-10 text-right">
                                    ({item.count})
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
