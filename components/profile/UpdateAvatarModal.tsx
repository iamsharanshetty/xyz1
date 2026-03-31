"use client";

import { useState, useRef } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { updateUserAvatar, removeUserAvatar } from "@/lib/actions/user";
import { showError, showSuccess } from "@/lib/utils/notifications";
import { Loader2, Trash2, Upload } from "lucide-react";

interface UpdateAvatarModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentAvatarUrl?: string | null;
    userName?: string | null;
}

export function UpdateAvatarModal({ isOpen, onClose, currentAvatarUrl, userName }: UpdateAvatarModalProps) {
    const [isUploading, setIsUploading] = useState(false);
    const [isRemoving, setIsRemoving] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const result = await updateUserAvatar(formData);
            if (result.success) {
                showSuccess("Avatar updated successfully");
                onClose();
            } else {
                showError(result.error || "Failed to update avatar");
            }
        } catch (error) {
            showError("An error occurred during upload");
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleRemove = async () => {
        setIsRemoving(true);
        try {
            const result = await removeUserAvatar();
            if (result.success) {
                showSuccess("Avatar removed successfully");
                onClose();
            } else {
                showError(result.error || "Failed to remove avatar");
            }
        } catch (error) {
            showError("An error occurred during removal");
        } finally {
            setIsRemoving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Update Avatar">
            <div className="flex flex-col items-center justify-center space-y-8 px-6 pb-6 pt-2">
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/*"
                    className="hidden"
                />

                <div className="h-40 w-40 rounded-full border-4 border-slate-100 dark:border-slate-800 overflow-hidden relative shadow-xl shadow-black/20">
                    <img
                        src={currentAvatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${userName || 'User'}`}
                        alt="Profile"
                        className="h-full w-full object-cover bg-slate-100 dark:bg-slate-900"
                    />
                    {(isUploading || isRemoving) && (
                        <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] flex items-center justify-center">
                            <Loader2 className="h-8 w-8 animate-spin text-white" />
                        </div>
                    )}
                </div>

                <div className="flex flex-col w-full gap-3">
                    <Button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading || isRemoving}
                        className="w-full bg-primary hover:bg-primary/90 text-white font-bold h-11 rounded-xl shadow-lg shadow-primary/20"
                    >
                        {isUploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                        Upload New Photo
                    </Button>

                    <div className="flex items-center justify-between gap-4 mt-2">
                        <button
                            onClick={handleRemove}
                            disabled={isUploading || isRemoving || !currentAvatarUrl}
                            className="flex items-center gap-2 text-sm font-bold text-red-500 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                            <Trash2 className="h-4 w-4" />
                            Remove Current
                        </button>
                        <button
                            onClick={onClose}
                            className="text-sm font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
}

