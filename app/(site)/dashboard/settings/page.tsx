
import { getProfile } from "@/lib/actions/agents";
import RealtimeSettings from "@/components/settings/RealtimeSettings";
import { DeleteOrgCard } from "@/components/settings/DeleteOrgCard";
import { DeleteAccountCard } from "@/components/settings/DeleteAccountCard";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { Card } from "@/components/ui/Card";

export const dynamic = 'force-dynamic';

// Wrapper component to unwrap promise
async function SettingsContent({
    profilePromise,
    orgDetailsPromise,
    userOrgsPromise
}: {
    profilePromise: Promise<any>;
    orgDetailsPromise: Promise<any>;
    userOrgsPromise: Promise<any[]>;
}) {
    const [profile, orgDetails, allUserOrgs] = await Promise.all([
        profilePromise,
        orgDetailsPromise,
        userOrgsPromise
    ]);

    const organization = 'error' in orgDetails ? null : orgDetails.organization;
    const userRole = 'error' in orgDetails ? null : orgDetails.userRole;
    const ownedOrgs = allUserOrgs.filter(org => org.role === 'owner');

    return (
        <>
            <RealtimeSettings initialProfile={profile} initialOrganization={organization} />
            <div className="pt-8 border-t border-border space-y-8">
                <DeleteOrgCard ownedOrganizations={ownedOrgs} />
                <DeleteAccountCard />
            </div>
        </>
    );
}

function SettingsSkeleton() {
    return (
        <div className="space-y-6">
            <Card className="p-6 border-none shadow-md bg-card rounded-xl">
                <Skeleton className="h-6 w-40 mb-4" />
                <div className="space-y-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            </Card>
            <Card className="p-6 border-none shadow-md bg-card rounded-xl">
                <Skeleton className="h-6 w-40 mb-4" />
                <Skeleton className="h-20 w-full" />
            </Card>
        </div>
    );
}

export default async function SettingsPage() {
    const { getOrganizationDetails, getUserOrganizations } = await import("@/lib/actions/organization");

    // Start all fetches in parallel WITHOUT awaiting
    const profilePromise = getProfile();
    const orgDetailsPromise = getOrganizationDetails();
    const userOrgsPromise = getUserOrganizations();

    return (
        <div className="space-y-8 pt-2 pb-10 max-w-5xl animate-in fade-in duration-500">
            <div>
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Organization Settings</h1>
                <p className="text-muted-foreground mt-1">Manage global settings for your organization and agents.</p>
            </div>

            <Suspense fallback={<SettingsSkeleton />}>
                <SettingsContent
                    profilePromise={profilePromise}
                    orgDetailsPromise={orgDetailsPromise}
                    userOrgsPromise={userOrgsPromise}
                />
            </Suspense>
        </div>
    );
}
