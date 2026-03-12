"use client";

import { AlertCircle, Trash2, HelpCircle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

interface ConfirmDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    description: string;
    confirmText?: string;
    cancelText?: string;
    variant?: "danger" | "warning" | "info";
    isLoading?: boolean;
}

export function ConfirmDialog({
    isOpen,
    onClose,
    onConfirm,
    title,
    description,
    confirmText = "Confirm",
    cancelText = "Cancel",
    variant = "info",
    isLoading = false,
}: ConfirmDialogProps) {
    const icons = {
        danger: <Trash2 className="h-6 w-6 text-red-600 dark:text-red-400" />,
        warning: <AlertCircle className="h-6 w-6 text-amber-600 dark:text-amber-400" />,
        info: <HelpCircle className="h-6 w-6 text-primary dark:text-primary" />,
    };

    const colors = {
        danger: "bg-red-50 dark:bg-red-900/20",
        warning: "bg-amber-50 dark:bg-amber-900/20",
        info: "bg-primary/10 dark:bg-primary/20",
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            className="sm:max-w-[440px]"
            footer={
                <div className="flex gap-3 justify-end w-full">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        disabled={isLoading}
                        className="min-w-[80px]"
                    >
                        {cancelText}
                    </Button>
                    <Button
                        variant={variant === "danger" ? "destructive" : "default"}
                        onClick={onConfirm}
                        isLoading={isLoading}
                        className={cn(
                            "min-w-[100px]",
                            variant === "warning" && "bg-amber-600 hover:bg-amber-700 text-white"
                        )}
                    >
                        {confirmText}
                    </Button>
                </div>
            }
        >
            <div className="flex items-start gap-4 p-6 pt-8 pr-12">
                <div className={cn("p-3 rounded-full shrink-0", colors[variant])}>
                    {icons[variant]}
                </div>
                <div className="space-y-2 mt-1.5">
                    <h3 className="text-lg font-semibold leading-none tracking-tight">
                        {title}
                    </h3>
                    <p className="text-[13px] text-muted-foreground whitespace-pre-wrap leading-relaxed break-all">
                        {description}
                    </p>
                </div>
            </div>
        </Modal>
    );
}
