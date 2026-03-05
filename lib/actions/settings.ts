"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { validateAndSanitizeUrl } from "@/lib/utils/validation";
import { logger } from "@/lib/utils/logger";

// ─── Types ────────────────────────────────────────────────────────────────────

/** Keys that are allowed to be set/merged in onboarding_answers */
const ONBOARDING_ALLOWED_KEYS = [
    "company_size",
    "industry",
    "use_case",
    "role",
    "goals",
    "team_size",
] as const;

type OnboardingKey = (typeof ONBOARDING_ALLOWED_KEYS)[number];
type OnboardingUpdates = Partial<Record<OnboardingKey, string | number | boolean | null>>;

interface ProfileBasicUpdates {
    full_name?: string;
    website_url?: string;
}

interface OrganizationSettingsUpdates {
    settings?: Record<string, unknown>;
    website_url?: string;
    logo_url?: string;
    name?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Sanitize a URL field into the db update object, or clear it if empty string */
function applySanitizedUrl(
    target: Record<string, unknown>,
    key: string,
    value: string | undefined
): { ok: boolean; error?: string } {
    if (value === undefined) return { ok: true };
    if (value === "") {
        target[key] = "";
        return { ok: true };
    }
    try {
        target[key] = validateAndSanitizeUrl(value);
        return { ok: true };
    } catch {
        return { ok: false, error: `Invalid ${key} provided.` };
    }
}

// ─── Actions ─────────────────────────────────────────────────────────────────

export async function updateSettings(updates: OnboardingUpdates) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return { success: false, error: "Unauthorized" };
    }

    // Strip any keys not in the allowlist before merging into JSONB
    const sanitized = Object.fromEntries(
        Object.entries(updates).filter(([k]) =>
            (ONBOARDING_ALLOWED_KEYS as readonly string[]).includes(k)
        )
    );

    try {
        // 1. Get existing profile to merge JSON
        const { data: profile, error: fetchError } = await supabase
            .from("profiles")
            .select("onboarding_answers")
            .eq("id", user.id)
            .single();

        if (fetchError) {
            return { success: false, error: "Failed to fetch profile" };
        }

        const currentAnswers = (profile?.onboarding_answers || {}) as Record<string, unknown>;

        // 2. Shallow-merge only the allowlisted keys
        const newAnswers = { ...currentAnswers, ...sanitized };

        // 3. Update profile
        const { error: updateError } = await supabase
            .from("profiles")
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .update({ onboarding_answers: newAnswers as any })
            .eq("id", user.id);

        if (updateError) {
            return { success: false, error: updateError.message };
        }

        revalidatePath("/dashboard/settings");
        return { success: true };
    } catch (error) {
        logger.error("Error updating settings:", { error });
        return { success: false, error: "An unexpected error occurred." };
    }
}

export async function updateProfileBasic(updates: ProfileBasicUpdates) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    const validUpdates: Record<string, unknown> = {};

    if (updates.full_name !== undefined) {
        validUpdates.full_name = updates.full_name;
    }

    const urlResult = applySanitizedUrl(validUpdates, "website_url", updates.website_url);
    if (!urlResult.ok) return { success: false, error: urlResult.error };

    try {
        const { error } = await supabase
            .from("profiles")
            .update(validUpdates)
            .eq("id", user.id);

        if (error) return { success: false, error: error.message };

        revalidatePath("/dashboard/settings");
        return { success: true };
    } catch (error) {
        logger.error("Error updating profile basic:", { error });
        return { success: false, error: "An unexpected error occurred." };
    }
}

export async function updateOrganizationSettings(updates: OrganizationSettingsUpdates) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    // Get Active Org
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    const orgId = cookieStore.get("active_org_id")?.value;

    if (!orgId) {
        return { success: false, error: "No active organization found." };
    }

    // Permission Check
    try {
        const { checkUserRole } = await import("./organization");
        const isAllowed = await checkUserRole(orgId, ["owner", "admin"]);
        if (!isAllowed) {
            return {
                success: false,
                error: "Permission denied. Only Admins can update settings.",
            };
        }

        // Prepare update object
        const dbUpdates: Record<string, any> = {};

        if (updates.name) dbUpdates.name = updates.name;
        if (updates.logo_url) dbUpdates.logo_url = updates.logo_url;

        // NOTE: settings and website_url columns are missing in some environments
        // We omit them to prevent "column not found" errors that block real-time sync
        /*
        const urlResult = applySanitizedUrl(dbUpdates, "website_url", updates.website_url);
        if (!urlResult.ok) return { success: false, error: urlResult.error };

        if (updates.settings) {
            const { data: current } = await supabase
                .from("organizations")
                .select("settings")
                .eq("id", orgId)
                .single();

            const currentSettings = (current as any)?.settings || {};
            dbUpdates.settings = { ...currentSettings, ...updates.settings };
        }
        */

        const { error } = await supabase
            .from("organizations")
            .update(dbUpdates)
            .eq("id", orgId);

        if (error) {
            logger.error("Failed to update organization:", error);
            return { success: false, error: error.message };
        }

        revalidatePath("/dashboard/settings");
        revalidatePath("/", "layout"); // Ensure header refreshes
        return { success: true };
    } catch (error) {
        logger.error("Error updating organization settings:", { error });
        return { success: false, error: "An unexpected error occurred." };
    }
}
