"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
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
            toast.error("Passwords do not match");
            return;
        }
        if (password.length < 6) {
            toast.error("Password must be at least 6 characters");
            return;
        }

        setLoading(true);
        const supabase = createClient();
        const { error } = await supabase.auth.updateUser({ password });

        if (error) {
            toast.error(error.message);
        } else {
            toast.success("Password updated successfully");
            setPassword("");
            setConfirm("");
        }
        setLoading(false);
    };

    return (
        <Card className="bg-black rounded-3xl border border-white/5 shadow-2xl shadow-black overflow-hidden">
            <CardHeader>
                <CardTitle>Security & Access</CardTitle>
            </CardHeader>
            <CardContent>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-zinc-400 dark:text-zinc-500">Email Address</label>
                        <Input
                            value={email}
                            disabled
                            className="bg-zinc-950 border-zinc-900 transition-colors h-10 text-sm font-medium text-zinc-600 cursor-not-allowed dark:bg-zinc-950 dark:border-zinc-900"
                        />
                    </div>
                </div>

                <div className="border-t border-zinc-900 pt-8 dark:border-zinc-900">
                    <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 mb-4">Change Password</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-zinc-400 dark:text-zinc-400">New Password</label>
                            <Input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="bg-zinc-950 border-zinc-900 focus:bg-black focus:border-zinc-800 transition-colors h-10 text-sm font-medium text-zinc-300 dark:bg-zinc-950 dark:border-zinc-900 dark:text-zinc-300 dark:focus:border-zinc-700"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-zinc-400 dark:text-zinc-400">Confirm Password</label>
                            <Input
                                type="password"
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                className="bg-zinc-950 border-zinc-900 focus:bg-black focus:border-zinc-800 transition-colors h-10 text-sm font-medium text-zinc-300 dark:bg-zinc-950 dark:border-zinc-900 dark:text-zinc-300 dark:focus:border-zinc-700"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end">
                        <Button
                            onClick={handleUpdatePassword}
                            disabled={loading || !password}
                            className="bg-zinc-100 text-zinc-950 hover:bg-white dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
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
