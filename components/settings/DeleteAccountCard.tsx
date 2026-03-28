"use client";

import { useState } from "react";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { showError, showSuccess } from "@/lib/utils/notifications";
import { Loader2, UserMinus, AlertTriangle } from "lucide-react";
import { deleteUserAccount } from "@/lib/actions/user";
import { useRouter } from "next/navigation";

export function DeleteAccountCard() {
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const router = useRouter();

    const handleConfirmDelete = async () => {
        setIsDeleting(true);
        try {
            const result = await deleteUserAccount();
            if (result.success) {
                showSuccess("Account deleted successfully. We're sorry to see you go!");
                setIsConfirmOpen(false);
                // Redirect to home page
                router.push("/");
            } else {
                showError(result.error || "Failed to delete account");
            }
        } catch (error: any) {
            showError("An unexpected error occurred");
            console.error(error);
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <>
            <Card className="border-destructive/20 bg-destructive/5 shadow-sm rounded-2xl transition-all duration-300 mt-8">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-destructive flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5" />
                        Danger Zone: Account Deletion
                    </CardTitle>
                    <CardDescription>
                        Permanently delete your account and all associated data. This action is irreversible. 
                        You will lose access to all your agents, conversations, and settings.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                        <div className="text-sm text-muted-foreground italic">
                            All your personal data, agents, and organizations will be permanently removed.
                        </div>
                        <Button
                            variant="destructive"
                            disabled={isDeleting}
                            onClick={() => setIsConfirmOpen(true)}
                            className="w-full sm:w-auto font-semibold"
                        >
                            {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserMinus className="h-4 w-4 mr-2" />}
                            Delete My Account
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <ConfirmDialog
                isOpen={isConfirmOpen}
                onClose={() => setIsConfirmOpen(false)}
                onConfirm={handleConfirmDelete}
                title="Permanently Delete Your Account?"
                description="This action cannot be undone. All your data, including agents and personal organizations, will be lost forever. Are you sure you want to proceed?"
                confirmText="Yes, Delete My Account"
                variant="danger"
                isLoading={isDeleting}
            />
        </>
    );
}
