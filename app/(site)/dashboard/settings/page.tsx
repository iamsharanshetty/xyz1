
import { getProfile } from "@/lib/actions/agents";
import RealtimeSettings from "@/components/settings/RealtimeSettings";
import { createClient } from "@/lib/supabase/server";

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const { getOrganizationDetails } = await import("@/lib/actions/organization");

    // Parallel fetch
    const [profile, orgDetails] = await Promise.all([
        getProfile(user?.id),
        getOrganizationDetails(user)
    ]);

    const organization = 'error' in orgDetails ? null : orgDetails.organization;
    const userRole = 'error' in orgDetails ? null : orgDetails.userRole;

    return (
        <div className="space-y-8 pt-2 pb-10 max-w-5xl animate-in fade-in duration-500">
            <div>
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Organization Settings</h1>
                <p className="text-muted-foreground mt-1">Manage global settings for your organization and agents.</p>
            </div>

            <RealtimeSettings initialProfile={profile} initialOrganization={organization} userRole={userRole} />
        </div>
    );
}
