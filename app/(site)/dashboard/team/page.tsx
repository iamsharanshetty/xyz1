import TeamPageClient from "@/components/team/TeamPageClient";
import { getOrganizationDetails } from "@/lib/actions/organization";

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
    const { members, invitations, organization, userRole, error } = await getOrganizationDetails();

    // If error (e.g. auth), we might handle it or just pass empty
    // For now, let's assume if it fails, we pass empty arrays.

    return <TeamPageClient
        initialMembers={members || []}
        initialInvitations={invitations || []}
        organization={organization}
        userRole={userRole}
    />;
}
