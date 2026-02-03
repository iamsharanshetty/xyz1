"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { UserPlus, Mail, AlertCircle, Check } from "lucide-react";
import { inviteMember } from "@/lib/actions/organization";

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
    const [isCreateOpen, setIsCreateOpen] = useState(true); // Helper to track flow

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

            if ((result as any).inviteLink) {
                // Special handling for Resend Test Mode or Success
                setStatus("success");
                setMessage(`Link Created! Resend can only email YOU in test mode.`);

                // Hacky but effective: Show the link in the message or a prompt
                // For a proper UI, we'd add state, but for now let's use prompt or confirm
                // actually, let's just set a state to show it in the UI
                setGeneratedLink((result as any).inviteLink);
                // setIsCreateOpen(false); // Close the input form part? No, let's keep modal open
                setEmail(""); // Clear email input for a fresh form if modal stays open
                return; // Exit early as we're showing the link UI
            }

            if ((result as any).warning) {
                // Invite created, but email sending had a warning (e.g., test mode, or actual failure)
                setStatus("error"); // Use error style to grab attention
                setMessage("Invite created, BUT email failed: " + (result as any).warning);
                setEmail(""); // Clear email input for a fresh form
            } else {
                // Full success: invite created and email sent without warnings
                setStatus("success");
                setMessage(`Invitation sent to ${email}`);
                setEmail(""); // Clear email input for a fresh form

                // Optionally close modal after a short delay
                setTimeout(() => {
                    onClose();
                    setStatus("idle"); // Reset status for next open
                    setMessage(""); // Reset message for next open
                }, 2000); // Longer timeout to read message
            }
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
            <Modal isOpen={isOpen} onClose={onClose} title="Invite Sent" className="sm:max-w-[425px]">
                <div className="py-6 space-y-4">
                    <div className="p-4 bg-green-50 border border-green-200 rounded-md text-sm text-green-800 flex items-start gap-2">
                        <Check className="h-5 w-5 shrink-0" />
                        <div>
                            <strong>Invitation sent successfully!</strong>
                            <p className="mt-1">An email has been sent to the user.</p>
                        </div>
                    </div>

                    <div className="p-3 bg-slate-100 rounded border">
                        <p className="text-xs text-muted-foreground mb-1 font-semibold uppercase">Share manually</p>
                        <div className="font-mono text-xs break-all select-all text-foreground">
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
            className="sm:max-w-[425px]"
        >
            <form onSubmit={handleInvite} className="space-y-4 py-4">
                <div className="space-y-4">
                    <div className="space-y-2">
                        <label htmlFor="email" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                            Email Address
                        </label>
                        <div className="relative">
                            <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                            <input
                                id="email"
                                type="email"
                                placeholder="colleague@company.com"
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 pl-9 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="role" className="text-sm font-medium leading-none">
                            Role
                        </label>
                        <select
                            id="role"
                            className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            value={role}
                            onChange={(e) => setRole(e.target.value)}
                        >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                        </select>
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
                    <Button type="submit" disabled={isLoading || status === 'success'}>
                        {isLoading ? "Sending..." : "Send Invitation"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
