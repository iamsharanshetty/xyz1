"use client";

import { useState } from "react";
import {
    GripVertical,
    Eye,
    EyeOff,
    Asterisk,
    ChevronDown,
    ChevronUp,
    RotateCcw,
    User,
    Mail,
    Phone,
    Calendar,
    Clock,
    FileText,
} from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Button } from "@/components/ui/Button";
import type { AppointmentFieldConfig, AppointmentFieldId } from "@/types/agent";
import { DEFAULT_APPOINTMENT_FIELDS } from "@/types/agent";

// ─── Icons per field ──────────────────────────────────────────────────────────
const FIELD_ICONS: Record<AppointmentFieldId, React.FC<{ className?: string }>> = {
    name: ({ className }) => <User className={className} />,
    email: ({ className }) => <Mail className={className} />,
    phone: ({ className }) => <Phone className={className} />,
    date: ({ className }) => <Calendar className={className} />,
    time: ({ className }) => <Clock className={className} />,
    notes: ({ className }) => <FileText className={className} />,
};

interface AppointmentFormCustomizerProps {
    value: AppointmentFieldConfig[];
    onChange: (fields: AppointmentFieldConfig[]) => void;
}

export function AppointmentFormCustomizer({ value, onChange }: AppointmentFormCustomizerProps) {
    const [expandedId, setExpandedId] = useState<AppointmentFieldId | null>(null);
    const [dragging, setDragging] = useState<number | null>(null);
    const [dragOver, setDragOver] = useState<number | null>(null);

    const fields = value.length > 0 ? value : DEFAULT_APPOINTMENT_FIELDS;

    const update = (index: number, patch: Partial<AppointmentFieldConfig>) => {
        const next = fields.map((f, i) => (i === index ? { ...f, ...patch } : f));
        onChange(next);
    };

    const resetToDefaults = () => onChange([...DEFAULT_APPOINTMENT_FIELDS]);

    // ── Drag-to-reorder ──────────────────────────────────────────────────────
    const onDragStart = (e: React.DragEvent, index: number) => {
        setDragging(index);
        e.dataTransfer.effectAllowed = "move";
    };

    const onDragOver = (e: React.DragEvent, index: number) => {
        e.preventDefault();
        setDragOver(index);
    };

    const onDrop = (e: React.DragEvent, dropIndex: number) => {
        e.preventDefault();
        if (dragging === null || dragging === dropIndex) return;
        const next = [...fields];
        const [removed] = next.splice(dragging, 1);
        next.splice(dropIndex, 0, removed);
        onChange(next);
        setDragging(null);
        setDragOver(null);
    };

    const onDragEnd = () => {
        setDragging(null);
        setDragOver(null);
    };

    const moveField = (index: number, direction: -1 | 1) => {
        const next = [...fields];
        const target = index + direction;
        if (target < 0 || target >= next.length) return;
        [next[index], next[target]] = [next[target], next[index]];
        onChange(next);
    };

    return (
        <div className="space-y-3">
            {/* Header row */}
            <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                    Drag to reorder · Toggle fields on/off · Customise labels and placeholders
                </p>
                <button
                    type="button"
                    onClick={resetToDefaults}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                    <RotateCcw className="w-3 h-3" />
                    Reset to defaults
                </button>
            </div>

            {/* Field list */}
            <div className="space-y-2">
                {fields.map((field, index) => {
                    const Icon = FIELD_ICONS[field.id];
                    const isExpanded = expandedId === field.id;
                    const isDraggedOver = dragOver === index;

                    return (
                        <div
                            key={field.id}
                            draggable
                            onDragStart={(e) => onDragStart(e, index)}
                            onDragOver={(e) => onDragOver(e, index)}
                            onDrop={(e) => onDrop(e, index)}
                            onDragEnd={onDragEnd}
                            className={`rounded-xl border transition-all duration-150 ${field.enabled
                                ? "bg-background/60 border-border/40"
                                : "bg-muted/20 border-border/20 opacity-60"
                                } ${isDraggedOver ? "border-primary/50 shadow-lg shadow-primary/10 scale-[1.01]" : ""}`}
                        >
                            {/* Main row */}
                            <div className="flex items-center gap-3 px-3 py-2.5">
                                {/* Drag handle */}
                                <span className="cursor-grab active:cursor-grabbing text-muted-foreground/40 hover:text-muted-foreground transition-colors shrink-0">
                                    <GripVertical className="w-4 h-4" />
                                </span>

                                {/* Field icon */}
                                <span className={`shrink-0 ${field.enabled ? "text-primary/70" : "text-muted-foreground/40"}`}>
                                    <Icon className="w-3.5 h-3.5" />
                                </span>

                                {/* Field name */}
                                <span className={`flex-1 text-sm font-medium truncate ${field.enabled ? "text-foreground" : "text-muted-foreground"}`}>
                                    {field.label}
                                    {field.required && field.enabled && (
                                        <span className="ml-1 text-red-400 text-xs">*</span>
                                    )}
                                </span>

                                {/* Controls */}
                                <div className="flex items-center gap-2 shrink-0">
                                    {/* Required toggle */}
                                    {field.enabled && (
                                        <button
                                            title={field.required ? "Required" : "Optional"}
                                            onClick={() => update(index, { required: !field.required })}
                                            className={`p-1 rounded-md transition-colors ${field.required ? "text-red-400 hover:text-red-500" : "text-muted-foreground/40 hover:text-muted-foreground"}`}
                                        >
                                            <Asterisk className="w-3.5 h-3.5" />
                                        </button>
                                    )}

                                    {/* Move up/down (fallback for non-drag) */}
                                    <div className="flex flex-col">
                                        <button
                                            onClick={() => moveField(index, -1)}
                                            disabled={index === 0}
                                            className="p-0.5 text-muted-foreground/30 hover:text-muted-foreground disabled:opacity-0 transition-colors"
                                        >
                                            <ChevronUp className="w-3 h-3" />
                                        </button>
                                        <button
                                            onClick={() => moveField(index, 1)}
                                            disabled={index === fields.length - 1}
                                            className="p-0.5 text-muted-foreground/30 hover:text-muted-foreground disabled:opacity-0 transition-colors"
                                        >
                                            <ChevronDown className="w-3 h-3" />
                                        </button>
                                    </div>

                                    {/* Enable/disable toggle */}
                                    <Switch
                                        checked={field.enabled}
                                        onCheckedChange={(checked) => update(index, { enabled: checked })}
                                    />

                                    {/* Expand label/placeholder editor */}
                                    <button
                                        onClick={() => setExpandedId(isExpanded ? null : field.id)}
                                        className="p-1 rounded-md text-muted-foreground/50 hover:text-muted-foreground transition-colors"
                                        title="Edit label and placeholder"
                                    >
                                        {isExpanded ? (
                                            <EyeOff className="w-3.5 h-3.5" />
                                        ) : (
                                            <Eye className="w-3.5 h-3.5" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* Expanded editor */}
                            {isExpanded && field.enabled && (
                                <div className="border-t border-border/30 px-3 py-3 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-muted/10 rounded-b-xl">
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-muted-foreground">Label</Label>
                                        <Input
                                            value={field.label}
                                            onChange={(e) => update(index, { label: e.target.value })}
                                            placeholder="Field label"
                                            className="h-8 text-sm"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-muted-foreground">Placeholder</Label>
                                        <Input
                                            value={field.placeholder}
                                            onChange={(e) => update(index, { placeholder: e.target.value })}
                                            placeholder="Hint text inside input"
                                            className="h-8 text-sm"
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Legend */}
            <div className="flex items-center gap-4 text-[11px] text-muted-foreground/60 pt-1">
                <span className="flex items-center gap-1"><Asterisk className="w-3 h-3 text-red-400" /> Required field</span>
                <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> Edit label / placeholder</span>
                <span className="flex items-center gap-1"><GripVertical className="w-3 h-3" /> Drag to reorder</span>
            </div>
        </div>
    );
}
