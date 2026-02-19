
import { TeamListSkeleton } from "@/components/skeletons/DashboardSkeletons"

export default function TeamLoading() {
    return (
        <div className="space-y-8 pt-2 pb-10 max-w-5xl animate-in fade-in duration-500">
            <TeamListSkeleton />
        </div>
    )
}
