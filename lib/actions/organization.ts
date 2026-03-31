"use server";

import { createClient } from "@/lib/supabase/server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";
import { Organization, OrganizationMember, Invitation, OrgRole } from "@/types/organization";
import { logger } from "@/lib/utils/logger";
import { validateAndSanitizeUrl } from "@/lib/utils/validation";

/**
 * Ensure the current user has at least one organization.
 * If not, create a personal organization.
 */
export async function ensurePersonalOrganization() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return null;

    // Use the ATOMIC RPC to check-or-create the organization
    // This prevents race conditions where multiple requests trigger duplicate creations
    const orgName = (user.user_metadata?.full_name || "My Workspace") + "'s Org";

    const { data: orgId, error: rpcError } = await supabase
        .rpc('ensure_personal_organization', { org_name: orgName });

    if (rpcError) {
        logger.error("Failed to ensure personal org via RPC:", { error: rpcError });
        return null;
    }

    return orgId;
}

/**
 * Switch active organization (Perists to Cookie)
 */
export async function switchOrganization(orgId: string) {
    if (!orgId || typeof orgId !== 'string' || orgId.trim().length === 0) {
        return { success: false, error: "Organization ID is required" };
    }

    // Auth check: only allow authenticated users to set the active org cookie
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        return { success: false, error: "Unauthorized" };
    }

    const cookieStore = await cookies();
    cookieStore.set("active_org_id", orgId, { path: "/", maxAge: 60 * 60 * 24 * 30 }); // 30 days
    revalidatePath("/", "layout"); // Force full refresh of everything
    return { success: true };
}

/**
 * Get ALL organizations the user belongs to
 */
export const getUserOrganizations = cache(async (user?: any) => {
    const supabase = await createClient();

    // If user not provided, fetch it
    if (!user) {
        const { data } = await supabase.auth.getUser();
        user = data.user;
    }

    if (!user) return [];

    logger.debug(`[getUserOrganizations] Fetching for user: ${user.id}`);

    // 1. Get memberships
    const { data: memberships, error: memError } = await supabase
        .from("organization_members")
        .select("organization_id, role")
        .eq("user_id", user.id);

    if (memError) {
        logger.error("[getUserOrganizations] Membership fetch error:", {
            message: memError.message,
            details: memError.details,
            hint: memError.hint,
            code: memError.code
        });
        return [];
    }

    if (!memberships || memberships.length === 0) {
        logger.debug("[getUserOrganizations] No memberships found.");
        return [];
    }

    const orgIds = memberships.map(m => m.organization_id);
    logger.debug(`[getUserOrganizations] Found ${orgIds.length} org IDs:`, { orgIds });

    // Safety check: if no org IDs, return empty array
    if (orgIds.length === 0) {
        logger.debug("[getUserOrganizations] No organization IDs to fetch.");
        return [];
    }

    // Safety check: limit to prevent "Bad Request" from too many parameters
    // Supabase/PostgREST has limits on IN clause size
    const MAX_ORGS = 100;
    if (orgIds.length > MAX_ORGS) {
        logger.warn(`[getUserOrganizations] User has ${orgIds.length} orgs, limiting to ${MAX_ORGS}`);
    }
    const limitedOrgIds = orgIds.slice(0, MAX_ORGS);

    // 2. Get organizations
    const { data: organizations, error: orgError } = await supabase
        .from("organizations")
        .select("id, name, logo_url, slug, is_personal, created_at")
        .in("id", limitedOrgIds);

    if (orgError) {
        logger.error("[getUserOrganizations] Organization fetch error:", {
            message: orgError.message,
            details: orgError.details,
            hint: orgError.hint,
            code: orgError.code
        });
        return [];
    }

    // 3. Get agent counts for these organizations (optimized with COUNT)
    // Instead of fetching all agents, we'll use count queries per org
    const agentCountMap = new Map<string, number>();

    // Fetch counts in parallel for all orgs
    await Promise.all(
        limitedOrgIds.map(async (orgId) => {
            const { count, error: countError } = await supabase
                .from("agents")
                .select("*", { count: "exact", head: true })
                .eq("organization_id", orgId);

            if (!countError && count !== null) {
                agentCountMap.set(orgId, count);
            }
        })
    );

    logger.debug(`[getUserOrganizations] Successfully fetched ${organizations?.length || 0} organizations.`);

    // Map back with roles and calculated agent counts
    const results = (organizations || []).map((org: any) => {
        const membership = memberships.find(m => m.organization_id === org.id);
        const count = agentCountMap.get(org.id) || 0;

        return {
            ...org,
            role: membership?.role,
            agent_count: count
        };
    }) as (Organization & { role: OrgRole; agent_count: number })[];

    logger.debug(`[getUserOrganizations] Returning ${results.length} mapped organizations.`);
    return results;
});

