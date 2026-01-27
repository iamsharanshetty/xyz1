"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import { Organization, OrganizationMember, Invitation, OrgRole } from "@/types/organization";

/**
 * Ensure the current user has at least one organization.
 * If not, create a personal organization.
 */
export async function ensurePersonalOrganization() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return null;

    // Check if member of any org
    const { data: existingMemberships } = await supabase
        .from("organization_members" as any)
        .select("organization_id")
        .eq("user_id", user.id)
        .limit(1);

    if (existingMemberships && existingMemberships.length > 0) {
        return (existingMemberships[0] as any).organization_id;
    }

    // Create personal org using service client to bypass RLS
    const serviceClient = createServiceClient();
    const orgName = (user.user_metadata?.full_name || "My Workspace") + "'s Org";

    const { data: newOrg, error: createError } = await serviceClient
        .from("organizations")
        .insert({ name: orgName })
        .select("id")
        .single();

    if (createError || !newOrg) {
        console.error("Failed to create personal org:", createError);
        return null;
    }

    // Add user as owner
    await serviceClient.from("organization_members").insert({
        organization_id: newOrg.id,
        user_id: user.id,
        role: "owner" as any,
    });

    return newOrg.id;
}

/**
 * Get the current user's organization and members
 */
export async function getOrganizationDetails() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { error: "Unauthorized" };

    // For now, simpler assumption: User has one main active org.
    // In a multi-org app, we'd pass orgId as param or store in cookie.
    const orgId = await ensurePersonalOrganization();
    if (!orgId) return { error: "Could not find or create organization" };

    // Fetch Org
    const { data: org } = await supabase
        .from("organizations" as any)
        .select("*")
        .eq("id", orgId)
        .single();

    // Fetch Members with Profiles
    const { data: members } = await supabase
        .from("organization_members" as any)
        .select(`
      *,
      profile:profiles!organization_members_user_id_fkey (
        email,
        full_name,
        avatar_url
      )
    `)
        .eq("organization_id", orgId);

    // Fetch Pending Invitations
    const { data: invitations } = await supabase
        .from("invitations" as any)
        .select("*")
        .eq("organization_id", orgId)
        .eq("status", "pending");

    return {
        organization: org as unknown as Organization,
        members: (members || []) as unknown as OrganizationMember[],
        invitations: (invitations || []) as unknown as Invitation[]
    };
}

/**
 * Invite a new member by email
 */
export async function inviteMember(email: string, role: OrgRole) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    const orgId = await ensurePersonalOrganization();
    if (!orgId) return { success: false, error: "No organization found" };

    // Check permissions (Owner/Admin only)
    // RLS handles this at DB level, but good to check here or catch error

    // Create Invitation
    const token = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

    const { error } = await supabase.from("invitations" as any).insert({
        organization_id: orgId,
        email,
        role,
        invited_by: user.id,
        token,
        status: "pending"
    });

    if (error) {
        console.error("Invite error:", error);
        return { success: false, error: error.message };
    }

    // Send Email
    try {
        const { EmailService } = await import("@/lib/services/emailService");
        const emailService = new EmailService();
        const inviteLink = `${process.env.NEXT_PUBLIC_APP_URL}/invite/${token}`;

        // Fetch org name for email
        const { data: orgData } = await supabase
            .from("organizations" as any)
            .select("name")
            .eq("id", orgId)
            .single();

        const orgName = (orgData as any)?.name || "Alenta Organization";
        const inviterName = user.user_metadata?.full_name || user.email || "A team member";

        await emailService.sendTeamInvitation(email, inviterName, orgName, inviteLink);
    } catch (emailError) {
        console.error("Failed to send invite email:", emailError);
        // We generally don't fail the whole action if email fails, 
        // since the invite DB record is created and can be resent/copied.
    }

    revalidatePath("/dashboard/team");
    return { success: true };
}

/**
 * Remove a member from the organization
 */
export async function removeMember(memberId: string) {
    const supabase = await createClient();
    const { error } = await supabase
        .from("organization_members" as any)
        .delete()
        .eq("id", memberId);

    if (error) return { success: false, error: error.message };

    revalidatePath("/dashboard/team");
    return { success: true };
}

/**
 * Update a member's role
 */
export async function updateMemberRole(memberId: string, newRole: OrgRole) {
    const supabase = await createClient();
    const { error } = await supabase
        .from("organization_members" as any)
        .update({ role: newRole })
        .eq("id", memberId);

    if (error) return { success: false, error: error.message };

    revalidatePath("/dashboard/team");
    return { success: true };
}

/**
 * Get Invitation details by token
 */
export async function getInvitation(token: string) {
    const supabase = await createClient();

    const { data, error } = await supabase
        .from("invitations" as any)
        .select(`
            *,
            organization:organizations!invitations_organization_id_fkey (
                name
            ),
            inviter:profiles!invitations_invited_by_fkey (
                full_name,
                email
            )
        `)
        .eq("token", token)
        .eq("status", "pending")
        .single();

    if (error || !data) {
        return null;
    }

    return data as any as (Invitation & { organization: { name: string }, inviter: { full_name: string, email: string } });
}

/**
 * Accept an invitation
 */
export async function acceptInvitation(token: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { success: false, error: "Not authenticated" };
    }

    // Fetch invitation again to verify and get details
    const { data: invite, error: fetchError } = await supabase
        .from("invitations" as any)
        .select("*")
        .eq("token", token)
        .eq("status", "pending")
        .single();

    if (fetchError || !invite) {
        return { success: false, error: "Invalid or expired invitation" };
    }

    // Verify email matches (optional security measure, though often people invite to diff emails)
    // For strictly secure environments, we should enforce invite.email === user.email.
    // For convenience, we'll allow accepting with any logged-in account (e.g. invite work email, sign in with google).

    // Add to members
    const { error: joinError } = await supabase
        .from("organization_members" as any)
        .insert({
            organization_id: (invite as any).organization_id,
            user_id: user.id,
            role: (invite as any).role,
        });

    if (joinError) {
        console.error("Failed to join org:", joinError);
        return { success: false, error: "Failed to join organization. You might already be a member." };
    }

    // Update invitation status
    await supabase
        .from("invitations" as any)
        .update({ status: "accepted" })
        .eq("id", (invite as any).id);

    return { success: true };
}

/**
 * Update organization name
 */
export async function updateOrganizationName(newName: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    const orgId = await ensurePersonalOrganization();
    if (!orgId) return { success: false, error: "No organization found" };

    // Check permissions (Owner/Admin only) - relying on RLS or simple check
    // Ideally we check if user is owner/admin of orgId

    // Update
    const { error } = await supabase
        .from("organizations" as any)
        .update({ name: newName })
        .eq("id", orgId);

    if (error) {
        console.error("Update org error:", error);
        return { success: false, error: error.message };
    }

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/settings");
    return { success: true };
}
