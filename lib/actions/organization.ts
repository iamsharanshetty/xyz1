"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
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
    // PREFER organizations that actually have agents
    const { data: existingMemberships } = await supabase
        .from("organization_members" as any)
        .select(`
            organization_id,
            organization:organizations!organization_members_organization_id_fkey (
                id,
                agents:agents(id)
            )
        `)
        .eq("user_id", user.id);

    if (existingMemberships && existingMemberships.length > 0) {
        // Try to find an org with agents first
        const orgWithAgents = existingMemberships.find((m: any) => m.organization?.agents?.length > 0);
        if (orgWithAgents) {
            return (orgWithAgents as any).organization_id;
        }

        // Fallback to the first one
        return (existingMemberships[0] as any).organization_id;
    }

    const orgName = (user.user_metadata?.full_name || "My Workspace") + "'s Org";

    // Use RPC to safe-create org and add user as owner transactionally
    const { data: newOrgId, error: createError } = await supabase
        .rpc('create_organization_v2', { org_name: orgName });

    if (createError || !newOrgId) {
        console.error("Failed to create personal org via RPC.", createError);

        // Fallback to service client if RPC fails (e.g. if migration wasn't run)
        const serviceClient = createServiceClient();
        const { data: newOrg, error: serviceError } = await serviceClient
            .from("organizations")
            .insert({ name: orgName })
            .select("id")
            .single();

        if (serviceError || !newOrg) {
            console.error("Fallback creation also failed.", serviceError);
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

    return newOrgId;
}

/**
 * Switch active organization (Perists to Cookie)
 */
export async function switchOrganization(orgId: string) {
    const cookieStore = await cookies();
    cookieStore.set("active_org_id", orgId, { path: "/", maxAge: 60 * 60 * 24 * 30 }); // 30 days
    revalidatePath("/dashboard");
    return { success: true };
}

/**
 * Get ALL organizations the user belongs to
 */
export async function getUserOrganizations(userId?: string) {
    const supabase = await createClient();

    let resolvedUserId = userId;
    if (!resolvedUserId) {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return [];
        resolvedUserId = user.id;
    }

    // 1. Get memberships
    const { data: memberships, error: memError } = await supabase
        .from("organization_members")
        .select("organization_id, role")
        .eq("user_id", resolvedUserId);

    if (memError) {
        console.error("[getUserOrganizations] Membership fetch error:", {
            message: memError.message,
            details: memError.details,
            hint: memError.hint,
            code: memError.code
        });
        return [];
    }

    if (!memberships || memberships.length === 0) {
        console.log("[getUserOrganizations] No memberships found.");
        return [];
    }

    const orgIds = memberships.map(m => m.organization_id);
    console.log(`[getUserOrganizations] Found ${orgIds.length} org IDs:`, orgIds);

    // Safety check: if no org IDs, return empty array
    if (orgIds.length === 0) {
        console.log("[getUserOrganizations] No organization IDs to fetch.");
        return [];
    }

    // Safety check: limit to prevent "Bad Request" from too many parameters
    // Supabase/PostgREST has limits on IN clause size
    const MAX_ORGS = 100;
    if (orgIds.length > MAX_ORGS) {
        console.warn(`[getUserOrganizations] User has ${orgIds.length} orgs, limiting to ${MAX_ORGS}`);
    }
    const limitedOrgIds = orgIds.slice(0, MAX_ORGS);

    // 2. Get organizations
    const { data: organizations, error: orgError } = await supabase
        .from("organizations")
        .select("*")
        .in("id", limitedOrgIds);

    if (orgError) {
        console.error("[getUserOrganizations] Organization fetch error:", {
            message: orgError.message,
            code: orgError.code,
            details: orgError.details,
            hint: orgError.hint
        });
        return [];
    }

    // 3. Get agent counts for these organizations
    // We do this in a separate query to avoid PGRST200 relationship errors
    const { data: agentCounts, error: countError } = await supabase
        .from("agents")
        .select("organization_id")
        .in("organization_id", limitedOrgIds);

    if (countError) {
        console.error("[getUserOrganizations] Agent count error:", countError);
    }

    console.log(`[getUserOrganizations] Successfully fetched ${organizations?.length || 0} organizations.`);

    // Map back with roles and calculated agent counts
    const results = (organizations || []).map((org: any) => {
        const membership = memberships.find(m => m.organization_id === org.id);
        const count = (agentCounts || []).filter(a => a.organization_id === org.id).length;

        return {
            ...org,
            role: membership?.role,
            agent_count: count
        };
    }) as (Organization & { role: OrgRole; agent_count: number })[];

    console.log(`[getUserOrganizations] Returning ${results.length} mapped organizations.`);
    return results;
}

/**
 * Create a new organization and add the user as owner.
 */
export async function createOrganization(name: string) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    // Use RPC for transactionality if available
    const { data: orgId, error: rpcError } = await supabase
        .rpc('create_organization_v2', { org_name: name });

    if (rpcError) {
        console.error("RPC creation failed:", rpcError);
        // Fallback or handle error
        return { success: false, error: rpcError.message };
    }

    // Set active org to the new one
    const cookieStore = await cookies();
    cookieStore.set("active_org_id", orgId, { path: "/", maxAge: 60 * 60 * 24 * 30 });

    revalidatePath("/dashboard");
    return { success: true, orgId };
}