/**
 * Create a new organization and add the user as owner.
 */
export async function createOrganization(name: string) {
    if (!name || name.trim().length < 2 || name.trim().length > 50) {
        return { success: false, error: "Organization name must be between 2 and 50 characters." };
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    try {
        // Use RPC for transactionality and to allow multiple orgs
        const { data: orgId, error: rpcError } = await supabase
            .rpc('create_new_organization', { org_name: name.trim() });

        if (rpcError) {
            logger.error("RPC creation failed:", { error: rpcError });
            // Fallback or handle error
            return { success: false, error: rpcError.message };
        }

        // Set active org to the new one
        const cookieStore = await cookies();
        cookieStore.set("active_org_id", orgId, { path: "/", maxAge: 60 * 60 * 24 * 30 });

        // Revalidate the entire layout to ensure the Team Switcher updates
        revalidatePath("/", "layout");
        revalidatePath("/dashboard", "layout");
        return { success: true, orgId };
    } catch (error) {
        logger.error("Unexpected error creating organization:", { error });
        return { success: false, error: "An unexpected error occurred." };
    }
}

// Helper to check role
export async function checkUserRole(orgId: string, allowedRoles: OrgRole[]) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    logger.debug(`[checkUserRole] Fetching role for user ${user.id} in org ${orgId}`);
    const { data } = await supabase
        .from("organization_members")
        .select("role")
        .eq("organization_id", orgId)
        .eq("user_id", user.id)
        .single();

    logger.debug(`[checkUserRole] Role data:`, { data });

    return data && allowedRoles.includes((data as any).role);
}

/**
 * Get the current user's organization and members
 */
export const getOrganizationDetails = cache(async (user?: any) => {
    const supabase = await createClient();

    // If user not provided, fetch it
    if (!user) {
        const { data } = await supabase.auth.getUser();
        user = data.user;
    }

    if (!user) return { error: "Unauthorized" };

    // 1. Check for Cookie First
    const cookieStore = await cookies();
    let orgId = cookieStore.get("active_org_id")?.value;

    // 2. Validate membership (Security Check)
    if (orgId) {
        const { data: membership } = await supabase
            .from("organization_members" as any)
            .select("organization_id")
            .eq("user_id", user.id)
            .eq("organization_id", orgId)
            .single();

        if (!membership) {
            orgId = undefined; // Invalid cookie or lost access
        }
    }

    // 3. Fallback to default users first org
    if (!orgId) {
        const ensuredOrgId = await ensurePersonalOrganization();
        orgId = ensuredOrgId ?? undefined;
        // Cannot set cookie here ( Server Component read-only phase). 
        // We will just use the value for this request.
    }

    if (!orgId) return { error: "Could not find or create organization" };

    // Fetch Org
    const { data: org, error: orgFetchError } = await supabase
        .from("organizations" as any)
        .select("id, name, logo_url, slug, is_personal, created_at")
        .eq("id", orgId)
        .single();

    if (orgFetchError || !org) {
        logger.error("Failed to fetch organization details", {
            orgId,
            error: {
                message: orgFetchError?.message,
                details: orgFetchError?.details,
                hint: orgFetchError?.hint,
                code: orgFetchError?.code
            }
        });
        return { error: "Organization not found" };
    }

    // Fetch Members with Profiles
    const { data: members, error: memError } = await supabase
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

    if (memError) {
        logger.error("Failed to fetch organization members", { orgId, error: memError });
    }

    // Find current user role
    const currentUserMember = (members || []).find((m: any) => m.user_id === user.id);
    const userRole = currentUserMember ? (currentUserMember as any).role : null;

    // Fetch Pending Invitations
    const { data: invitations, error: invError } = await supabase
        .from("invitations" as any)
        .select("id, organization_id, email, role, status, created_at, token, invited_by")
        .eq("organization_id", orgId)
        .eq("status", "pending");

    if (invError) {
        logger.error("Failed to fetch organization invitations", { orgId, error: invError });
    }

    return {
        organization: org as unknown as Organization,
        members: (members || []) as unknown as OrganizationMember[],
        invitations: (invitations || []) as unknown as Invitation[],
        userRole: userRole as OrgRole | null
    };
});

/**
 * Invite a new member by email
 */
