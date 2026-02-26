"use server";

import { createClient } from "@/lib/supabase/server";
import { EmailService } from "@/lib/services/emailService";

export async function submitDemoRequest(data: {
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    website: string | null;
    goals: string | null;
}) {
    if (!data.firstName || !data.lastName || !data.email || !data.website) {
        return { success: false, error: "Please fill out all required fields." };
    }

    try {
        const supabase = await createClient();

        // Optional: Save to a demo_requests table if it exists
        // We'll try to insert, but if the table doesn't exist, we'll just log
        // and return success for the sake of the demo.
        const { error } = await (supabase.from as any)("demo_requests")
            .insert([{
                first_name: data.firstName,
                last_name: data.lastName,
                email: data.email,
                website: data.website,
                goals: data.goals,
            }]);

        if (error) {
            // Log the error but don't break the user experience if table is missing or RLS blocks it
            console.error("Supabase insert error for demo request:", error);
            // We intentionally don't return an error here so the email notification still sends
        }

        // Send email notification to the specified address
        try {
            const emailService = new EmailService();
            await emailService.sendDemoRequestNotification(data, "nagarjunh77@gmail.com");
        } catch (emailErr) {
            console.error("Failed to send demo email notification:", emailErr);
            // We still return success since the user's action completed, even if internal email failed
        }

        return { success: true };
    } catch (error) {
        console.error("Demo submission error:", error);
        return { success: false, error: "An unexpected error occurred." };
    }
}
