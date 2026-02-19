import { Skeleton } from "@/components/ui/Skeleton"
import { Card, CardContent, CardHeader } from "@/components/ui/Card"

export function StatsSkeleton() {
    return (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
                <Card key={i} className="rounded-3xl border border-border/50 shadow-sm bg-card/50 backdrop-blur-sm overflow-hidden h-[180px]">
                    <div className="p-6 space-y-4">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-10 w-16" />
                        <Skeleton className="h-3 w-32" />
                    </div>
                </Card>
            ))}
        </div>
    )
}

export function AgentListSkeleton() {
    return (
        <Card className="border-none shadow-xl">
            <CardHeader>
                <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent className="space-y-4">
                {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-4 p-4 border border-border rounded-lg">
                        <Skeleton className="h-12 w-12 rounded-full" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-5 w-40" />
                            <Skeleton className="h-4 w-32" />
                        </div>
                        <Skeleton className="h-9 w-24" />
                    </div>
                ))}
            </CardContent>
        </Card>
    )
}

export function ActivitySkeleton() {
    return (
        <Card className="border-none shadow-xl">
            <CardHeader>
                <Skeleton className="h-6 w-40" />
            </CardHeader>
            <CardContent className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-start gap-3 p-3">
                        <Skeleton className="h-8 w-8 rounded-full" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-4 w-64" />
                            <Skeleton className="h-3 w-32" />
                        </div>
                    </div>
                ))}
            </CardContent>
        </Card>
    )
}

export function AnalyticsSkeleton() {
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                    <Card key={i} className="h-32 p-6 space-y-2 border-none shadow-xl">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-8 w-16" />
                    </Card>
                ))}
            </div>
            <Card className="h-96 w-full p-6 border-none shadow-xl">
                <Skeleton className="h-full w-full" />
            </Card>
        </div>
    )
}
