"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Mail, AlertCircle, Check } from "lucide-react";
import { inviteMember } from "@/lib/actions/organization";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/Select";

interface InviteMemberModalProps {
    isOpen: boolean;
    onClose: () => void;
    orgId?: string;
}

export function InviteMemberModal({ isOpen, onClose, orgId }: InviteMemberModalProps) {
    const [email, setEmail] = useState("");
    const [role, setRole] = useState("member");
    const [isLoading, setIsLoading] = useState(false);
    const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
    const [message, setMessage] = useState("");
    const [generatedLink, setGeneratedLink] = useState<string | null>(null);
    const [warning, setWarning] = useState<string | null>(null);

    // Reset state when modal opens to ensure a fresh form
    useEffect(() => {
        if (isOpen) {
            setEmail("");
            setRole("member");
            setIsLoading(false);
            setStatus("idle");
            setMessage("");
            setGeneratedLink(null);
            setWarning(null);
        }
    }, [isOpen]);

    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setStatus("idle");
        setMessage("");

        try {
            // Basic validation
            if (!email.includes("@")) {
                throw new Error("Please enter a valid email address.");
            }

            const result = await inviteMember(email, role as any, orgId);

            if (!result.success) {
                throw new Error(result.error || "Failed to send invitation.");
            }

            if (result.warning) {
                setWarning(result.warning);
            }

            if (result.inviteLink) {
                setGeneratedLink(result.inviteLink);
                setStatus("success");
                setEmail("");
                return;
            }

            // Fallback for when there's no link (shouldn't happen with current action)
            setStatus("success");
            setMessage(`Invitation sent to ${email}`);
            setEmail("");

            setTimeout(() => {
                onClose();
            }, 2000);
        } catch (error: any) {
            setStatus("error");
            setMessage(error.message || "Failed to send invitation.");
        } finally {
            setIsLoading(false);
        }
    };

    // If we have a link, show the "Copy Link" UI but as a secondary helper, not a warning
    if (generatedLink) {
        return (
            <Modal isOpen={isOpen} onClose={onClose} title="Invite Sent" className="sm:max-w-[425px] bg-white dark:bg-zinc-950/90 backdrop-blur-2xl border border-zinc-200/50 dark:border-primary/20 shadow-2xl dark:shadow-primary/10 rounded-2xl">
                <div className="px-6 py-6 space-y-6">
                    {warning ? (
                        <div className="p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-lg text-sm text-amber-800 dark:text-amber-400 flex items-start gap-2">
                            <AlertCircle className="h-5 w-5 shrink-0" />
                            <div>
                                <strong className="font-semibold text-amber-900 dark:text-amber-300">Invite created, but email delivery failed</strong>
                                <p className="mt-1 opacity-90 text-amber-800 dark:text-amber-400/80">
                                    {warning.includes("unverified")
                                        ? "Resend is in test mode. You can only send to your own email. Please share the link manually below."
                                        : warning}
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div className="p-4 bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 rounded-lg text-sm text-green-800 dark:text-green-400 flex items-start gap-2">
                            <Check className="h-5 w-5 shrink-0" />
                            <div>
                                <strong className="font-semibold text-green-900 dark:text-green-300">Invitation sent successfully!</strong>
                                <p className="mt-1 opacity-90 text-green-800 dark:text-green-400/80">An email has been sent to the user.</p>
                            </div>
                        </div>
                    )}

                    <div className="p-3 bg-secondary/50 rounded-lg border border-border/50">
                        <p className="text-[10px] text-muted-foreground mb-1 font-bold uppercase tracking-wider">Share manually</p>
                        <div className="font-mono text-xs break-all select-all text-primary dark:text-primary font-medium">
                            {generatedLink}
                        </div>
                    </div>

                    <div className="flex justify-end gap-3">
                        <Button onClick={() => {
                            navigator.clipboard.writeText(generatedLink);
                            alert("Copied!");
                        }}>
                            Copy Link
                        </Button>
                        <Button variant="outline" onClick={onClose}>
                            Done
                        </Button>
                    </div>
                </div>
            </Modal>
        )
    }

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Invite Team Member"
            className="sm:max-w-[425px] bg-white dark:bg-zinc-950/90 backdrop-blur-2xl border border-zinc-200/50 dark:border-primary/20 shadow-2xl dark:shadow-primary/10 rounded-[28px]"
        >
            <form onSubmit={handleInvite} className="space-y-6 px-6 py-6">
                <div className="space-y-6">
                    <div className="space-y-3">
                        <label htmlFor="email" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                            Email Address
                        </label>
                        <div className="relative group">
                            <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <input
                                id="email"
                                type="email"
                                placeholder="colleague@company.com"
                                className="flex h-10 w-full rounded-xl border border-input bg-background/50 px-3 py-2 pl-9 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>
                    </div>

                    <div className="space-y-3">
                        <label htmlFor="role" className="text-sm font-medium leading-none">
                            Role
                        </label>
                        <Select value={role} onValueChange={setRole}>
                            <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select a role" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="member">Member</SelectItem>
                                <SelectItem value="admin">Admin</SelectItem>
                            </SelectContent>
                        </Select>
                        <p className="text-[0.8rem] text-muted-foreground">
                            Members can view and chat. Admins have full access.
                        </p>
                    </div>
                </div>

                {status === "error" && (
                    <div className="flex items-center gap-2 p-3 text-sm text-red-600 bg-red-50 dark:bg-red-900/20 rounded-md">
                        <AlertCircle className="h-4 w-4" />
                        {message}
                    </div>
                )}

                {status === "success" && (
                    <div className="flex items-center gap-2 p-3 text-sm text-green-600 bg-green-50 dark:bg-green-900/20 rounded-md">
                        <Check className="h-4 w-4" />
                        {message}
                    </div>
                )}

                <div className="flex justify-end gap-3 pt-4">
                    <Button variant="outline" type="button" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={isLoading || status === 'success'} className="shadow-lg shadow-primary/20">
                        {isLoading ? "Sending..." : "Send Invitation"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