export async function inviteMember(email: string, role: OrgRole, orgId?: string) {
    // Validate email format before anything else
    if (!email || typeof email !== 'string') {
        return { success: false, error: "Email address is required" };
    }
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!EMAIL_REGEX.test(email.trim())) {
        return { success: false, error: "Invalid email format" };
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    let targetOrgId = orgId;

    if (!targetOrgId) {
        // Fallback to cookie if not explicitly passed
        const cookieStore = await cookies();
        targetOrgId = cookieStore.get("active_org_id")?.value;
    }

    if (!targetOrgId) {
        // Final fallback to personal org
        const ensuredOrgId = await ensurePersonalOrganization();
        targetOrgId = ensuredOrgId ?? undefined;
    }

    if (!targetOrgId) return { success: false, error: "No organization found" };

    // Permission Check
    logger.debug(`[inviteMember] Checking permissions for user ${user.id} in org ${targetOrgId}`);
    const isAllowed = await checkUserRole(targetOrgId, ['owner', 'admin']);
    logger.debug(`[inviteMember] isAllowed: ${isAllowed}`);

    if (!isAllowed) {
        return { success: false, error: "Permission denied. Only Owners and Admins can invite members." };
    }

    // Create Invitation
    const token = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

    const { error } = await supabase.from("invitations" as any).insert({
        organization_id: targetOrgId,
        email,
        role,
        invited_by: user.id,
        token,
        status: "pending"
    });

    if (error) {
        logger.error("Invite error:", { error });
        return { success: false, error: error.message };
    }

    // Generate Link (Moved outside try/catch so we can return it)
    const baseUrl = process.env.NODE_ENV === 'development'
        ? 'http://localhost:3000'
        : process.env.NEXT_PUBLIC_APP_URL;
    const inviteLink = `${baseUrl}/invite/${token}`;

    // Send Email
    let emailWarning: string | undefined;
    try {
        const { EmailService } = await import("@/lib/services/emailService");
        const emailService = new EmailService();

        // Fetch org name for email
        const { data: orgData } = await supabase
            .from("organizations" as any)
            .select("name")
            .eq("id", targetOrgId)
            .single();

        const orgName = (orgData as any)?.name || "Alenta Organization";
        const inviterName = user.user_metadata?.full_name || user.email || "A team member";

        const emailResult = await emailService.sendTeamInvitation(email, inviterName, orgName, inviteLink);
        if (!emailResult.success) {
            emailWarning = emailResult.error || "Mail service error";
        }
    } catch (emailError: any) {
        logger.error("Failed to send invite email:", { error: emailError });
        emailWarning = emailError.message || "Unknown error";
    }

    revalidatePath("/dashboard/team");
    return { success: true, inviteLink, warning: emailWarning };
}

/**
 * Cancel an invitation
 */
export async function cancelInvitation(invitationId: string) {
    logger.info(`[cancelInvitation] Starting for ID: ${invitationId}`);
    const supabase = await createClient();

    const { data: invite } = await supabase.from("invitations").select("organization_id").eq("id", invitationId).single();
    if (!invite) {
        logger.warn(`[cancelInvitation] Invitation not found: ${invitationId}`);
        return { success: false, error: "Invitation not found" };
    }

    const isAllowed = await checkUserRole((invite as any).organization_id, ['owner', 'admin']);
    if (!isAllowed) {
        logger.warn(`[cancelInvitation] Permission denied for invite: ${invitationId}`);
        return { success: false, error: "Permission denied" };
    }

    const { error } = await supabase
        .from("invitations")
        .delete()
        .eq("id", invitationId);

    if (error) {
        logger.error(`[cancelInvitation] Delete error:`, error);
        return { success: false, error: error.message };
    }

    logger.info(`[cancelInvitation] Successfully cancelled: ${invitationId}`);
    revalidatePath("/dashboard/team");
    return { success: true };
}

/**
 * Remove a member from the organization
 */
export async function removeMember(memberId: string) {
    logger.info(`[removeMember] Starting for ID: ${memberId}`);
    const supabase = await createClient();

    // Find orgId
    const { data: member } = await supabase.from("organization_members" as any).select("organization_id, role, user_id").eq("id", memberId).single();
    if (!member) {
        logger.warn(`[removeMember] Member not found: ${memberId}`);
        return { success: false, error: "Member not found" };
    }

    const isAllowed = await checkUserRole((member as any).organization_id, ['owner', 'admin']);
    if (!isAllowed) {
        logger.warn(`[removeMember] Permission denied for member: ${memberId}`);
        return { success: false, error: "Permission denied" };
    }

    // Auth check: Only owners can remove other owners
    if ((member as any).role === 'owner') {
        const isOwner = await checkUserRole((member as any).organization_id, ['owner']);
        if (!isOwner) {
            return { success: false, error: "Permission denied. Only an Owner can remove another Owner." };
        }
    }

    // Don't allow removing the LAST owner
    if ((member as any).role === 'owner') {
        const { count, error: countError } = await supabase
            .from("organization_members" as any)
            .select("*", { count: "exact", head: true })
            .eq("organization_id", (member as any).organization_id)
            .eq("role", "owner");

        if (countError) {
            logger.error("Failed to check owner count:", countError);
            return { success: false, error: "Failed to verify ownership state" };
        }

        if (count !== null && count <= 1) {
            return { success: false, error: "The last owner cannot be removed. Please promote another member to owner first or delete the organization." };
        }
    }

    const { error } = await supabase
        .from("organization_members" as any)
        .delete()
        .eq("id", memberId);

    if (error) {
        logger.error(`[removeMember] Delete error:`, error);
        return { success: false, error: error.message };
    }

    logger.info(`[removeMember] Successfully removed: ${memberId}`);
    revalidatePath("/dashboard/team");
    return { success: true };
}

