"use server";

import { createClient } from "@supabase/supabase-js";
import { EmailService } from "@/lib/services/emailService";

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
    try {
        const { data, error } = await supabaseAdmin.auth.admin.generateLink({
            type: "magiclink",
            email,
            options: {
                redirectTo,
            },
        });

        if (error) {
            console.error("Error generating magic link:", error);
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
        console.error("Exception in sendMagicLink:", error);
        return { success: false, error: error.message };
    }
}

import { createClient as createServerClient } from "@/lib/supabase/server";

export async function signIn(email: string, password: string) {
    const supabase = await createServerClient();
    try {
        const { error } = await supabase.auth.signInWithPassword({
            email,
            password,
        });

        if (error) {
            console.error("SignIn Error:", error.message);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error: any) {
        console.error("SignIn Exception:", error);
        return { success: false, error: error.message };
    }
}

export async function signUp(email: string, password: string, redirectTo: string) {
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
            console.error("SignUp Error:", error.message);
            return { success: false, error: error.message };
        }

        return { success: true, data };
    } catch (error: any) {
        console.error("SignUp Exception:", error);
        return { success: false, error: error.message };
    }
}

export async function resetPassword(email: string, redirectTo: string) {
    const supabase = await createServerClient();
    try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo,
        });

        if (error) {
            console.error("ResetPassword Error:", error.message);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error: any) {
        console.error("ResetPassword Exception:", error);
        return { success: false, error: error.message };
    }
}

export async function updatePassword(password: string) {
    const supabase = await createServerClient();
    try {
        const { error } = await supabase.auth.updateUser({
            password,
        });

        if (error) {
            console.error("UpdatePassword Error:", error.message);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error: any) {
        console.error("UpdatePassword Exception:", error);
        return { success: false, error: error.message };
    }
}
