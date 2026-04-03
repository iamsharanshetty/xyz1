"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Trash2, AlertTriangle, Loader2 } from "lucide-react";
import { deleteAgent } from "@/lib/actions/agents";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";

export function DeleteAgentButton({ agentId, agentName }: { agentId: string, agentName: string }) {
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const router = useRouter();

    const handleDelete = async () => {
        setIsDeleting(true);
        const result = await deleteAgent(agentId);

        if (result.success) {
            router.push("/dashboard");
            router.refresh();
        } else {
            alert("Failed to delete agent. Please try again.");
            setIsDeleting(false);
            setIsConfirmOpen(false);
        }
    };

    return (
        <>
            <Button
                variant="outline"
                size="sm"
                onClick={() => setIsConfirmOpen(true)}
                className="shrink-0 border-red-300/50 dark:border-red-800/50 text-red-500 hover:bg-red-500/10 hover:border-red-400 hover:text-red-500 gap-2 transition-all"
            >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Agent
            </Button>

            <Modal
                isOpen={isConfirmOpen}
                onClose={() => !isDeleting && setIsConfirmOpen(false)}
                title=""
                className="sm:max-w-md glass-card border border-white/10 shadow-2xl rounded-3xl"
            >
                <div className="p-8 space-y-8">
                    {/* Icon + Heading */}
                    <div className="flex flex-col items-center text-center gap-5">
                        <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center shadow-inner">
                            <AlertTriangle className="w-8 h-8 text-red-500" />
                        </div>
                        <div className="space-y-2">
                            <h3 className="text-xl font-bold text-foreground tracking-tight">Delete Agent?</h3>
                            <p className="text-sm text-muted-foreground leading-relaxed max-w-[300px] mx-auto">
                                You're about to permanently delete{" "}
                                <span className="font-semibold text-foreground italic">"{agentName}"</span>.
                                This will remove all conversations, knowledge, and analytics.
                            </p>
                        </div>
                    </div>

                    {/* Warning callout */}
                    <div className="flex items-start gap-3 rounded-2xl bg-red-500/5 border border-red-500/10 px-5 py-4">
                        <AlertTriangle className="w-5 h-5 text-red-500/80 shrink-0 mt-0.5" />
                        <p className="text-xs text-red-400/90 font-medium leading-relaxed">
                            This action is <span className="text-red-500 font-bold underline underline-offset-4">irreversible</span>. There is no way to recover a deleted agent or its data.
                        </p>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
                        <Button
                            variant="outline"
                            className="flex-1 h-12 rounded-xl border-border/50 hover:bg-accent/50 transition-all font-semibold"
                            onClick={() => setIsConfirmOpen(false)}
                            disabled={isDeleting}
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleDelete}
                            disabled={isDeleting}
                            className="flex-1 h-12 rounded-xl bg-red-600 hover:bg-red-700 text-white border-none shadow-lg shadow-red-900/40 gap-2 font-bold transition-all hover:scale-[1.02] active:scale-[0.98]"
                        >
                            {isDeleting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Deleting...
                                </>
                            ) : (
                                <>
                                    <Trash2 className="w-4 h-4" />
                                    Yes, Delete Agent
                                </>
                            )}
                        </Button>
                    </div>
                </div>
            </Modal>
        </>
    );
}
