"use client";

import { useState } from "react";
import { Organization, OrgRole } from "@/types/organization";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/Select";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { showError, showSuccess } from "@/lib/utils/notifications";
import { Loader2, Trash2, AlertTriangle } from "lucide-react";
import { deleteOrganization } from "@/lib/actions/organization";

interface DeleteOrgCardProps {
    ownedOrganizations: (Organization & { role?: OrgRole })[];
}

export function DeleteOrgCard({ ownedOrganizations }: DeleteOrgCardProps) {
    const [selectedOrgId, setSelectedOrgId] = useState<string>("");
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    // Filter only owned organizations just in case, though parent should pass correct ones
    const options = ownedOrganizations.filter(o => o.role === 'owner' || !o.role); // !o.role fallback if role missing but passed as owned

    const handleConfirmDelete = async () => {
        if (!selectedOrgId) return;

        setIsDeleting(true);
        try {
            const result = await deleteOrganization(selectedOrgId);
            if (result.success) {
                showSuccess("Organization deleted successfully");
                setSelectedOrgId("");
                setIsConfirmOpen(false);
                // Router refresh handled by server action
            } else {
                showError(result.error || "Failed to delete organization");
            }
        } catch (error: any) {
            showError("An error occurred");
            console.error(error);
        } finally {
            setIsDeleting(false);
        }
    };

    const selectedOrg = options.find(o => o.id === selectedOrgId);

    return (
        <>
            <Card className="border-destructive/20 bg-destructive/5 shadow-sm rounded-2xl transition-all duration-300">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-destructive flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5" />
                        Danger Zone
                    </CardTitle>
                    <CardDescription>
                        Permanently delete an organization and all its data. This action cannot be undone.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col sm:flex-row gap-4 items-end">
                        <div className="w-full sm:w-[300px] space-y-2">
                            <label className="text-sm font-medium leading-none text-foreground">Select Organization to Delete</label>
                            <Select value={selectedOrgId} onValueChange={setSelectedOrgId}>
                                <SelectTrigger className="bg-background border-input focus:ring-offset-0 focus:border-destructive/50">
                                    <SelectValue placeholder="Select an organization..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {options.length === 0 ? (
                                        <SelectItem value="none" disabled>No organizations owned</SelectItem>
                                    ) : (
                                        options.map((org) => (
                                            <SelectItem key={org.id} value={org.id}>
                                                {org.name}
                                            </SelectItem>
                                        ))
                                    )}
                                </SelectContent>
                            </Select>
                        </div>

                        <Button
                            variant="destructive"
                            disabled={!selectedOrgId || isDeleting}
                            onClick={() => setIsConfirmOpen(true)}
                        >
                            {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
                            Delete Organization
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <ConfirmDialog
                isOpen={isConfirmOpen}
                onClose={() => setIsConfirmOpen(false)}
                onConfirm={handleConfirmDelete}
                title={`Delete ${selectedOrg?.name}?`}
                description={`Are you sure you want to delete "${selectedOrg?.name}"? This will permanently remove all agents, data, and members associated with this organization.`}
                confirmText="Yes, Delete it"
                variant="danger"
                isLoading={isDeleting}
            />
        </>
    );
}
