import { Skeleton } from "@/components/ui/Skeleton"
import { Card, CardContent, CardHeader } from "@/components/ui/Card"

export function StatsSkeleton() {
    return (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
                <Card key={i} className="rounded-3xl border-none shadow-sm bg-white/[0.03] backdrop-blur-sm overflow-hidden h-[180px]">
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
                    <div key={i} className="flex items-center gap-4 p-4 border-none bg-white/[0.02] rounded-lg">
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

// ✅ NEW: Reusable Agent Skeletons

export function AgentCardSkeleton() {
    return (
        <Card className="rounded-xl border-none shadow-sm bg-white/[0.03] h-[320px] flex flex-col">
            <CardContent className="p-6 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-4 flex-1">
                        <Skeleton className="w-10 h-10 rounded-lg" />
                        <div className="space-y-2 flex-1">
                            <Skeleton className="h-5 w-24" />
                            <Skeleton className="h-3 w-16" />
                        </div>
                    </div>
                </div>
                <div className="space-y-2 mb-6">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                </div>
                <div className="flex gap-2 mb-6 mt-auto">
                    <Skeleton className="h-6 w-16 rounded-md" />
                    <Skeleton className="h-6 w-16 rounded-md" />
                </div>
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/[0.05] mt-auto">
                    <div className="space-y-2">
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="h-5 w-12" />
                    </div>
                    <div className="space-y-2">
                        <Skeleton className="h-3 w-20" />
                        <Skeleton className="h-5 w-16" />
                    </div>
                </div>
                <div className="flex gap-2 mt-6">
                    <Skeleton className="h-8 flex-1 rounded-md" />
                    <Skeleton className="h-8 flex-1 rounded-md" />
                </div>
            </CardContent>
        </Card>
    )
}

export function AgentHeaderSkeleton() {
    return (
        <div className="flex items-center gap-4 mb-6">
            <Skeleton className="w-10 h-10 rounded-full" />
            <div className="flex-1">
                <div className="flex items-center gap-3">
                    <Skeleton className="h-8 w-48" />
                    <Skeleton className="h-6 w-16 rounded-full" />
                </div>
            </div>
            <div className="flex gap-2">
                <Skeleton className="h-10 w-32 rounded-md" />
            </div>
        </div>
    )
}

export function AgentTabsSkeleton() {
    return (
        <div className="space-y-6">
            <div className="flex gap-2 border-b border-white/[0.05] pb-2">
                <Skeleton className="h-10 w-32 rounded-md" />
                <Skeleton className="h-10 w-32 rounded-md" />
                <Skeleton className="h-10 w-32 rounded-md" />
                <Skeleton className="h-10 w-32 rounded-md" />
            </div>
            <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map((i) => (
                        <Card key={i} className="p-4 space-y-2 border-none bg-white/[0.03]">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-8 w-16" />
                        </Card>
                    ))}
                </div>
                <Card className="h-96 w-full p-6 border-none bg-white/[0.03]">
                    <Skeleton className="h-full w-full" />
                </Card>
            </div>
        </div>
    )
}
// ✅ NEW: Reusable Profile & Settings Skeletons

export function ProfileSkeleton() {
    return (
        <div className="space-y-6">
            <Card className="p-8 border-none shadow-sm bg-white/[0.03] rounded-xl">
                <div className="space-y-8">
                    {/* Header */}
                    <div className="flex items-center gap-6">
                        <Skeleton className="h-24 w-24 rounded-full" />
                        <div className="space-y-3">
                            <Skeleton className="h-6 w-48" />
                            <Skeleton className="h-4 w-64" />
                        </div>
                    </div>
                    {/* Form Fields */}
                    <div className="grid gap-6 max-w-2xl">
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    </div>
                </div>
            </Card>
        </div>
    )
}

export function SettingsSkeleton() {
    return (
        <div className="space-y-6">
            <Card className="p-6 border-none shadow-sm bg-white/[0.03] rounded-xl">
                <Skeleton className="h-6 w-40 mb-6" />
                <div className="space-y-6 max-w-xl">
                    <div className="space-y-2">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                    <div className="space-y-2">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                    <div className="space-y-2">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </div>
            </Card>
            <Card className="p-6 border-none shadow-sm bg-white/[0.03] rounded-xl">
                <Skeleton className="h-6 w-40 mb-4" />
                <Skeleton className="h-24 w-full rounded-lg" />
            </Card>
        </div>
    )
}

// ✅ NEW: Reusable Team Skeleton

export function TeamListSkeleton() {
    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div className="space-y-2">
                    <Skeleton className="h-8 w-32" />
                    <Skeleton className="h-4 w-64" />
                </div>
                <Skeleton className="h-10 w-32 rounded-md" />
            </div>

            <Card className="border-none shadow-sm bg-white/[0.03] rounded-xl overflow-hidden">
                <div className="p-4 border-b border-white/[0.05] bg-white/[0.02] flex items-center justify-between">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-16" />
                </div>
                <div className="divide-y divide-white/[0.05]">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="p-4 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <Skeleton className="h-10 w-10 rounded-full" />
                                <div className="space-y-1">
                                    <Skeleton className="h-4 w-32" />
                                    <Skeleton className="h-3 w-40" />
                                </div>
                            </div>
                            <Skeleton className="h-6 w-20 rounded-full" />
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-8 w-8 rounded-md" />
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    )
}

