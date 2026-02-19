"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Loader2 } from "lucide-react";
import { showError, showSuccess } from "@/lib/utils/notifications";
import { sendTestEmail } from "@/lib/actions/dev"; // We need to expose this action

export function TestEmail() {
    const [isLoading, setIsLoading] = useState(false);

    const handleTest = async () => {
        setIsLoading(true);
        try {
            const res = await sendTestEmail();
            if (res.success) {
                showSuccess("Test email sent! Check your inbox.");
                alert("Test email sent! Check your inbox.");
            } else {
                showError("Failed: " + res.error);
                alert("Failed: " + res.error);
            }
        } catch (e: any) {
            alert("Error: " + e.message);
        } finally {
            setIsLoading(false);
        }
    };

    if (process.env.NODE_ENV !== 'development') return null;

    return (
        <div className="p-4 border border-blue-200 bg-blue-50 rounded-lg my-4">
            <h3 className="font-semibold mb-2">Debug: Email System</h3>
            <p className="text-sm text-gray-600 mb-4">
                Test if your Resend keys are working. This attempts to send an email to your account email.
            </p>
            <Button
                onClick={handleTest}
                disabled={isLoading}
                variant="outline"
                className="bg-white"
            >
                {isLoading ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : null}
                Send Test Email
            </Button>
        </div>
    );
}
