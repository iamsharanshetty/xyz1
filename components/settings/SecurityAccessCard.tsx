"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";
import { showError, showSuccess } from "@/lib/utils/notifications";
import { Loader2 } from "lucide-react";

interface SecurityAccessCardProps {
    email: string;
}

export function SecurityAccessCard({ email }: SecurityAccessCardProps) {
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [loading, setLoading] = useState(false);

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

        setLoading(true);
        const supabase = createClient();
        const { error } = await supabase.auth.updateUser({ password });

        if (error) {
            showError(error.message);
        } else {
            showSuccess("Password updated successfully");
            setPassword("");
            setConfirm("");
        }
        setLoading(false);
    };

    return (
        <Card className="bg-card rounded-2xl border border-border/50 shadow-sm transition-all duration-300">
            <CardHeader>
                <CardTitle className="text-lg font-bold">Security & Access</CardTitle>
            </CardHeader>
            <CardContent>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    <div className="space-y-2">
                        <label className="text-sm font-medium leading-none text-foreground">Email Address</label>
                        <Input
                            value={email}
                            disabled
                            className="bg-muted border-input text-muted-foreground opacity-100 font-medium"
                        />
                    </div>
                </div>

                <div className="border-t border-border pt-8">
                    <h4 className="text-sm font-bold text-foreground mb-4">Change Password</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                        <div className="space-y-2">
                            <label className="text-sm font-medium leading-none text-foreground">New Password</label>
                            <Input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="bg-background border-input focus:ring-offset-0 focus:border-primary/50 transition-colors h-10 text-sm font-medium"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium leading-none text-foreground">Confirm Password</label>
                            <Input
                                type="password"
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                className="bg-background border-input focus:ring-offset-0 focus:border-primary/50 transition-colors h-10 text-sm font-medium"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end">
                        <Button
                            onClick={handleUpdatePassword}
                            disabled={loading || !password}
                            variant="outline"
                            className="border-border/50 hover:bg-secondary/50"
                        >
                            {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            Update Password
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
