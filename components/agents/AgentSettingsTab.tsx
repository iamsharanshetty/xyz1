"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Loader2, Save, Bot, Sparkles, Trash2, CalendarCheck } from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { updateAgent } from "@/lib/actions/agents";
import { AGENT_ROLES } from "@/types/agent";
import { DeleteAgentButton } from "@/components/agents/DeleteAgentButton";
import { AppointmentFormCustomizer } from "@/components/agents/AppointmentFormCustomizer";
import type { AppointmentFieldConfig } from "@/types/agent";
import { DEFAULT_APPOINTMENT_FIELDS } from "@/types/agent";

interface AgentSettingsTabProps {
    agent: {
        id: string;
        name: string;
        role: string;
        settings: {
            name?: string;
            persona?: string;
            summary?: string;
            customInstructions?: string;
            tone?: string;
            url?: string;
            calendarUrl?: string;
            appointmentEnabled?: boolean;
            appointmentServiceName?: string;
            appointmentFields?: AppointmentFieldConfig[];
        };
    };
}

const TONE_OPTIONS = [
    { value: "professional", label: "Professional" },
    { value: "friendly", label: "Friendly" },
    { value: "casual", label: "Casual" },
    { value: "formal", label: "Formal" },
    { value: "empathetic", label: "Empathetic" },
];

