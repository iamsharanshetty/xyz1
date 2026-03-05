"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export async function updateSettings(updates: any) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        return { success: false, error: "Unauthorized" };
    }

    // 1. Get existing profile to merge JSON
    const { data: profile, error: fetchError } = await supabase
        .from("profiles")
        .select("onboarding_answers")
        .eq("id", user.id)
        .single();

    if (fetchError) {
        return { success: false, error: "Failed to fetch profile" };
    }

    const currentAnswers = (profile?.onboarding_answers || {}) as Record<string, any>;

    // 2. Merge updates
    // We do a shallow merge of top-level keys. 
    // If specific deep merging is needed, we should handle it per-key.
    const newAnswers = {
        ...currentAnswers,
        ...updates
    };

    // 3. Update profile
    const { error: updateError } = await supabase
        .from("profiles")

        .update({ onboarding_answers: newAnswers })
        .eq("id", user.id);

    if (updateError) {
        return { success: false, error: updateError.message };
    }

    revalidatePath("/dashboard/settings");
    return { success: true };
}

export async function updateProfileBasic(updates: { full_name?: string; website_url?: string }) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    const { error } = await supabase
        .from("profiles")

        .update(updates)
        .eq("id", user.id);

    if (error) return { success: false, error: error.message };

    revalidatePath("/dashboard/settings");
    return { success: true };
}

export async function updateOrganizationSettings(updates: {
    settings?: any;
    website_url?: string;
    logo_url?: string;
    name?: string;
}) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    // Get Active Org
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    const orgId = cookieStore.get("active_org_id")?.value;

    if (!orgId) {
        // Fallback or Error? 
        // If we are updating settings, we MUST be in an org context.
        return { success: false, error: "No active organization found." };
    }

    // Permission Check
    const { checkUserRole } = await import("./organization");
    const isAllowed = await checkUserRole(orgId, ['owner', 'admin']);
    if (!isAllowed) {
        return { success: false, error: "Permission denied. Only Admins can update settings." };
    }

    // Prepare update object
    const dbUpdates: any = {};
    if (updates.name) dbUpdates.name = updates.name;
    if (updates.website_url !== undefined) dbUpdates.website_url = updates.website_url;
    if (updates.logo_url !== undefined) dbUpdates.logo_url = updates.logo_url;

    // For JSON settings, we might need to merge, but typically we pass the whole object or merge here.
    // Let's doing a smart merge if settings provided.
    if (updates.settings) {
        // Fetch current to merge? Or just JSONB patch?
        // Supabase doesn't do deep merge on simple update easily without raw SQL.
        // Let's fetch first to be safe.
        const { data: current } = await supabase.from("organizations" as any).select("settings").eq("id", orgId).single();
        const currentSettings = (current as any)?.settings || {};
        dbUpdates.settings = { ...currentSettings, ...updates.settings };
    }

    const { error } = await supabase
        .from("organizations" as any)
        .update(dbUpdates)
        .eq("id", orgId);

    if (error) return { success: false, error: error.message };

    revalidatePath("/dashboard/settings");
    return { success: true };
}
