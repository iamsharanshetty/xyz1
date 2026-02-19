"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ChevronDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { updateSettings } from "@/lib/actions/settings";
import { showError, showSuccess } from "@/lib/utils/notifications";
import { Switch } from "@/components/ui/Switch";

interface DefaultAgentSettingsProps {
    initialSettings: {
        require_approval?: boolean;
        persona?: string;
        team?: string;
    };
}

export function DefaultAgentSettingsCard({ initialSettings }: DefaultAgentSettingsProps) {
    const [settings, setSettings] = useState(initialSettings);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setSettings(initialSettings);
    }, [initialSettings]);

    const handleUpdate = async (newValues: any) => {
        const updated = { ...settings, ...newValues };
        setSettings(updated);

        // Debounce or immediate save? Immediate for settings usually fine or small debounce
        // For buttons/toggles, immediate is good.
        setSaving(true);
        const res = await updateSettings({ default_agent_settings: updated });
        if (res.success) {
            showSuccess("Settings updated");
        } else {
            showError("Failed to update settings");
        }
        setSaving(false);
    };

    return (
        <Card className="glass-card rounded-3xl !border-white/10 shadow-lg overflow-hidden h-full transition-all duration-300">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-6">
                <CardTitle className="text-base font-bold">Default Agent Setting</CardTitle>
                {saving && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
            </CardHeader>
            <CardContent>

                {/* Toggle */}
                <div className="flex items-center justify-between mb-8">
                    <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Require Approval for Live</span>
                    <Switch
                        checked={settings.require_approval || false}
                        onCheckedChange={(checked) => handleUpdate({ require_approval: checked })}
                    />
                </div>

                <div className="h-px bg-zinc-50 w-full mb-8 dark:bg-zinc-800" />

                <div className="space-y-6">
                    {/* Default Domains / Tags */}
                    <div className="space-y-3">
                        <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-200">Default Persona</h4>
                        <div className="flex items-center gap-3">
                            {["Friendly", "Professional", "Playful"].map((persona) => {
                                const isSelected = settings.persona === persona;
                                return (
                                    <button
                                        key={persona}
                                        onClick={() => handleUpdate({ persona })}
                                        className={cn(
                                            "px-4 py-1.5 rounded-full border text-xs font-bold transition-all",
                                            isSelected
                                                ? "border-primary/30 text-primary bg-primary/5 dark:bg-primary/10 dark:text-primary dark:border-primary/30"
                                                : "border-zinc-200 text-zinc-600 bg-white hover:bg-zinc-50 dark:bg-black/50 dark:text-zinc-300 dark:border-zinc-800 dark:hover:bg-zinc-900"
                                        )}
                                    >
                                        {persona}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Default Team */}
                    <div className="space-y-3">
                        <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-200">Default Team</h4>
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-bold text-zinc-500 w-[80px] dark:text-zinc-400">Default: Team</span>
                            <div className="flex-1 relative">
                                <div className="w-full h-10 border border-zinc-200 rounded-lg flex items-center justify-between px-3 bg-white text-xs font-medium text-zinc-700 dark:bg-black/50 dark:border-zinc-800 dark:text-zinc-200 opacity-50 cursor-not-allowed">
                                    Customer Services
                                    <ChevronDown className="h-4 w-4 text-zinc-400" />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