export function AgentSettingsTab({ agent }: AgentSettingsTabProps) {
    const [name, setName] = useState(agent.name || "");
    const [role, setRole] = useState(agent.role || "support");
    const [persona, setPersona] = useState(agent.settings?.persona || "");
    const [summary, setSummary] = useState(agent.settings?.summary || "");
    const [customInstructions, setCustomInstructions] = useState(agent.settings?.customInstructions || "");
    const [tone, setTone] = useState(agent.settings?.tone || "professional");
    const [calendarUrl, setCalendarUrl] = useState(agent.settings?.calendarUrl || "");
    const [appointmentEnabled, setAppointmentEnabled] = useState(agent.settings?.appointmentEnabled ?? false);
    const [appointmentServiceName, setAppointmentServiceName] = useState(agent.settings?.appointmentServiceName || "");
    const [appointmentFields, setAppointmentFields] = useState<AppointmentFieldConfig[]>(
        agent.settings?.appointmentFields ?? DEFAULT_APPOINTMENT_FIELDS
    );

    const [isSaving, setIsSaving] = useState(false);
    const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");
    const [errorMsg, setErrorMsg] = useState("");

    const handleSave = async () => {
        setIsSaving(true);
        setSaveStatus("idle");
        setErrorMsg("");

        // Client-side guard: custom instructions must be empty OR ≥ 20 chars
        const trimmedInstructions = customInstructions.trim();
        if (trimmedInstructions.length > 0 && trimmedInstructions.length < 20) {
            setSaveStatus("error");
            setErrorMsg("Custom Instructions must be at least 20 characters (or leave it completely empty).");
            setIsSaving(false);
            return;
        }

        try {
            const result = await updateAgent(agent.id, {
                name,
                role: role as "sales" | "support" | "training" | "custom",
                settings: {
                    persona,
                    summary,
                    customInstructions: trimmedInstructions || undefined,
                    tone,
                    calendarUrl: calendarUrl.trim() || undefined,
                    appointmentEnabled,
                    appointmentServiceName: appointmentServiceName.trim() || undefined,
                    appointmentFields,
                },
            });

            if (result.success) {
                setSaveStatus("success");
                setTimeout(() => setSaveStatus("idle"), 3000);
            } else {
                setSaveStatus("error");
                setErrorMsg(result.error || "Failed to save settings");
            }
        } catch (err: any) {
            console.error("[AgentSettingsTab] Unexpected error saving agent:", err);
            setSaveStatus("error");
            setErrorMsg(err?.message || "An unexpected error occurred. Please try again.");
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Basic Info */}
            <Card className="glass-card rounded-2xl border-none shadow-lg overflow-hidden">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Bot className="w-5 h-5 text-blue-500" />
                        Basic Information
                    </CardTitle>
                    <CardDescription>
                        Update your agent's name, role, and description.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                    {/* Name */}
                    <div className="space-y-2">
                        <Label htmlFor="agent-name">Agent Name</Label>
                        <Input
                            id="agent-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Alenta Support"
                            className="max-w-md"
                        />
                    </div>

                    {/* Role */}
                    <div className="space-y-2">
                        <Label>Role</Label>
                        <div className="flex flex-wrap gap-2">
                            {AGENT_ROLES.map((r) => (
                                <button
                                    key={r.id}
                                    onClick={() => setRole(r.id)}
                                    className={`px-4 py-2 rounded-xl text-sm font-medium border transition-all duration-200 ${role === r.id
                                        ? "bg-primary text-white border-primary shadow-sm shadow-primary/30"
                                        : "bg-background/50 border-border/40 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                                        }`}
                                >
                                    {r.label}
                                </button>
                            ))}
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {AGENT_ROLES.find(r => r.id === role)?.description}
                        </p>
                    </div>

                    {/* Summary */}
                    <div className="space-y-2">
                        <Label htmlFor="agent-summary">Short Description</Label>
                        <Input
                            id="agent-summary"
                            value={summary}
                            onChange={(e) => setSummary(e.target.value)}
                            placeholder="A brief description of what this agent does..."
                            className="max-w-xl"
                        />
                        <p className="text-xs text-muted-foreground">{summary.length}/500 characters</p>
                    </div>
                </CardContent>
            </Card>

            {/* AI Prompt & Persona */}
            <Card className="glass-card rounded-2xl border-none shadow-lg overflow-hidden">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-purple-500" />
                        AI Persona & Prompt
                    </CardTitle>
                    <CardDescription>
                        Define how your agent thinks and responds. The persona shapes its personality, while custom instructions give it specific rules.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                    {/* Persona */}
                    <div className="space-y-2">
                        <Label htmlFor="agent-persona">Persona</Label>
                        <textarea
                            id="agent-persona"
                            value={persona}
                            onChange={(e) => setPersona(e.target.value)}
                            placeholder="Describe the agent's personality and approach. e.g. 'A friendly and knowledgeable support specialist who helps customers resolve issues quickly and professionally.'"
                            rows={4}
                            className="w-full px-3 py-2 rounded-xl border border-border/40 bg-background/50 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50"
                        />
                        <p className="text-xs text-muted-foreground">{persona.length}/1000 characters</p>
                    </div>

                    {/* Custom Instructions / System Prompt */}
                    <div className="space-y-2">
                        <Label htmlFor="agent-instructions">
                            Custom Instructions
                            <span className="ml-2 text-xs font-normal text-muted-foreground">(System Prompt)</span>
                        </Label>
                        <textarea
                            id="agent-instructions"
                            value={customInstructions}
                            onChange={(e) => setCustomInstructions(e.target.value)}
                            placeholder={`Add specific rules or instructions for your agent. For example:\n- Always greet users by name if provided\n- Never discuss competitor products\n- Always recommend booking a call for complex issues\n- Respond in a concise manner, max 3 sentences`}
                            rows={7}
                            className="w-full px-3 py-2 rounded-xl border border-border/40 bg-background/50 text-sm font-mono resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50"
                        />
                        <p className="text-xs text-muted-foreground">{customInstructions.length}/2000 characters</p>
                    </div>

                    {/* Tone */}
                    <div className="space-y-2">
                        <Label>Response Tone</Label>
                        <div className="flex flex-wrap gap-2">
                            {TONE_OPTIONS.map((t) => (
                                <button
                                    key={t.value}
                                    onClick={() => setTone(t.value)}
                                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-all duration-200 ${tone === t.value
                                        ? "bg-purple-500/10 text-purple-400 border-purple-500/30"
                                        : "bg-background/50 border-border/40 text-muted-foreground hover:border-purple-500/20 hover:text-foreground"
                                        }`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Appointment Booking */}
            <Card className="glass-card rounded-2xl border-none shadow-lg overflow-hidden">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <CalendarCheck className="w-5 h-5 text-emerald-500" />
                        Appointment Booking
                    </CardTitle>
                    <CardDescription>
                        Let visitors book appointments directly inside the chat interface. Customise which fields to show and what they say.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Enable toggle */}
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <Label>Enable Inline Booking Form</Label>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Shows a booking form below the AI response when appointment intent is detected.
                            </p>
                        </div>
                        <Switch
                            checked={appointmentEnabled}
                            onCheckedChange={setAppointmentEnabled}
                        />
                    </div>

                    {appointmentEnabled && (
                        <>
                            {/* Calendar URL */}
                            <div className="space-y-2">
                                <Label htmlFor="appt-calendar-url">Calendar Booking URL</Label>
                                <Input
                                    id="appt-calendar-url"
                                    value={calendarUrl}
                                    onChange={(e) => setCalendarUrl(e.target.value)}
                                    placeholder="e.g. https://cal.com/your-username"
                                    className="max-w-md"
                                />
                                <p className="text-xs text-muted-foreground">
                                    Link to your external calendar (e.g. Cal.com, Calendly) allowing users to book a slot.
                                </p>
                            </div>

                            {/* Service / meeting name */}
                            <div className="space-y-2">
                                <Label htmlFor="appt-service-name">Service / Meeting Name</Label>
                                <Input
                                    id="appt-service-name"
                                    value={appointmentServiceName}
                                    onChange={(e) => setAppointmentServiceName(e.target.value)}
                                    placeholder="e.g. Product Demo, Free Consultation"
                                    className="max-w-md"
                                />
                                <p className="text-xs text-muted-foreground">
                                    Shown inside the booking form as the appointment label.
                                </p>
                            </div>

                            {/* Divider */}
                            <div className="border-t border-border/30" />

                            {/* Field customizer */}
                            <div className="space-y-3">
                                <div>
                                    <Label className="text-sm font-semibold">Form Fields</Label>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        Choose which fields appear in the booking form. Drag to reorder, toggle required/optional, and customise labels.
                                    </p>
                                </div>
                                <AppointmentFormCustomizer
                                    value={appointmentFields}
                                    onChange={setAppointmentFields}
                                />
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>

            <div className="flex items-center gap-3">
                <Button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="gap-2"
                >
                    {isSaving ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                        <Save className="w-4 h-4" />
                    )}
                    {isSaving ? "Saving..." : "Save Settings"}
                </Button>

                {saveStatus === "success" && (
                    <span className="text-sm text-emerald-500 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                        Settings saved successfully
                    </span>
                )}
                {saveStatus === "error" && (
                    <span className="text-sm text-red-500">{errorMsg}</span>
                )}
            </div>

            {/* Danger Zone */}
            <Card className="rounded-2xl border border-red-200/40 dark:border-red-900/30 bg-transparent overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6">
                    <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-red-500/10 flex items-center justify-center shrink-0">
                                <Trash2 className="w-3.5 h-3.5 text-red-500" />
                            </div>
                            <h4 className="text-sm font-semibold text-red-500 dark:text-red-400">Delete this agent</h4>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed pl-9">
                            Permanently removes the agent, all its conversations, knowledge base, and analytics. This action <strong className="text-foreground">cannot be undone</strong>.
                        </p>
                    </div>
                    <DeleteAgentButton agentId={agent.id} agentName={agent.name} />
                </div>
            </Card>

        </div>
    );
}