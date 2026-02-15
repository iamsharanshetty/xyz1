import TeamPageClient from "@/components/team/TeamPageClient";
import { getOrganizationDetails } from "@/lib/actions/organization";
import { createClient } from "@/lib/supabase/server";

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    // Parallel fetch with pre-fetched user context
    const { members, invitations, organization, userRole } = await getOrganizationDetails(user);

    // If error (e.g. auth), we might handle it or just pass empty
    // For now, let's assume if it fails, we pass empty arrays.

    return <TeamPageClient
        initialMembers={members || []}
        initialInvitations={invitations || []}
        organization={organization}
        userRole={userRole}
    />;
}
