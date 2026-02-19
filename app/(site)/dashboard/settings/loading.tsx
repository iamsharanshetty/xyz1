
import { SettingsSkeleton } from "@/components/skeletons/DashboardSkeletons"
import { Skeleton } from "@/components/ui/Skeleton"

export default function SettingsLoading() {
    return (
        <div className="space-y-8 pt-2 pb-10 max-w-5xl animate-in fade-in duration-500">
            <div>
                <Skeleton className="h-9 w-64 mb-2" />
                <Skeleton className="h-5 w-96" />
            </div>
            <SettingsSkeleton />
        </div>
    )
}
