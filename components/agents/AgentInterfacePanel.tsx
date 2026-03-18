"use client"

import { useEffect, useState, useRef } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card"
import { Label } from "@/components/ui/Label"
import { Input } from "@/components/ui/Input"
import { Button } from "@/components/ui/Button"
import {
    Palette,
    Wand2,
    Trash2,
    HelpCircle,
    X,
    Loader2,
    Upload,
    MessageSquare,
    Type,
    Plus,
    RotateCcw,
    Bot,
    Sparkles,
    Check,
} from "lucide-react"
import { updateAgentSettings, syncAgentBrandingAction } from "@/lib/actions/agents"
import { KNOWN_GOOGLE_FONTS } from "@/lib/services/branding"
import { showError, showSuccess } from "@/lib/utils/notifications"
import { isValidHex } from "@/lib/utils/colors"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select"
import { createClient } from "@/lib/supabase/client"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog"
import { cn } from "@/lib/utils"

type BubbleShape = 'rounded' | 'pill' | 'sharp'
type HeaderStyle = 'glassmorphism' | 'gradient' | 'flat'

function ColorField({
    label,
    description,
    value,
    onChange,
}: {
    label: string;
    description?: string;
    value: string;
    onChange: (v: string) => void;
}) {
    const colorInputRef = useRef<HTMLInputElement>(null);

    return (
        <div className="space-y-3 group">
            <div className="flex items-center justify-between px-1">
                <div className="space-y-0.5">
                    <Label className="text-[12px] font-semibold tracking-tight text-foreground">
                        {label}
                    </Label>
                    {description && <p className="text-[10px] text-muted-foreground/60 font-medium">{description}</p>}
                </div>
                {isValidHex(value) && (
                    <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/5 border border-primary/10">
                        <div className="w-1 h-1 rounded-full bg-primary" />
                        <span className="text-[9px] font-bold text-primary/80 uppercase tracking-wider">OK</span>
                    </div>
                )}
            </div>

            <div className="relative flex items-center h-11 bg-background border border-border/60 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/5 rounded-xl transition-all duration-300 shadow-sm">
                <div
                    className="ml-3 w-6 h-6 rounded-lg shadow-inner cursor-pointer hover:brightness-110 active:scale-95 transition-all ring-1 ring-black/5"
                    style={{ backgroundColor: value }}
                    onClick={() => colorInputRef.current?.click()}
                />
                <input
                    ref={colorInputRef}
                    type="color"
                    className="absolute opacity-0 w-0 h-0 pointer-events-none"
                    value={isValidHex(value) ? value : '#000000'}
                    onChange={(e) => onChange(e.target.value.toUpperCase())}
                />
                <div className="ml-3 flex items-center gap-1">
                    <span className="text-muted-foreground/30 font-medium text-base select-none">#</span>
                    <input
                        type="text"
                        className="w-20 bg-transparent border-none focus:ring-0 p-0 font-sans text-[13px] font-bold tracking-tight uppercase placeholder:text-muted-foreground/20"
                        value={value.replace('#', '')}
                        onChange={(e) => {
                            const v = e.target.value.toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 6);
                            onChange(`#${v}`);
                        }}
                        placeholder="FFFFFF"
                    />
                </div>
                <div className="flex-1" />
                <div className="pr-4 pointer-events-none opacity-20 group-focus-within:opacity-60 transition-opacity">
                    <Palette className="w-3.5 h-3.5 text-primary" />
                </div>
            </div>
        </div>
    );
}

interface AgentInterfacePanelProps {
    agent: any;
    /** Called when settings are saved so the parent can react (e.g. live-update the chat preview) */
    onSaved?: () => void;
}