// Helper to check role
export async function checkUserRole(orgId: string, allowedRoles: OrgRole[]) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    console.log(`[checkUserRole] Fetching role for user ${user.id} in org ${orgId}`);
    const { data } = await supabase
        .from("organization_members" as any)
        .select("role")
        .eq("organization_id", orgId)
        .eq("user_id", user.id)
        .single();

    console.log(`[checkUserRole] Role data:`, data);

    return data && allowedRoles.includes((data as any).role);
}

/**
 * Get the current user's organization and members
 */
export async function getOrganizationDetails(userArg?: any) {
    const supabase = await createClient();

    let user = userArg;
    if (!user) {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        user = authUser;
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
            .maybeSingle();

        if (!membership) {
            orgId = undefined; // Invalid cookie or lost access
        }
    }

    // 3. Fallback to default users first org
    if (!orgId) {
        orgId = await ensurePersonalOrganization();
        // Cannot set cookie here ( Server Component read-only phase). 
        // We will just use the value for this request.
    }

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

    // Find current user role
    const currentUserMember = (members || []).find((m: any) => m.user_id === user.id);
    const userRole = currentUserMember ? (currentUserMember as any).role : null;

    // Fetch Pending Invitations
    const { data: invitations } = await supabase
        .from("invitations" as any)
        .select("*")
        .eq("organization_id", orgId)
        .eq("status", "pending");

    return {
        organization: org as unknown as Organization,
        members: (members || []) as unknown as OrganizationMember[],
        invitations: (invitations || []) as unknown as Invitation[],
        userRole: userRole as OrgRole | null
    };
}

/**
 * Invite a new member by email
 */
export async function inviteMember(email: string, role: OrgRole, orgId?: string) {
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
        targetOrgId = await ensurePersonalOrganization();
    }

    if (!targetOrgId) return { success: false, error: "No organization found" };

    // Permission Check
    console.log(`[inviteMember] Checking permissions for user ${user.id} in org ${targetOrgId}`);
    const isAllowed = await checkUserRole(targetOrgId, ['owner', 'admin']);
    console.log(`[inviteMember] isAllowed: ${isAllowed}`);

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
        console.error("Invite error:", error);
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
        console.error("Failed to send invite email:", emailError);
        emailWarning = emailError.message || "Unknown error";
    }

    revalidatePath("/dashboard/team");
    return { success: true, inviteLink, warning: emailWarning };
}

/**
 * Cancel an invitation
 */
export async function cancelInvitation(invitationId: string) {
    const supabase = await createClient();

    // We need to find the orgId for this invitation to check permissions.
    const { data: invite } = await supabase.from("invitations" as any).select("organization_id").eq("id", invitationId).single();
    if (!invite) return { success: false, error: "Invitation not found" };

    const isAllowed = await checkUserRole((invite as any).organization_id, ['owner', 'admin']);
    if (!isAllowed) return { success: false, error: "Permission denied" };

    const { error } = await supabase
        .from("invitations" as any)
        .delete()
        .eq("id", invitationId);

    if (error) return { success: false, error: error.message };

    revalidatePath("/dashboard/team");
    return { success: true };
}

/**
 * Remove a member from the organization
 */
export async function removeMember(memberId: string) {
    const supabase = await createClient();

    // Find orgId
    const { data: member } = await supabase.from("organization_members" as any).select("organization_id, role").eq("id", memberId).single();
    if (!member) return { success: false, error: "Member not found" };

    const isAllowed = await checkUserRole((member as any).organization_id, ['owner', 'admin']);
    if (!isAllowed) return { success: false, error: "Permission denied" };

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
