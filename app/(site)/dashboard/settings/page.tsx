
import { getProfile } from "@/lib/actions/agents";
import RealtimeSettings from "@/components/settings/RealtimeSettings";
import { DeleteOrgCard } from "@/components/settings/DeleteOrgCard";

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
    const profile = await getProfile();
    const { getOrganizationDetails, getUserOrganizations } = await import("@/lib/actions/organization");
    const orgDetails = await getOrganizationDetails();
    const organization = 'error' in orgDetails ? null : orgDetails.organization;
    const userRole = 'error' in orgDetails ? null : orgDetails.userRole;

    // Fetch all user organizations to allow deleting others
    const allUserOrgs = await getUserOrganizations();
    // Filter to only those where user is owner
    const ownedOrgs = allUserOrgs.filter(org => org.role === 'owner');

    return (
        <div className="space-y-8 pt-2 pb-10 max-w-5xl animate-in fade-in duration-500">
            <div>
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Organization Settings</h1>
                <p className="text-muted-foreground mt-1">Manage global settings for your organization and agents.</p>
            </div>

            <RealtimeSettings initialProfile={profile} initialOrganization={organization} userRole={userRole} />

            <div className="pt-8 border-t border-border">
                <DeleteOrgCard ownedOrganizations={ownedOrgs} />
            </div>
        </div>
    );
}
