"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Plus, Users, Loader2, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { showError, showSuccess } from "@/lib/utils/notifications";

interface CreateOrgModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function CreateOrgModal({ isOpen, onClose }: CreateOrgModalProps) {
    const [teamName, setTeamName] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const router = useRouter();
    const supabase = createClient();

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!teamName.trim()) return;

        setIsLoading(true);

        try {
            const { createOrganization } = await import("@/lib/actions/organization");
            const result = await createOrganization(teamName);

            if (!result.success) throw new Error(result.error);

            showSuccess("Organization created successfully!");
            setTeamName("");
            onClose();
            router.refresh();
        } catch (error: any) {
            console.error("Failed to create organization:", error);
            showError(error.message || "Failed to create organization");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Create New Team"
            className="sm:max-w-[425px] !border-purple-500/20 shadow-2xl shadow-purple-500/10"
        >
            <form onSubmit={handleCreate} className="space-y-4 py-4">
                <div className="space-y-4">
                    <div className="space-y-2">
                        <label htmlFor="teamName" className="text-sm font-medium leading-none">
                            Team Name
                        </label>
                        <div className="relative">
                            <Users className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                id="teamName"
                                placeholder="Acme Inc."
                                className="pl-9"
                                value={teamName}
                                onChange={(e) => setTeamName(e.target.value)}
                                required
                                disabled={isLoading}
                                autoFocus
                            />
                        </div>
                        <p className="text-[0.8rem] text-muted-foreground">
                            You will be the owner of this new organization.
                        </p>
                    </div>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                    <Button variant="outline" type="button" onClick={onClose} disabled={isLoading}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={isLoading || !teamName.trim()}>
                        {isLoading ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating...
                            </>
                        ) : (
                            <>
                                <Plus className="mr-2 h-4 w-4" /> Create Team
                            </>
                        )}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
