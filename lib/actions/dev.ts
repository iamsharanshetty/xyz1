'use server'

import { createClient } from '@supabase/supabase-js'



export async function sendTestEmail() {
    if (process.env.NODE_ENV !== 'development') {
        return { success: false, error: 'Dev mode only' }
    }

    try {
        const { createClient } = await import("@/lib/supabase/server");
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user || !user.email) return { success: false, error: "No logged in user email found" };

        const { EmailService } = await import("@/lib/services/emailService");
        const service = new EmailService();
        const result = await service.sendTestEmail(user.email);

        if (!result) return { success: false, error: "Email service returned false (check server logs)" };

        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
