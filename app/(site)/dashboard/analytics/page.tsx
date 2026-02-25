import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AnalyticsBlock from "./block";
import { AnalyticsSkeleton } from "@/components/skeletons/DashboardSkeletons";

export const metadata = {
    title: "Analytics | Alenta AI",
    description: "Real-time performance metrics and insights",
};

export default async function AnalyticsPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        redirect("/login");
    }

    const cookieStore = await cookies();
    let orgId = cookieStore.get("active_org_id")?.value;

    if (!orgId) {
        const { ensurePersonalOrganization } = await import("@/lib/actions/organization");
        orgId = (await ensurePersonalOrganization()) || undefined;
    }

    if (!orgId) {
        return <div>Error loading organization context</div>;
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="mb-6 md:mb-8">
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">Analytics</h1>
                <p className="text-muted-foreground mt-2">
                    Real-time insights and performance metrics
                </p>
            </div>

            <Suspense fallback={<AnalyticsSkeleton />}>
                <AnalyticsBlock orgId={orgId} />
            </Suspense>
        </div>
    );
}
