"use client"

import { useEffect, useState, useRef } from "react"
import { useRouter } from "next/navigation"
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
    Sparkles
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
        <div className="space-y-4 group">
            <div className="flex items-center justify-between px-1">
                <div className="space-y-0.5">
                    <Label className="text-[13px] font-semibold tracking-tight text-foreground transition-colors">
                        {label}
                    </Label>
                    {description && <p className="text-[11px] text-muted-foreground/60 font-medium">{description}</p>}
                </div>
                {isValidHex(value) && (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/5 border border-primary/10">
                        <div className="w-1 h-1 rounded-full bg-primary" />
                        <span className="text-[10px] font-bold text-primary/80 uppercase tracking-wider">Verified</span>
                    </div>
                )}
            </div>

            <div className="relative flex items-center h-14 bg-background border border-border/60 focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/5 rounded-2xl transition-all duration-300 shadow-sm">
                {/* Visual Swatch & Picker Trigger */}
                <div
                    className="ml-4 w-7 h-7 rounded-lg shadow-inner cursor-pointer hover:brightness-110 active:scale-95 transition-all ring-1 ring-black/5"
                    style={{ backgroundColor: value }}
                    onClick={() => colorInputRef.current?.click()}
                />

                {/* Hidden Native Picker */}
                <input
                    ref={colorInputRef}
                    type="color"
                    className="absolute opacity-0 w-0 h-0 pointer-events-none"
                    value={isValidHex(value) ? value : '#000000'}
                    onChange={(e) => onChange(e.target.value.toUpperCase())}
                />

                <div className="ml-4 flex items-center gap-1.5">
                    <span className="text-muted-foreground/30 font-medium text-lg select-none">#</span>
                    <input
                        type="text"
                        className="w-24 bg-transparent border-none focus:ring-0 p-0 font-sans text-[15px] font-bold tracking-tight uppercase placeholder:text-muted-foreground/20"
                        value={value.replace('#', '')}
                        onChange={(e) => {
                            const v = e.target.value.toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 6);
                            onChange(`#${v}`);
                        }}
                        placeholder="FFFFFF"
                    />
                </div>

                <div className="flex-1" />

                <div className="pr-5 pointer-events-none opacity-20 group-focus-within:opacity-60 transition-opacity">
                    <Palette className="w-4 h-4 text-primary" />
                </div>
            </div>
        </div>
    );
}

