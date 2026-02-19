
import { ProfileSkeleton } from "@/components/skeletons/DashboardSkeletons"
import { Skeleton } from "@/components/ui/Skeleton"

export default function ProfileLoading() {
    return (
        <div className="space-y-8 pt-2 pb-10 animate-in fade-in duration-500 max-w-4xl">
            <div className="space-y-1">
                <Skeleton className="h-9 w-64 mb-2" />
                <Skeleton className="h-5 w-96" />
            </div>
            <ProfileSkeleton />
        </div>
    )
}
