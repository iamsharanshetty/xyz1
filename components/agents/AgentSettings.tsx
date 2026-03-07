"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Settings, Save } from "lucide-react";
import { updateAgentSettings } from "@/lib/actions/agents";
import { useRouter } from "next/navigation";

interface AgentSettingsModalProps {
    agent: any;
    isOpen: boolean;
    onClose: () => void;
}

const DESCRIPTION_MAX = 500;
const TONE_MAX = 1000;

export function AgentSettingsModal({ agent, isOpen, onClose }: AgentSettingsModalProps) {
    const router = useRouter();
    const settings = agent.settings || {};

    // Local state for form fields
    const [name, _setName] = useState(agent.name);
    const [description, setDescription] = useState(settings.description || "");
    const [tone, setTone] = useState(settings.tone || "");
    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        // Input validation with character limits
        if (description.length > DESCRIPTION_MAX) {
            setErrorMessage(`Description must be ${DESCRIPTION_MAX} characters or fewer.`);
            return;
        }
        if (tone.length > TONE_MAX) {
            setErrorMessage(`Tone / Instructions must be ${TONE_MAX} characters or fewer.`);
            return;
        }

        setIsLoading(true);

        try {
            const result = await updateAgentSettings(agent.id, {
                summary: description, // ✅ Mapped 'description' state to 'summary' DB field
                tone,
            });

            if (result.success) {
                router.refresh();
                onClose();
            } else {
                setErrorMessage("Failed to update settings. Please try again.");
            }
        } catch (error: any) {
            console.error("[AgentSettings] Unexpected error saving settings:", error);
            setErrorMessage(error?.message || "An unexpected error occurred. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    const descRemaining = DESCRIPTION_MAX - description.length;
    const toneRemaining = TONE_MAX - tone.length;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Agent Settings"
            className="sm:max-w-lg"
        >
            <form onSubmit={handleSave} className="space-y-4 py-4">
                {/* Inline error message — replaces browser alert() */}
                {errorMessage && (
                    <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive font-medium">
                        {errorMessage}
                    </div>
                )}

                <div className="space-y-2">
                    <label className="text-sm font-medium">Name</label>
                    <input
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:opacity-50"
                        value={name}
                        disabled // Disabled name update for now as per action limitation
                        title="Name updates coming soon"
                    />
                </div>
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-sm font-medium">Description</label>
                        <span className={`text-xs tabular-nums ${descRemaining < 50 ? 'text-destructive' : 'text-muted-foreground'}`}>
                            {descRemaining} left
                        </span>
                    </div>
                    <textarea
                        className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        value={description}
                        onChange={(e) => {
                            setDescription(e.target.value);
                            if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="Describe what this agent does..."
                        maxLength={DESCRIPTION_MAX + 10} // slight buffer so user can see they're over
                    />
                </div>
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-sm font-medium">Tone / Instructions</label>
                        <span className={`text-xs tabular-nums ${toneRemaining < 100 ? 'text-destructive' : 'text-muted-foreground'}`}>
                            {toneRemaining} left
                        </span>
                    </div>
                    <textarea
                        className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        value={tone}
                        onChange={(e) => {
                            setTone(e.target.value);
                            if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="E.g. Be professional, concise, and helpful."
                        maxLength={TONE_MAX + 10}
                    />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                    <Button variant="outline" type="button" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        disabled={isLoading || description.length > DESCRIPTION_MAX || tone.length > TONE_MAX}
                    >
                        <Save className="w-4 h-4 mr-2" />
                        {isLoading ? "Saving..." : "Save Changes"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

// Wrapper component to manage modal state
export function AgentSettingsButton({ agent }: { agent: any }) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <>
            <Button variant="outline" size="sm" onClick={() => setIsOpen(true)}>
                <Settings className="w-4 h-4 mr-2" /> Settings
            </Button>
            <AgentSettingsModal
                agent={agent}
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
            />
        </>
    );
}