/**
 * Update a member's role
 */
export async function updateMemberRole(memberId: string, newRole: OrgRole) {
    const supabase = await createClient();

    // Find orgId
    const { data: member } = await supabase.from("organization_members" as any).select("organization_id").eq("id", memberId).single();
    if (!member) return { success: false, error: "Member not found" };

    const isAllowed = await checkUserRole((member as any).organization_id, ['owner', 'admin']);
    if (!isAllowed) return { success: false, error: "Permission denied" };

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
        .select("id, organization_id, role")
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
        logger.error("Failed to join org:", { error: joinError });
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
/**
 * Update organization name
 */
export async function updateOrganizationName(orgId: string, newName: string) {
    if (!newName || newName.trim().length < 2 || newName.trim().length > 50) {
        return { success: false, error: "Organization name must be between 2 and 50 characters." };
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    try {
        // Check permissions (Owner/Admin only)
        const isAllowed = await checkUserRole(orgId, ['owner', 'admin']);
        if (!isAllowed) {
            return { success: false, error: "Permission denied. Only Owners and Admins can update organization settings." };
        }

        // Update
        const { error } = await supabase
            .from("organizations" as any)
            .update({ name: newName.trim() })
            .eq("id", orgId);

        if (error) {
            logger.error("Update org error:", { error });
            return { success: false, error: error.message };
        }

        revalidatePath("/dashboard/settings");
        revalidatePath("/", "layout"); // Update header
        return { success: true };
    } catch (error) {
        logger.error("Unexpected error updating organization name:", { error });
        return { success: false, error: "An unexpected error occurred." };
    }
}

/**
 * Update organization logo
 */
export async function updateOrganizationLogo(orgId: string, logoUrl: string) {
    // Validate the logo URL unless it's an empty string (meaning remove logo)
    let validLogoUrl = logoUrl;
    if (logoUrl) {
        try {
            validLogoUrl = validateAndSanitizeUrl(logoUrl);
        } catch {
            return { success: false, error: "Invalid logo URL provided." };
        }
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    try {
        // Check permissions (Owner/Admin only)
        const isAllowed = await checkUserRole(orgId, ['owner', 'admin']);
        if (!isAllowed) {
            return { success: false, error: "Permission denied. Only Owners and Admins can update organization settings." };
        }

        // Update
        const { error } = await supabase
            .from("organizations" as any)
            .update({ logo_url: validLogoUrl })
            .eq("id", orgId);

        if (error) {
            logger.error("Update org logo error:", { error });
            return { success: false, error: error.message };
        }

        revalidatePath("/dashboard/settings");
        // Also revalidate layout to update header
        revalidatePath("/", "layout");
        return { success: true };
    } catch (error) {
        logger.error("Unexpected error updating organization logo:", { error });
        return { success: false, error: "An unexpected error occurred." };
    }
}

/**
 * Delete an organization (Owner only)
 */
export async function deleteOrganization(orgId: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    // 1. Verify Ownership
    const { data: membership } = await supabase
        .from("organization_members" as any)
        .select("role")
        .eq("organization_id", orgId)
        .eq("user_id", user.id)
        .single();

    if (!membership || (membership as any).role !== 'owner') {
        return { success: false, error: "Permission denied. Only the Owner can delete the organization." };
    }

    // 2. Delete the Organization
    // Cascade delete should handle members, invitations, etc. if configured in DB.
    // If not, we might need to delete related records first. Assuming cascade is set up or RLS allows.
    const { error } = await supabase
        .from("organizations" as any)
        .delete()
        .eq("id", orgId);

    if (error) {
        logger.error("Delete org error:", { error });
        return { success: false, error: error.message };
    }

    // 3. Handle Active Org Cookie
    const cookieStore = await cookies();
    const activeOrgId = cookieStore.get("active_org_id")?.value;

    if (activeOrgId === orgId) {
        cookieStore.delete("active_org_id");
        // We let ensurePersonalOrganization handle picking a new one on next load
    }

    // 4. Revalidate
    revalidatePath("/", "layout"); // Update TeamSwitcher everywhere
    revalidatePath("/dashboard", "layout");
    return { success: true };
}
