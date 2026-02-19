
import { AgentHeaderSkeleton, AgentTabsSkeleton } from "@/components/skeletons/DashboardSkeletons"

export default function AgentLoading() {
    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <AgentHeaderSkeleton />
            <AgentTabsSkeleton />
        </div>
    )
}
