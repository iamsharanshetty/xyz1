
import { AgentCardSkeleton } from "@/components/skeletons/DashboardSkeletons"
import { Skeleton } from "@/components/ui/Skeleton"

export default function MyAgentsLoading() {
    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Header */}
            <div>
                <Skeleton className="h-9 w-48 mb-2" />
                <Skeleton className="h-5 w-96" />
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col md:flex-row gap-4">
                <Skeleton className="h-10 flex-1 rounded-md" />
                <div className="flex gap-2">
                    <Skeleton className="h-10 w-32 rounded-md" />
                    <Skeleton className="h-10 w-32 rounded-md" />
                </div>
            </div>

            {/* Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                    <AgentCardSkeleton key={i} />
                ))}
            </div>
        </div>
    )
}