export function AgentInterfacePanel({ agent, onSaved }: AgentInterfacePanelProps) {
    const supabase = createClient();

    const [isSaving, setIsSaving] = useState(false);
    const [isUploadingLogo, setIsUploadingLogo] = useState(false);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [logoError, setLogoError] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);

    // Form state
    const [displayName, setDisplayName] = useState("");
    const [welcomeMessage, setWelcomeMessage] = useState("");
    const [logoUrl, setLogoUrl] = useState("");
    const [primaryColor, setPrimaryColor] = useState("#6366f1");
    const [secondaryColor, setSecondaryColor] = useState("#8b5cf6");
    const [backgroundColor, setBackgroundColor] = useState("");
    const [fontFamily, setFontFamily] = useState("Inter");
    const [bubbleShape, setBubbleShape] = useState<BubbleShape>("rounded");
    const [headerStyle, setHeaderStyle] = useState<HeaderStyle>("glassmorphism");
    const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([]);
    const [newQuestion, setNewQuestion] = useState("");

    useEffect(() => {
        const settings = agent.settings || {};
        setDisplayName(settings.displayName || agent.name);
        setWelcomeMessage(settings.welcomeMessage || "");
        setLogoUrl(settings.logoUrl || "");
        setPrimaryColor(settings.primaryColor || "#6366f1");
        setSecondaryColor(settings.secondaryColor || "#8b5cf6");
        setBackgroundColor(settings.backgroundColor || "");
        setFontFamily(settings.fontFamily || "Inter");
        setBubbleShape((settings.chatBubbleShape as BubbleShape) || "rounded");
        setHeaderStyle((settings.headerStyle as HeaderStyle) || "glassmorphism");
        setSuggestedQuestions(Array.isArray(settings.suggestedQuestions) ? settings.suggestedQuestions : []);
    }, [agent.id, agent.updated_at]);

    async function handleSyncBranding() {
        setIsSyncing(true);
        try {
            const result = await syncAgentBrandingAction(agent.id);
            if (result.success && result.branding) {
                const b = result.branding;
                if (b.primaryColor) setPrimaryColor(b.primaryColor);
                if (b.secondaryColor) setSecondaryColor(b.secondaryColor);
                if (b.fontFamily) setFontFamily(b.fontFamily);
                if (b.logoUrl) setLogoUrl(b.logoUrl);
                const { formatAgentName } = await import("@/lib/utils");
                if (b.title) setDisplayName(formatAgentName(b.title));
                showSuccess("Branding synced from website!");
            } else {
                showError(result.error || "Failed to sync branding");
            }
        } catch (error: any) {
            showError(error.message || "Sync failed");
        } finally {
            setIsSyncing(false);
        }
    }

    async function handleSave() {
        setIsSaving(true);
        try {
            const result = await updateAgentSettings(agent.id, {
                displayName,
                welcomeMessage,
                logoUrl,
                primaryColor,
                secondaryColor,
                backgroundColor,
                fontFamily,
                chatBubbleShape: bubbleShape,
                headerStyle,
                suggestedQuestions,
            });
            if (result.success) {
                showSuccess("Interface settings saved");
                onSaved?.();
            } else {
                showError(result.error || "Failed to save settings");
            }
        } catch (error: any) {
            showError(error.message || "Failed to save settings");
        } finally {
            setIsSaving(false);
        }
    }

    async function confirmedReset() {
        setShowResetConfirm(false);
        setIsSaving(true);
        try {
            const result = await syncAgentBrandingAction(agent.id);
            const b = result.success ? result.branding : null;
            const { formatAgentName } = await import("@/lib/utils");
            setDisplayName(b?.title ? formatAgentName(b.title) : agent.name);
            setWelcomeMessage("");
            setLogoUrl(b?.logoUrl || "");
            setPrimaryColor(b?.primaryColor || "#6366f1");
            setSecondaryColor(b?.secondaryColor || "#8b5cf6");
            setBackgroundColor(b?.backgroundColor || "");
            setFontFamily(b?.fontFamily || "Inter");
            setBubbleShape("rounded");
            setHeaderStyle("glassmorphism");
            setSuggestedQuestions([]);
            await updateAgentSettings(agent.id, {
                displayName: b?.title ? formatAgentName(b.title) : agent.name,
                welcomeMessage: "",
                logoUrl: b?.logoUrl || "",
                primaryColor: b?.primaryColor || "#6366f1",
                secondaryColor: b?.secondaryColor || "#8b5cf6",
                backgroundColor: b?.backgroundColor || "",
                fontFamily: b?.fontFamily || "Inter",
                chatBubbleShape: "rounded",
                headerStyle: "glassmorphism",
                suggestedQuestions: [],
            });
            showSuccess(b ? "Settings reset to website branding" : "Settings reset to factory defaults");
            onSaved?.();
        } catch (error: any) {
            showError(error.message || "Reset failed");
        } finally {
            setIsSaving(false);
        }
    }

    async function onLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploadingLogo(true);
        try {
            const fileName = `${agent.id}/logo-${Date.now()}`;
            const { error: uploadError } = await supabase.storage
                .from('agent-documents')
                .upload(fileName, file);
            if (uploadError) throw uploadError;
            const { data: { publicUrl } } = supabase.storage.from('agent-documents').getPublicUrl(fileName);
            setLogoUrl(publicUrl);
            showSuccess("Logo uploaded");
        } catch (error: any) {
            showError(error.message || "Upload failed");
        } finally {
            setIsUploadingLogo(false);
        }
    }

    function addQuestion() {
        const q = newQuestion.trim();
        if (!q || suggestedQuestions.length >= 5) return;
        setSuggestedQuestions([...suggestedQuestions, q]);
        setNewQuestion("");
    }

    function removeQuestion(i: number) {
        setSuggestedQuestions(suggestedQuestions.filter((_, idx) => idx !== i));
    }

    return (
        <div className="flex flex-col gap-5 h-full">
            <div className="flex-1 overflow-y-auto pr-1 space-y-5 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10">

                {/* ── Agent Identity ── */}
                <Card className="border-white/10 bg-white/5 backdrop-blur-sm">
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-sm flex items-center gap-2 text-white">
                                <MessageSquare className="w-4 h-4 text-blue-400" />
                                Agent Identity
                            </CardTitle>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="rounded-lg gap-1.5 text-white/50 hover:text-white hover:bg-white/10 h-7 px-2"
                                onClick={handleSyncBranding}
                                disabled={isSyncing}
                            >
                                {isSyncing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                                <span className="text-[10px] font-bold uppercase tracking-tight">Auto-Fill</span>
                            </Button>
                        </div>
                        <CardDescription className="text-[11px] text-white/40">Configure how your agent presents itself.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-1.5">
                            <Label className="text-[11px] font-semibold text-white/60 flex items-center justify-between">
                                Display Name
                                <button
                                    onClick={async () => {
                                        const { formatAgentName } = await import("@/lib/utils");
                                        setDisplayName(formatAgentName(displayName));
                                    }}
                                    className="text-[10px] font-bold uppercase tracking-widest text-primary/40 hover:text-primary transition-colors flex items-center gap-1"
                                >
                                    <Sparkles className="w-2.5 h-2.5" />
                                    Prettify
                                </button>
                            </Label>
                            <Input
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                placeholder="e.g. Alenta AI Support"
                                className="h-9 rounded-xl border-white/10 bg-white/5 text-white text-[12px] placeholder:text-white/20"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-[11px] font-semibold text-white/60">Welcome Message</Label>
                            <Input
                                value={welcomeMessage}
                                onChange={(e) => setWelcomeMessage(e.target.value)}
                                placeholder="e.g. Hello! How can I help you?"
                                className="h-9 rounded-xl border-white/10 bg-white/5 text-white text-[12px] placeholder:text-white/20"
                            />
                        </div>

                        {/* Logo */}
                        <div className="space-y-2">
                            <Label className="text-[11px] font-semibold text-white/60">Agent Logo</Label>
                            <div className="flex items-center gap-4 p-4 rounded-xl border border-dashed border-white/10 bg-white/5">
                                <div className="relative group/logo shrink-0">
                                    <div className="w-14 h-14 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center overflow-hidden">
                                        {(() => {
                                            const fallbackUrl = agent?.website_url && !logoError
                                                ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(agent.website_url.startsWith('http') ? agent.website_url : `https://${agent.website_url}`).hostname)}&sz=256`
                                                : null;
                                            const displayUrl = logoUrl || fallbackUrl;
                                            if (displayUrl) {
                                                return <img src={displayUrl} alt="Logo" className="w-full h-full object-cover" onError={() => setLogoError(true)} />;
                                            }
                                            return <Bot className="w-6 h-6 text-white/20" />;
                                        })()}
                                    </div>
                                    {logoUrl && (
                                        <button
                                            onClick={() => { setLogoUrl(""); setLogoError(false); }}
                                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white shadow-lg flex items-center justify-center opacity-0 group-hover/logo:opacity-100 transition-opacity"
                                        >
                                            <X className="w-2.5 h-2.5" />
                                        </button>
                                    )}
                                </div>
                                <div className="flex-1 relative">
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={onLogoUpload}
                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                        disabled={isUploadingLogo}
                                    />
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="rounded-xl gap-2 w-full border-white/10 bg-white/5 text-white/60 hover:text-white hover:bg-white/10 text-[11px]"
                                        disabled={isUploadingLogo}
                                    >
                                        {isUploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                                        {isUploadingLogo ? "Uploading..." : "Change Logo"}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* ── Visual Theme ── */}
                <Card className="border-white/10 bg-white/5 backdrop-blur-sm">
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-sm flex items-center gap-2 text-white">
                                <Palette className="w-4 h-4 text-pink-400" />
                                Visual Theme
                            </CardTitle>
                            <Button
                                variant="outline"
                                size="sm"
                                className="rounded-lg gap-1.5 border-white/10 bg-white/5 text-white/60 hover:text-white hover:bg-white/10 h-7 px-2 text-[10px] font-bold uppercase"
                                onClick={handleSyncBranding}
                                disabled={isSyncing}
                            >
                                {isSyncing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                                Sync
                            </Button>
                        </div>
                        <CardDescription className="text-[11px] text-white/40">Colors, fonts and style.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        {/* Colors */}
                        <div className="space-y-4">
                            <ColorField
                                label="Primary Color"
                                description="Buttons, bubbles and gradients."
                                value={primaryColor}
                                onChange={setPrimaryColor}
                            />
                            <ColorField
                                label="Secondary Accent"
                                description="Subtle highlights and hover states."
                                value={secondaryColor}
                                onChange={setSecondaryColor}
                            />
                            <ColorField
                                label="Background"
                                description="Base background for the chat page."
                                value={backgroundColor || "#030406"}
                                onChange={setBackgroundColor}
                            />
                        </div>

                        <hr className="border-white/10" />

                        {/* Typography */}
                        <div className="space-y-2">
                            <Label className="text-[11px] font-semibold text-white/60 flex items-center gap-1.5">
                                <Type className="w-3.5 h-3.5" /> Typography
                            </Label>
                            <Select value={fontFamily} onValueChange={setFontFamily}>
                                <SelectTrigger className="rounded-xl h-10 bg-white/5 border-white/10 text-white text-[12px]">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <div className="max-h-[220px] overflow-y-auto">
                                        {KNOWN_GOOGLE_FONTS.map(font => (
                                            <SelectItem key={font} value={font}>{font}</SelectItem>
                                        ))}
                                    </div>
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Bubble Shape */}
                        <div className="space-y-2">
                            <Label className="text-[11px] font-semibold text-white/60">Bubble Shape</Label>
                            <div className="flex p-1 bg-white/5 rounded-xl border border-white/10">
                                {(['rounded', 'pill', 'sharp'] as BubbleShape[]).map((shape) => (
                                    <button
                                        key={shape}
                                        onClick={() => setBubbleShape(shape)}
                                        className={cn(
                                            "flex-1 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all",
                                            bubbleShape === shape
                                                ? "bg-white/15 text-white shadow-sm"
                                                : "text-white/30 hover:text-white/60"
                                        )}
                                    >
                                        {shape}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Header Style */}
                        <div className="space-y-2">
                            <Label className="text-[11px] font-semibold text-white/60">Header Style</Label>
                            <div className="grid grid-cols-3 gap-2">
                                {(['glassmorphism', 'gradient', 'flat'] as HeaderStyle[]).map((style) => (
                                    <button
                                        key={style}
                                        onClick={() => setHeaderStyle(style)}
                                        className={cn(
                                            "px-2 py-2.5 rounded-xl border text-[9px] font-bold uppercase tracking-widest transition-all",
                                            headerStyle === style
                                                ? "bg-primary/20 border-primary text-primary shadow-[0_0_15px_rgba(99,102,241,0.2)]"
                                                : "bg-white/5 border-white/10 text-white/40 hover:border-white/20 hover:text-white/60"
                                        )}
                                    >
                                        {style}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* ── Suggested Questions ── */}
                <Card className="border-white/10 bg-white/5 backdrop-blur-sm">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm flex items-center gap-2 text-white">
                            <Wand2 className="w-4 h-4 text-purple-400" />
                            Suggested Questions
                        </CardTitle>
                        <CardDescription className="text-[11px] text-white/40">Questions shown to users to start the conversation.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex gap-2">
                            <Input
                                value={newQuestion}
                                onChange={(e) => setNewQuestion(e.target.value)}
                                placeholder="Add a suggested question..."
                                onKeyDown={(e) => e.key === 'Enter' && addQuestion()}
                                className="h-9 rounded-xl border-white/10 bg-white/5 text-white text-[12px] placeholder:text-white/20"
                            />
                            <Button
                                onClick={addQuestion}
                                disabled={suggestedQuestions.length >= 5}
                                variant="secondary"
                                className="rounded-xl px-3 h-9 bg-white/10 hover:bg-white/20 border-0"
                            >
                                <Plus className="w-4 h-4 text-white" />
                            </Button>
                        </div>
                        <div className="space-y-1.5">
                            {suggestedQuestions.map((q, i) => (
                                <div key={i} className="flex items-center justify-between p-2.5 rounded-xl border border-white/10 bg-white/5 group/item">
                                    <span className="text-[12px] font-medium text-white/80">{q}</span>
                                    <button onClick={() => removeQuestion(i)} className="text-white/20 hover:text-red-400 transition-colors">
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            ))}
                            {suggestedQuestions.length === 0 && (
                                <div className="text-center py-5 rounded-xl border border-dashed border-white/10">
                                    <HelpCircle className="w-6 h-6 text-white/10 mx-auto mb-1" />
                                    <p className="text-[11px] text-white/20">No questions added yet</p>
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* ── Sticky Actions ── */}
            <div className="shrink-0 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                <Button
                    variant="ghost"
                    onClick={() => setShowResetConfirm(true)}
                    className="h-9 rounded-xl text-white/40 hover:text-red-400 hover:bg-red-500/10 gap-1.5 text-[11px] font-bold uppercase tracking-wider"
                    disabled={isSaving}
                >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                </Button>
                <Button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="h-9 px-6 rounded-xl text-[12px] font-black uppercase tracking-wider flex items-center gap-1.5 flex-1"
                    style={{
                        background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                        boxShadow: '0 4px 20px -4px rgba(99, 102, 241, 0.5)'
                    }}
                >
                    {isSaving ? (
                        <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...</>
                    ) : (
                        <><Check className="w-3.5 h-3.5" /> Apply Settings</>
                    )}
                </Button>
            </div>

            <ConfirmDialog
                isOpen={showResetConfirm}
                onClose={() => setShowResetConfirm(false)}
                onConfirm={confirmedReset}
                title="Reset Interface Settings?"
                description="This will restore the default theme, colors and branding. Your agent's knowledge is not affected."
                confirmText="Yes, Reset"
            />
        </div>
    );
}
