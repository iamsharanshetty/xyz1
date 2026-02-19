"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { updateOrganizationSettings } from "@/lib/actions/settings";
import { showError, showSuccess } from "@/lib/utils/notifications";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/Dialog";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";

interface AllowedDomainsCardProps {
    initialDomains: string[];
}

export function AllowedDomainsCard({ initialDomains }: AllowedDomainsCardProps) {
    const [domains, setDomains] = useState<string[]>(Array.isArray(initialDomains) ? initialDomains : []);
    const [newDomain, setNewDomain] = useState("");
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; domain: string | null }>({
        isOpen: false,
        domain: null,
    });

    useEffect(() => {
        setDomains(Array.isArray(initialDomains) ? initialDomains : []);
    }, [initialDomains]);

    const handleAddDomain = async () => {
        if (!newDomain) return;
        setSaving(true);

        const updatedDomains = [...domains, newDomain];
        const res = await updateOrganizationSettings({ settings: { allowed_domains: updatedDomains } });

        if (res.success) {
            setDomains(updatedDomains);
            showSuccess("Domain added");
            setNewDomain("");
            setIsDialogOpen(false);
        } else {
            showError("Failed to add domain");
        }
        setSaving(false);
    };

    const handleRemoveDomain = async () => {
        const domainToRemove = confirmDelete.domain;
        if (!domainToRemove) return;

        setSaving(true);
        const updatedDomains = domains.filter(d => d !== domainToRemove);

        // Optimistic update
        setDomains(updatedDomains);

        const res = await updateOrganizationSettings({ settings: { allowed_domains: updatedDomains } });
        if (!res.success) {
            showError("Failed to remove domain");
            // Revert
            setDomains(domains);
        } else {
            showSuccess("Domain removed");
            setConfirmDelete({ isOpen: false, domain: null });
        }
        setSaving(false);
    };

    return (
        <Card className="glass-card rounded-3xl !border-white/10 shadow-lg overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-6">
                <CardTitle className="text-base font-bold">Allowed Domains</CardTitle>
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                    <DialogTrigger asChild>
                        <Button variant="ghost" className="text-xs font-bold text-primary hover:text-primary/90 hover:bg-zinc-50 dark:text-primary dark:hover:bg-zinc-900 p-0 h-auto">
                            + Add Domain
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Add Allowed Domain</DialogTitle>
                            <DialogDescription>
                                Enter the domain you want to whitelist for your agents.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="py-4">
                            <Input
                                placeholder="example.com"
                                value={newDomain}
                                onChange={(e) => setNewDomain(e.target.value)}
                            />
                        </div>
                        <DialogFooter>
                            <Button onClick={handleAddDomain} disabled={saving}>
                                {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                                Add Domain
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </CardHeader>
            <CardContent>

                <div className="w-full">
                    {domains.length === 0 ? (
                        <p className="text-sm text-zinc-500 italic">No allowed domains configured.</p>
                    ) : (
                        <table className="w-full">
                            <thead>
                                <tr>
                                    <th className="text-left text-xs font-bold text-zinc-900 dark:text-zinc-200 pb-4 w-[60%]">Domain</th>
                                    <th className="text-left text-xs font-bold text-zinc-900 dark:text-zinc-200 pb-4 w-[20%]">Status</th>
                                    <th className="text-right text-xs font-bold text-zinc-900 dark:text-zinc-200 pb-4 w-[20%]">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/20">
                                {domains.map((domain, i) => (
                                    <tr key={i}>
                                        <td className="py-3 text-xs font-medium text-zinc-600 dark:text-zinc-300">{domain}</td>
                                        <td className="py-3">
                                            <span className="bg-emerald-500/10 text-emerald-600 px-2.5 py-1 rounded-full text-[10px] font-bold dark:text-emerald-400">
                                                Active
                                            </span>
                                        </td>
                                        <td className="py-3 text-right">
                                            <button
                                                onClick={() => setConfirmDelete({ isOpen: true, domain: domain })}
                                                className="text-zinc-400 hover:text-red-500 transition-colors"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </CardContent>

            <ConfirmDialog
                isOpen={confirmDelete.isOpen}
                onClose={() => setConfirmDelete({ isOpen: false, domain: null })}
                onConfirm={handleRemoveDomain}
                title="Remove Domain"
                description={`Are you sure you want to remove ${confirmDelete.domain}? This domain will no longer be allowed to use your agent widgets.`}
                variant="danger"
                confirmText="Remove Domain"
                isLoading={saving}
            />
        </Card >
    );
}
