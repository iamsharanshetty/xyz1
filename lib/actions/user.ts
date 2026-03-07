// lib/actions/user.ts - User Management Actions
"use server";

import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/utils/logger";
import { revalidatePath } from "next/cache";

/**
 * Save onboarding data for a user
 */
export async function saveOnboardingData(data: {
  domain_occupation: string;
  project_idea: string;
  referral_source: string;
  create_team?: boolean;
  team_name?: string;
  onboarding_answers?: Array<{
    question_id: string;
    answer: string;
  }>;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    // 1. Create Organization (Team or Individual Workspace)
    let orgName = "My Workspace";
    if (data.create_team && data.team_name) {
      orgName = data.team_name;
    } else {
      // Default name from email or metadata
      const name = user.user_metadata?.full_name || user.email?.split('@')[0] || "My";
      orgName = `${name}'s Workspace`;
    }

    // Call RPC to create org and set owner
    // @ts-expect-error -- create_organization_v2 RPC is not yet reflected in generated Supabase types
    const { error: orgError } = await supabase.rpc('create_organization_v2', {
      org_name: orgName
    });

    if (orgError) {
      console.error("Failed to create organization:", orgError);
      // We log but continue, ensuring the profile is at least saved. 
      // Ideally we might want to fail hard, but for onboarding UX capturing data is key.
      // Actually, for "Team" creation, failing is bad.
      if (data.create_team) {
        return { success: false, error: "Failed to create team: " + orgError.message };
      }
    }

    // 2. Save Profile Data
    // Use upsert to handle both create and update cases robustly
    const { error } = await supabase
      .from("profiles")
      .upsert({
        id: user.id,
        email: user.email || "",
        domain_occupation: data.domain_occupation,
        project_idea: data.project_idea,
        referral_source: data.referral_source,
        onboarding_completed: true,
        onboarding_answers: data.onboarding_answers || [],
        updated_at: new Date().toISOString(),
      })
      .select();

    if (error) {
      console.error("❌ Error saving onboarding data:", error);
      return { success: false, error: error.message };
    }

    console.log("✅ Onboarding data saved successfully for user:", user.id);

    logger.info("Onboarding data saved", { userId: user.id, orgName });

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/layout')

    return { success: true };
  } catch (error) {
    logger.error("Exception in saveOnboardingData", { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to save data",
    };
  }
}

/**
 * Get user profile
 */
export async function getUserProfile(userId?: string) {
  try {
    const supabase = await createClient();

    let resolvedUserId = userId;
    if (!resolvedUserId) {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        return null;
      }
      resolvedUserId = user.id;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", resolvedUserId)
      .single();

    if (error) {
      logger.error("Error fetching profile", { error: error.message });
      return null;
    }

    return data;
  } catch (error) {
    logger.error("Exception in getUserProfile", { error });
    return null;
  }
}

/**
 * Update user profile
 */
export async function updateUserProfile(updates: {
  full_name?: string;
  avatar_url?: string;
  company?: string;
  website?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { error } = await supabase
      .from("profiles")
      .update(updates as any)
      .eq("id", user.id);

    if (error) {
      logger.error("Error updating profile", { error: error.message });
      return { success: false, error: error.message };
    }

    logger.info("Profile updated", { userId: user.id });

    revalidatePath("/dashboard/profile");

    return { success: true };
  } catch (error) {
    logger.error("Exception in updateUserProfile", { error });
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to update profile",
    };
  }
}
