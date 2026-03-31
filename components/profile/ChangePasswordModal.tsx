"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { updateUserPassword } from "@/lib/actions/user";
import { showError, showSuccess } from "@/lib/utils/notifications";
import { Loader2 } from "lucide-react";

interface ChangePasswordModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function ChangePasswordModal({ isOpen, onClose }: ChangePasswordModalProps) {
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const handleSave = async () => {
        if (!newPassword) {
            showError("Please enter a new password");
            return;
        }

        if (newPassword !== confirmPassword) {
            showError("Passwords do not match");
            return;
        }

        if (newPassword.length < 6) {
            showError("Password must be at least 6 characters");
            return;
        }

        setIsLoading(true);
        try {
            const result = await updateUserPassword(newPassword);
            if (result.success) {
                showSuccess("Password updated successfully");
                onClose();
                setNewPassword("");
                setConfirmPassword("");
            } else {
                showError(result.error || "Failed to update password");
            }
        } catch (error) {
            showError("An unexpected error occurred");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Change Password">
            <div className="space-y-6 px-1">
                <div className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-900 dark:text-slate-200">New password</label>
                        <Input 
                            type="password" 
                            className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 h-11 rounded-xl"
                            placeholder="At least 6 characters"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-900 dark:text-slate-200">Confirm new password</label>
                        <Input 
                            type="password" 
                            className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 h-11 rounded-xl"
                            placeholder="Repeat new password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-3 pt-2">
                    <Button 
                        onClick={handleSave} 
                        disabled={isLoading}
                        className="w-full bg-primary hover:bg-primary/90 text-white font-bold h-11 rounded-xl shadow-lg shadow-primary/20"
                    >
                        {isLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                        Update Password
                    </Button>
                    <button 
                        onClick={onClose} 
                        className="text-sm font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors py-2"
                    >
                        Cancel
                    </button>
                </div>
            </div>
        </Modal>
    );
}

