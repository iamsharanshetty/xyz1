"use server";

import { createClient } from "@supabase/supabase-js";
import { EmailService } from "@/lib/services/emailService";
import { isValidEmail } from "@/lib/utils/validation";
import { logger } from "@/lib/utils/logger";
import { cookies } from "next/headers";
import { trackSignup } from "@/lib/services/firstPromoter";

// Admin client to bypass RLS and generate links
// We do NOT export this client to avoid accidental usage in client components
const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    }
);

export async function sendMagicLink(email: string, redirectTo: string) {
    if (!email || !isValidEmail(email)) {
        return { success: false, error: "Invalid email address format." };
    }

    try {
        const { data, error } = await supabaseAdmin.auth.admin.generateLink({
            type: "magiclink",
            email,
            options: {
                redirectTo,
            },
        });

        if (error) {
            logger.error("Error generating magic link:", { error });
            return { success: false, error: error.message };
        }

        if (!data.properties?.action_link) {
            return { success: false, error: "Failed to generate link" };
        }

        // Send email via Resend
        const emailService = new EmailService();
        const sent = await emailService.sendAuthMagicLink(
            email,
            data.properties.action_link
        );

        if (!sent) {
            return { success: false, error: "Failed to send email" };
        }

        return { success: true };
    } catch (error: any) {
        logger.error("Exception in sendMagicLink:", { error });
        return { success: false, error: error.message };
    }
}

import { createClient as createServerClient } from "@/lib/supabase/server";

export async function signIn(email: string, password: string) {
    if (!email || !isValidEmail(email)) {
        return { success: false, error: "Invalid email address format." };
    }
    if (!password || typeof password !== 'string') {
        return { success: false, error: "Password must be provided." };
    }

    const supabase = await createServerClient();
    try {
        const { error } = await supabase.auth.signInWithPassword({
            email,
            password,
        });

        if (error) {
            logger.error("SignIn Error:", { error: error.message });
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error: any) {
        logger.error("SignIn Exception:", { error });
        return { success: false, error: error.message };
    }
}

export async function signUp(email: string, password: string, redirectTo: string) {
    if (!email || !isValidEmail(email)) {
        return { success: false, error: "Invalid email address format." };
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
        return { success: false, error: "Password must be at least 6 characters long." };
    }

    const supabase = await createServerClient();
    try {
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                emailRedirectTo: redirectTo,
            },
        });

        if (error) {
            logger.error("SignUp Error:", { error: error.message });
            return { success: false, error: error.message };
        }

        // --- FirstPromoter Tracking ---
        try {
            const cookieStore = await cookies();
            const tid = cookieStore.get("_fprom_tid")?.value;
            if (tid) {
                console.log("[Auth] Tracking FirstPromoter signup for:", email);
                // We track it but don't want to block the user if it fails
                trackSignup(email, tid).catch(err => {
                    console.error("[Auth] FirstPromoter tracking failed:", err.message);
                });
            }
        } catch (cookieError) {
            console.warn("[Auth] Could not access cookies for FirstPromoter tracking", cookieError);
        }
        // ------------------------------

        return { success: true, data };
    } catch (error: any) {
        logger.error("SignUp Exception:", { error });
        return { success: false, error: error.message };
    }
}

export async function resetPassword(email: string, redirectTo: string) {
    if (!email || !isValidEmail(email)) {
        return { success: false, error: "Invalid email address format." };
    }

    const supabase = await createServerClient();
    try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo,
        });

        if (error) {
            logger.error("ResetPassword Error:", { error: error.message });
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error: any) {
        logger.error("ResetPassword Exception:", { error });
        return { success: false, error: error.message };
    }
}

export async function updatePassword(password: string) {
    if (!password || typeof password !== 'string' || password.length < 6) {
        return { success: false, error: "Password must be at least 6 characters long." };
    }

    const supabase = await createServerClient();
    try {
        const { error } = await supabase.auth.updateUser({
            password,
        });

        if (error) {
            logger.error("UpdatePassword Error:", { error: error.message });
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error: any) {
        logger.error("UpdatePassword Exception:", { error });
        return { success: false, error: error.message };
    }
}
