"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";
import { showError, showSuccess } from "@/lib/utils/notifications";
import { Mail, Lock, ShieldCheck } from "lucide-react";

interface SecurityAccessCardProps {
    email: string;
}

export function SecurityAccessCard({ email: initialEmail }: SecurityAccessCardProps) {
    const [currentEmail, _setCurrentEmail] = useState(initialEmail);
    const [newEmail, setNewEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [loadingEmail, setLoadingEmail] = useState(false);
    const [loadingPassword, setLoadingPassword] = useState(false);

    const supabase = createClient();

    const handleUpdateEmail = async () => {
        if (!newEmail || newEmail === currentEmail) return;
        if (!newEmail.includes("@")) {
            showError("Please enter a valid email address");
            return;
        }

        setLoadingEmail(true);
        const { error } = await supabase.auth.updateUser({ email: newEmail });

        if (error) {
            showError(error.message);
        } else {
            showSuccess("Verification emails sent!", {
                description: "Please check BOTH your old and new email addresses to confirm the change."
            });
            setNewEmail("");
        }
        setLoadingEmail(false);
    };

    const handleUpdatePassword = async () => {
        if (!password) return;
        if (password !== confirm) {
            showError("Passwords do not match");
            return;
        }
        if (password.length < 6) {
            showError("Password must be at least 6 characters");
            return;
        }

        setLoadingPassword(true);
        const { error } = await supabase.auth.updateUser({ password });

        if (error) {
            showError(error.message);
        } else {
            showSuccess("Password updated successfully");
            setPassword("");
            setConfirm("");
        }
        setLoadingPassword(false);
    };

    return (
        <Card className="bg-card rounded-2xl border border-border/50 shadow-sm transition-all duration-300">
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                <div className="p-2 bg-primary/10 rounded-lg">
                    <ShieldCheck className="w-5 h-5 text-primary" />
                </div>
                <CardTitle className="text-lg font-bold">Security & Access</CardTitle>
            </CardHeader>
            <CardContent className="space-y-8">
                {/* Email Section */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2">
                        <Mail className="w-4 h-4 text-muted-foreground" />
                        <h4 className="text-sm font-bold text-foreground">Email Address</h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
                        <div className="space-y-2">
                            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Current Email</label>
                            <Input
                                value={currentEmail}
                                disabled
                                className="bg-muted border-input text-muted-foreground opacity-100 font-medium h-10"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">New Email Address</label>
                            <div className="flex gap-2">
                                <Input
                                    type="email"
                                    placeholder="new-email@example.com"
                                    value={newEmail}
                                    onChange={(e) => setNewEmail(e.target.value)}
                                    className="bg-background border-input focus:ring-offset-0 focus:border-primary/50 transition-colors h-10 text-sm font-medium"
                                />
                                <Button
                                    onClick={handleUpdateEmail}
                                    isLoading={loadingEmail}
                                    disabled={!newEmail || newEmail === currentEmail}
                                    size="sm"
                                    className="h-10 px-4"
                                >
                                    Update
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="border-t border-border pt-8 space-y-4">
                    <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-muted-foreground" />
                        <h4 className="text-sm font-bold text-foreground">Change Password</h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">New Password</label>
                            <Input
                                type="password"
                                placeholder="Min. 6 characters"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="bg-background border-input focus:ring-offset-0 focus:border-primary/50 transition-colors h-10 text-sm font-medium"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Confirm Password</label>
                            <Input
                                type="password"
                                placeholder="Repeat new password"
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                className="bg-background border-input focus:ring-offset-0 focus:border-primary/50 transition-colors h-10 text-sm font-medium"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end pt-2">
                        <Button
                            onClick={handleUpdatePassword}
                            isLoading={loadingPassword}
                            disabled={!password || !confirm}
                            variant="default"
                            className="bg-primary hover:bg-primary/90 text-white font-semibold h-10 px-6"
                        >
                            Update Password
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
