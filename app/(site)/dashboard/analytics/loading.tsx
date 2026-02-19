
import { AnalyticsSkeleton } from "@/components/skeletons/DashboardSkeletons"
import { Skeleton } from "@/components/ui/Skeleton"

export default function AnalyticsLoading() {
    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div>
                <Skeleton className="h-9 w-48 mb-2" />
                <Skeleton className="h-5 w-96" />
            </div>
            <AnalyticsSkeleton />
        </div>
    )
}
