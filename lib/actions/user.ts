// lib/actions/user.ts - User Management Actions
"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseJS } from "@supabase/supabase-js";
import { logger } from "@/lib/utils/logger";
import { getStripe } from "@/lib/stripe";
import { cache } from "react";
import { revalidatePath } from "next/cache";

// Admin client for account deletion
const supabaseAdmin = createSupabaseJS(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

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
  // Input Validation
  if (typeof data.domain_occupation !== 'string' || data.domain_occupation.length > 100) {
    return { success: false, error: "Invalid domain or occupation format." };
  }
  if (typeof data.project_idea !== 'string' || data.project_idea.length > 500) {
    return { success: false, error: "Project idea is too long (max 500 characters)." };
  }
  if (typeof data.referral_source !== 'string' || data.referral_source.length > 100) {
    return { success: false, error: "Invalid referral source format." };
  }
  if (data.create_team && data.team_name) {
    if (typeof data.team_name !== 'string' || data.team_name.trim().length < 2 || data.team_name.length > 50) {
      return { success: false, error: "Team name must be between 2 and 50 characters." };
    }
  }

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
    const { error: orgError } = await supabase.rpc('create_organization_v2', {
      org_name: orgName
    });

    if (orgError) {
      logger.error("Failed to create organization:", { error: orgError });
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
        onboarding_answers: data.onboarding_answers || [],
        updated_at: new Date().toISOString(),
      })
      .select();

    if (error) {
      logger.error("Error saving onboarding data:", { error });
      return { success: false, error: error.message };
    }

    console.log("Onboarding data saved successfully for user:", user.id);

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
export const getUserProfile = cache(async (userId?: string) => {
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
      .select("id, email, full_name, avatar_url, domain_occupation, website_url, project_idea, referral_source, onboarding_answers, created_at, updated_at, plan_tier, subscription_status")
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
});

/**
 * Update user profile
 */
export async function updateUserProfile(updates: {
  full_name?: string;
  avatar_url?: string;
  website_url?: string;
}): Promise<{ success: boolean; error?: string }> {
  // Input validation
  const validUpdates: any = {};

  if (updates.full_name !== undefined) {
    if (typeof updates.full_name !== 'string' || updates.full_name.length > 100) {
      return { success: false, error: "Full name is too long or invalid." };
    }
    validUpdates.full_name = updates.full_name;
  }

  if (updates.website_url !== undefined && updates.website_url !== "") {
    try {
      // Basic URL verification
      const url = new URL(updates.website_url.startsWith("http") ? updates.website_url : `https://${updates.website_url}`);
      validUpdates.website_url = url.href;
    } catch {
      return { success: false, error: "Invalid website URL provided." };
    }
  } else if (updates.website_url === "") {
    validUpdates.website_url = "";
  }

  if (updates.avatar_url !== undefined) {
    validUpdates.avatar_url = updates.avatar_url;
  }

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
      .update(validUpdates)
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

/**
 * Update user avatar
 */
export async function updateUserAvatar(formData: FormData): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const file = formData.get('file') as File;
    if (!file) return { success: false, error: "No file provided" };

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Authentication required" };

    // 1. Upload to storage
    const fileExt = file.name.split('.').pop();
    const fileName = `${user.id}/${Date.now()}.${fileExt}`;
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(fileName, file, { upsert: true });

    if (uploadError) throw uploadError;

    // 2. Get public URL
    const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(fileName);

    // 3. Update profile
    const { error: profileError } = await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', user.id);

    if (profileError) throw profileError;

    revalidatePath("/dashboard/profile");
    return { success: true, url: publicUrl };
  } catch (error: any) {
    logger.error("Avatar upload error", { error });
    return { success: false, error: error.message };
  }
}

/**
 * Remove user avatar
 */
export async function removeUserAvatar(): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Authentication required" };

    const { error } = await supabase
      .from('profiles')
      .update({ avatar_url: null })
      .eq('id', user.id);

    if (error) throw error;

    revalidatePath("/dashboard/profile");
    return { success: true };
  } catch (error: any) {
    logger.error("Avatar removal error", { error });
    return { success: false, error: error.message };
  }
}

/**
 * Update user password
 */
export async function updateUserPassword(password: string): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password });

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    logger.error("Password update error", { error });
    return { success: false, error: error.message };
  }
}

/**
 * Update user preferences
 */
export async function updateUserPreferences(preferences: any): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Authentication required" };

    const { error } = await supabase
      .from('profiles')
      .update({ preferences } as any)
      .eq('id', user.id);

    if (error) throw error;

    revalidatePath("/dashboard/profile");
    return { success: true };
  } catch (error: any) {
    logger.error("Preferences update error", { error });
    return { success: false, error: error.message };
  }
}

/**
 * Permanently delete user account
 */
export async function deleteUserAccount(): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    // 1. Fetch profile to check for Stripe subscription
    const { data: profile } = await supabase
      .from("profiles")
      .select("stripe_subscription_id")
      .eq("id", user.id)
      .single();

    // 2. Cancel Stripe subscription if it exists
    if (profile?.stripe_subscription_id) {
      try {
        const stripe = await getStripe();
        if (stripe) {
          // @ts-ignore - Stripe type might be any
          await stripe.subscriptions.cancel(profile.stripe_subscription_id);
          logger.info("Cancelled Stripe subscription during account deletion", { 
            userId: user.id, 
            subscriptionId: profile.stripe_subscription_id 
          });
        }
      } catch (stripeError: any) {
        // Log but continue - we don't want to block account deletion if Stripe fails
        logger.error("Error cancelling Stripe subscription", { 
          userId: user.id, 
          error: stripeError.message 
        });
      }
    }

    // 3. Delete user from auth.users (cascades to public.profiles and other linked tables)
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id);

    if (deleteError) {
      logger.error("Error deleting user account", { userId: user.id, error: deleteError.message });
      return { success: false, error: deleteError.message };
    }

    logger.info("User account deleted permanently", { userId: user.id });

    return { success: true };
  } catch (error) {
    logger.error("Exception in deleteUserAccount", { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete account",
    };
  }
}