export function AgentInterface({ agent }: { agent: any }) {
    const router = useRouter();
    const supabase = createClient();

    const [isSaving, setIsSaving] = useState(false);
    const [isUploadingLogo, setIsUploadingLogo] = useState(false);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [logoError, setLogoError] = useState(false);

    // Form Stats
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
    const [isSyncing, setIsSyncing] = useState(false);

    // Sync state with props when agent changes (e.g. after router.refresh())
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
    }, [agent.id, agent.updated_at]); // Trigger sync on ID change or update timestamp

    // Preview Scaling Logic
    const previewContainerRef = useRef<HTMLDivElement>(null);
    const [scaleFactor, setScaleFactor] = useState(1);
    const [iframeUrl, setIframeUrl] = useState("");
    const [containerHeight, setContainerHeight] = useState(0);
    const [isPreviewLoading, setIsPreviewLoading] = useState(true);

    useEffect(() => {
        const params = new URLSearchParams();
        params.set('preview', 'true');
        params.set('streaming', 'true');
        params.set('name', displayName);
        params.set('welcome', welcomeMessage);
        params.set('logo', logoUrl);
        params.set('primary', primaryColor);
        params.set('secondary', secondaryColor);
        params.set('bg', backgroundColor);
        params.set('font', fontFamily);
        params.set('shape', bubbleShape);
        params.set('header', headerStyle);
        params.set('questions', suggestedQuestions.join('||'));

        const newUrl = `/agent-preview/${agent.id}?${params.toString()}`;
        if (newUrl !== iframeUrl) {
            setIframeUrl(newUrl);
            setIsPreviewLoading(true);
        }
    }, [agent.id, displayName, welcomeMessage, logoUrl, primaryColor, secondaryColor, backgroundColor, fontFamily, bubbleShape, headerStyle, suggestedQuestions]);

    useEffect(() => {
        const updateScale = () => {
            if (previewContainerRef.current) {
                const containerWidth = previewContainerRef.current.offsetWidth;
                const scale = containerWidth / 1280;
                setScaleFactor(scale);
                // Undersize by 20px to definitively crop any bottom rendering artifacts
                setContainerHeight(Math.floor(720 * scale) - 20);
            }
        };

        const observer = new ResizeObserver(updateScale);
        if (previewContainerRef.current) observer.observe(previewContainerRef.current);

        updateScale();
        return () => observer.disconnect();
    }, []);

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

                // Prettify name if possible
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
                router.refresh();
            } else {
                showError(result.error || "Failed to save settings");
            }
        } catch (error: any) {
            showError(error.message || "Failed to save settings");
        } finally {
            setIsSaving(false);
        }
    }

    function handleReset() {
        setShowResetConfirm(true);
    }

    async function confirmedReset() {
        setShowResetConfirm(false);
        setIsSaving(true);

        try {
            const result = await syncAgentBrandingAction(agent.id);
            const b = result.success ? result.branding : null;

            const { formatAgentName } = await import("@/lib/utils");

            // Update local state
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
            router.refresh();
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
        <div className="flex flex-col gap-8 md:gap-12 pb-12 md:pb-24 font-['Helvetica_Neue',Helvetica,Arial,sans-serif]">
            {/* ── Top Section: Landscape Live Replica ────────────────────── */}
            <div className="space-y-4 md:space-y-6">
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 px-2">
                    <div className="space-y-1">
                        <h3 className="text-xl md:text-3xl font-black tracking-tight">
                            LIVE PREVIEW
                        </h3>
                        <p className="text-sm text-muted-foreground font-medium">
                            An exact live replica of the agent interface.
                        </p>
                    </div>
                    <div className="bg-primary/10 border border-primary/30 px-3 md:px-4 py-1.5 md:py-2 rounded-2xl flex items-center gap-2 md:gap-3">
                        <div className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-full bg-green-500 animate-pulse shadow-[0_0_12px_rgba(34,197,94,0.6)]" />
                        <span className="text-xs font-black uppercase tracking-tighter text-primary">Live Sync Active</span>
                    </div>
                </div>

                <div className="group relative">
                    {/* Device-like frame */}
                    <div className="absolute -inset-2 bg-gradient-to-b from-border/50 to-transparent rounded-[48px] blur-sm opacity-50 group-hover:opacity-100 transition-opacity" />
                    <div
                        ref={previewContainerRef}
                        className="relative rounded-[32px] overflow-hidden shadow-[0_40px_120px_rgba(0,0,0,0.8)] bg-slate-950 w-full flex items-center justify-center"
                        style={{ height: containerHeight > 0 ? containerHeight : 'auto' }}
                    >
                        {isPreviewLoading && (
                            <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md transition-all duration-500">
                                <div className="flex flex-col items-center gap-4">
                                    <div className="relative">
                                        <Loader2 className="w-12 h-12 text-primary animate-spin" />
                                        <div className="absolute inset-0 blur-xl bg-primary/20 animate-pulse" />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary/60 animate-pulse">Syncing Interface...</span>
                                </div>
                            </div>
                        )}

                        <iframe
                            src={iframeUrl || undefined}
                            onLoad={() => setIsPreviewLoading(false)}
                            style={{
                                width: 1280,
                                height: 720,
                                transform: `scale(${scaleFactor})`,
                                transformOrigin: '0 0',
                                border: 'none',
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                pointerEvents: 'none',
                                overflow: 'hidden',
                                display: 'block',
                                background: 'transparent'
                            }}
                            title="Desktop Preview"
                            className={cn(
                                "bg-transparent block transition-opacity duration-700",
                                isPreviewLoading ? "opacity-0" : "opacity-100"
                            )}
                        />

                    </div>
                </div>
            </div>

            {/* ── Middle Section: Two-Column Form Layout ────────────────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">

                {/* Left Column: Identity & Branding */}
                <div className="space-y-8">

                    {/* Identity Card */}
                    <Card className="border-border/40 bg-background/50 backdrop-blur-sm">
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <CardTitle className="text-lg flex items-center gap-2">
                                        <MessageSquare className="w-5 h-5 text-blue-400" />
                                        Agent Identity
                                    </CardTitle>
                                    <CardDescription>Configure how your agent presents itself.</CardDescription>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="rounded-xl gap-2 text-muted-foreground hover:text-primary transition-colors"
                                    onClick={handleSyncBranding}
                                    disabled={isSyncing}
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span className="text-[11px] font-bold uppercase tracking-tight">Auto-Fill</span>
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="space-y-2">
                                <Label htmlFor="display-name" className="flex items-center justify-between px-1">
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
                                    id="display-name"
                                    value={displayName}
                                    onChange={(e) => setDisplayName(e.target.value)}
                                    placeholder="e.g. Alenta AI Support"
                                    className="rounded-xl border-border/40 bg-background"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="welcome-msg">Welcome Message</Label>
                                <Input
                                    id="welcome-msg"
                                    value={welcomeMessage}
                                    onChange={(e) => setWelcomeMessage(e.target.value)}
                                    placeholder="e.g. Hello! How can I help you today?"
                                    className="rounded-xl border-border/40 bg-background"
                                />
                            </div>

                            <div className="space-y-4">
                                <Label>Agent Logo</Label>
                                <div className="flex items-center gap-6 p-6 rounded-2xl border border-dashed border-border/60 bg-muted/20">
                                    <div className="relative group/logo">
                                        <div className="w-20 h-20 rounded-2xl bg-background border border-border/40 flex items-center justify-center overflow-hidden shadow-xl transition-transform group-hover/logo:scale-105">
                                            {(() => {
                                                const fallbackUrl = agent?.website_url && !logoError
                                                    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(agent.website_url.startsWith('http') ? agent.website_url : `https://${agent.website_url}`).hostname)}&sz=256`
                                                    : null;
                                                const displayUrl = logoUrl || fallbackUrl;

                                                if (displayUrl) {
                                                    return (
                                                        <img
                                                            src={displayUrl}
                                                            alt="Logo"
                                                            className="w-full h-full object-cover"
                                                            onError={() => setLogoError(true)}
                                                        />
                                                    );
                                                }
                                                return <Bot className="w-8 h-8 text-muted-foreground/40" />;
                                            })()}
                                        </div>
                                        {logoUrl && (
                                            <button
                                                onClick={() => {
                                                    setLogoUrl("");
                                                    setLogoError(false); // reset error state when explicitly clearing
                                                }}
                                                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-destructive text-destructive-foreground shadow-lg flex items-center justify-center opacity-0 group-hover/logo:opacity-100 transition-opacity"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex-1 space-y-3">
                                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                                            Upload your brand logo. It will appear in the chat header and as the agent's avatar.
                                        </p>
                                        <div className="relative">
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
                                                className="rounded-xl gap-2 w-full border-primary/20 hover:border-primary/40"
                                                disabled={isUploadingLogo}
                                            >
                                                {isUploadingLogo ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <Upload className="w-4 h-4" />
                                                )}
                                                {isUploadingLogo ? "Uploading..." : "Change Logo"}
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Behavior Card */}
                    <Card className="border-border/40 bg-background/50 backdrop-blur-sm">
                        <CardHeader>
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Wand2 className="w-5 h-5 text-purple-400" />
                                Suggested Questions
                            </CardTitle>
                            <CardDescription>Questions shown to users to start the conversation.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="flex gap-2">
                                <Input
                                    value={newQuestion}
                                    onChange={(e) => setNewQuestion(e.target.value)}
                                    placeholder="Add a suggested question..."
                                    onKeyDown={(e) => e.key === 'Enter' && addQuestion()}
                                    className="rounded-xl border-border/40 bg-background"
                                />
                                <Button
                                    onClick={addQuestion}
                                    disabled={suggestedQuestions.length >= 5}
                                    variant="secondary"
                                    className="rounded-xl px-4"
                                >
                                    <Plus className="w-4 h-4" />
                                </Button>
                            </div>

                            <div className="space-y-2">
                                {suggestedQuestions.map((q, i) => (
                                    <div key={i} className="flex items-center justify-between p-3 rounded-xl border border-border/40 bg-background group/item hover:border-primary/30 transition-colors">
                                        <span className="text-sm font-medium">{q}</span>
                                        <button
                                            onClick={() => removeQuestion(i)}
                                            className="text-muted-foreground/40 hover:text-destructive transition-colors"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                                {suggestedQuestions.length === 0 && (
                                    <div className="text-center py-8 rounded-2xl border border-dashed border-border/40 bg-muted/5">
                                        <HelpCircle className="w-8 h-8 text-muted-foreground/20 mx-auto mb-2" />
                                        <p className="text-[12px] text-muted-foreground">No suggested questions added yet.</p>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Right Column: Visual Theme */}
                <div className="space-y-8">
                    <Card className="border-border/40 bg-background/50 backdrop-blur-sm">
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <CardTitle className="text-lg flex items-center gap-2">
                                        <Palette className="w-5 h-5 text-pink-400" />
                                        Visual Theme
                                    </CardTitle>
                                    <CardDescription>Customize the appearance of your agent's interface.</CardDescription>
                                </div>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="rounded-xl gap-2 border-primary/20 hover:border-primary/40 text-primary"
                                    onClick={handleSyncBranding}
                                    disabled={isSyncing}
                                >
                                    {isSyncing ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <Wand2 className="w-3.5 h-3.5" />
                                    )}
                                    Sync from Website
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-10">
                            {/* Color Inputs */}
                            <div className="grid grid-cols-1 gap-8">
                                <ColorField
                                    label="Primary Color"
                                    description="Used for main buttons, bubbles and gradients."
                                    value={primaryColor}
                                    onChange={setPrimaryColor}
                                />
                                <ColorField
                                    label="Secondary Accent"
                                    description="Used for subtle highlights and hover states."
                                    value={secondaryColor}
                                    onChange={setSecondaryColor}
                                />
                                <ColorField
                                    label="Interface Background"
                                    description="Base background for the chat page."
                                    value={backgroundColor || "#030406"}
                                    onChange={setBackgroundColor}
                                />
                            </div>

                            <hr className="border-border/40" />

                            {/* Style Selectors */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-4">
                                    <Label className="text-[13px] font-semibold tracking-tight">Typography</Label>
                                    <Select value={fontFamily} onValueChange={setFontFamily}>
                                        <SelectTrigger className="rounded-xl h-12 bg-background border-border/40">
                                            <div className="flex items-center gap-3">
                                                <Type className="w-4 h-4 text-muted-foreground" />
                                                <SelectValue />
                                            </div>
                                        </SelectTrigger>
                                        <SelectContent>
                                            <div className="max-h-[300px] overflow-y-auto">
                                                {KNOWN_GOOGLE_FONTS.map(font => (
                                                    <SelectItem key={font} value={font}>{font}</SelectItem>
                                                ))}
                                            </div>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-4">
                                    <Label className="text-[13px] font-semibold tracking-tight">Bubble Shape</Label>
                                    <div className="flex p-1 bg-muted/30 rounded-xl">
                                        {(['rounded', 'pill', 'sharp'] as BubbleShape[]).map((shape) => (
                                            <button
                                                key={shape}
                                                onClick={() => setBubbleShape(shape)}
                                                className={cn(
                                                    "flex-1 py-2 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-all",
                                                    bubbleShape === shape ? "bg-background text-primary shadow-sm" : "text-muted-foreground/60 hover:text-muted-foreground"
                                                )}
                                            >
                                                {shape}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-4 md:col-span-2">
                                    <Label className="text-[13px] font-semibold tracking-tight">Header Style</Label>
                                    <div className="grid grid-cols-3 gap-3">
                                        {(['glassmorphism', 'gradient', 'flat'] as HeaderStyle[]).map((style) => (
                                            <button
                                                key={style}
                                                onClick={() => setHeaderStyle(style)}
                                                className={cn(
                                                    "px-4 py-3 rounded-2xl border text-[11px] font-bold uppercase tracking-widest transition-all",
                                                    headerStyle === style
                                                        ? "bg-primary/10 border-primary text-primary shadow-[0_0_20px_rgba(99,102,241,0.2)]"
                                                        : "bg-background border-border/40 text-muted-foreground/60 hover:border-border"
                                                )}
                                            >
                                                {style}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* ── Action Buttons ────────────────────────────────────────────── */}
            <div className="mt-6 md:mt-12 pt-6 md:pt-8 border-t border-border/40 flex flex-col sm:flex-row items-center justify-center gap-4 md:gap-6">
                <Button
                    variant="ghost"
                    onClick={handleReset}
                    className="rounded-2xl text-muted-foreground hover:text-destructive hover:bg-destructive/5 gap-2 font-bold uppercase tracking-wider text-[11px]"
                    disabled={isSaving}
                >
                    <RotateCcw className="w-4 h-4" />
                    Reset
                </Button>

                <Button
                    variant="default"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="rounded-2xl px-12 h-14 text-sm font-black uppercase tracking-[0.2em] shadow-2xl shadow-primary/20 hover:scale-105 active:scale-95 transition-all w-full sm:w-auto min-w-[240px]"
                    style={{
                        background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                        boxShadow: '0 10px 40px -10px rgba(99, 102, 241, 0.5)'
                    }}
                >
                    {isSaving ? (
                        <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Applying...
                        </>
                    ) : (
                        "Apply Settings"
                    )}
                </Button>
            </div>

            <ConfirmDialog
                isOpen={showResetConfirm}
                onClose={() => setShowResetConfirm(false)}
                onConfirm={confirmedReset}
                title="Reset Interface Settings?"
                description="This will restore the default theme, colors, and branding. Your core agent knowledge will not be affected. This action cannot be undone."
                confirmText="Yes, Reset to Default"
            />
        </div>
    );
}
