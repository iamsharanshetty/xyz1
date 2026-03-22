"use client"

import { useEffect, useState, useRef } from "react"
import {
    Loader2, Upload, X, Bot, Sparkles, Check,
    RotateCcw, Plus, Trash2, HelpCircle, ChevronDown,
    User2, Palette, Layout, MessageCircle,
} from "lucide-react"
import { updateAgentSettings, syncAgentBrandingAction } from "@/lib/actions/agents"
import { KNOWN_GOOGLE_FONTS } from "@/lib/services/branding"
import { showError, showSuccess } from "@/lib/utils/notifications"
import { isValidHex } from "@/lib/utils/colors"
import { createClient } from "@/lib/supabase/client"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog"
import { cn } from "@/lib/utils"

type BubbleShape = 'rounded' | 'pill' | 'sharp'
type HeaderStyle = 'glassmorphism' | 'gradient' | 'flat'

// ─── Accordion Section ───────────────────────────────────────────────────────

function Section({
    icon: Icon,
    title,
    color = '#6366f1',
    children,
    defaultOpen = false,
}: {
    icon: React.FC<{ className?: string; style?: React.CSSProperties }>;
    title: string;
    color?: string;
    children: React.ReactNode;
    defaultOpen?: boolean;
}) {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <div className={cn("rounded-xl transition-all", open ? "relative z-10" : "overflow-hidden relative z-0")} style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                className={cn(
                    "w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/3 transition-colors",
                    open ? "rounded-t-xl" : "rounded-xl"
                )}
            >
                <div className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
                    <Icon className="w-3 h-3" style={{ color }} />
                </div>
                <span className="flex-1 text-[12px] font-semibold text-white/80 tracking-tight">{title}</span>
                <ChevronDown
                    className={cn("w-3.5 h-3.5 text-white/25 transition-transform duration-200 shrink-0", open && "rotate-180")}
                />
            </button>
            {open && (
                <div className="px-4 pb-4 space-y-4 border-t border-white/5">
                    <div className="pt-3">{children}</div>
                </div>
            )}
        </div>
    );
}

// ─── Row label ───────────────────────────────────────────────────────────────

function Row({ label, hint, children, right }: {
    label: string;
    hint?: string;
    children: React.ReactNode;
    right?: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between">
                <label className="text-[10px] font-semibold uppercase tracking-[0.08em] text-white/40">{label}</label>
                {right}
            </div>
            {hint && <p className="text-[9px] text-white/22 -mt-0.5">{hint}</p>}
            {children}
        </div>
    );
}

// ─── Styled input ────────────────────────────────────────────────────────────

function Field({ value, onChange, placeholder, type = 'text' }: {
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    type?: string;
}) {
    return (
        <input
            type={type}
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full h-9 rounded-lg px-3 text-[12px] text-white placeholder:text-white/20 bg-transparent outline-none transition-all"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
            onFocus={e => { e.currentTarget.style.borderColor = 'rgba(99,102,241,0.5)'; e.currentTarget.style.background = 'rgba(255,255,255,0.07)'; }}
            onBlur={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
        />
    );
}

// ─── Color picker row ─────────────────────────────────────────────────────────

function ColorRow({ label, value, onChange }: {
    label: string;
    value: string;
    onChange: (v: string) => void;
}) {
    const ref = useRef<HTMLInputElement>(null);
    const valid = isValidHex(value);
    return (
        <div className="flex items-center gap-3 h-10 rounded-lg px-3" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
            {/* Swatch */}
            <button
                type="button"
                onClick={() => ref.current?.click()}
                className="w-7 h-7 rounded-md shrink-0 ring-1 ring-white/10 hover:ring-white/30 transition-all"
                style={{ backgroundColor: valid ? value : '#6366f1' }}
            />
            <input ref={ref} type="color" className="sr-only"
                value={valid ? value : '#000000'}
                onChange={e => onChange(e.target.value.toUpperCase())}
            />
            {/* Label */}
            <span className="text-[10px] font-medium text-white/40 shrink-0 w-[60px]">{label}</span>
            {/* Hex input */}
            <span className="text-white/25 text-[11px] font-mono">#</span>
            <input
                type="text"
                value={value.replace('#', '')}
                onChange={e => {
                    const v = e.target.value.toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 6);
                    onChange(`#${v}`);
                }}
                className="flex-1 min-w-0 bg-transparent border-none outline-none font-mono text-[12px] font-semibold text-white uppercase placeholder:text-white/20"
                placeholder="6366F1"
            />
            {valid && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400/70 shrink-0" />}
        </div>
    );
}

// ─── Segment control ──────────────────────────────────────────────────────────

function Segments<T extends string>({ options, value, onChange }: {
    options: { value: T; label: string }[];
    value: T;
    onChange: (v: T) => void;
}) {
    return (
        <div className="flex gap-1 p-1 rounded-lg" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
            {options.map(o => (
                <button
                    key={o.value}
                    type="button"
                    onClick={() => onChange(o.value)}
                    className={cn(
                        "flex-1 py-1.5 rounded-md text-[10px] font-bold tracking-wide transition-all",
                        value === o.value
                            ? "bg-white/15 text-white shadow-sm"
                            : "text-white/35 hover:text-white/55 hover:bg-white/5"
                    )}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}

// ─── Main Component ───────────────────────────────────────────────────────────

interface AgentInterfacePanelProps {
    agent: any;
    onSaved?: () => void;
}

export function AgentInterfacePanel({ agent, onSaved }: AgentInterfacePanelProps) {
    const supabase = createClient();

    const [isSaving, setIsSaving] = useState(false);
    const [isUploadingLogo, setIsUploadingLogo] = useState(false);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [logoError, setLogoError] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);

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
    const [fontOpen, setFontOpen] = useState(false);

    useEffect(() => {
        const s = agent.settings || {};
        setDisplayName(s.displayName || agent.name);
        setWelcomeMessage(s.welcomeMessage || "");
        setLogoUrl(s.logoUrl || "");
        setPrimaryColor(s.primaryColor || "#6366f1");
        setSecondaryColor(s.secondaryColor || "#8b5cf6");
        setBackgroundColor(s.backgroundColor || "");
        setFontFamily(s.fontFamily || "Inter");
        setBubbleShape((s.chatBubbleShape as BubbleShape) || "rounded");
        setHeaderStyle((s.headerStyle as HeaderStyle) || "glassmorphism");
        setSuggestedQuestions(Array.isArray(s.suggestedQuestions) ? s.suggestedQuestions : []);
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
                showSuccess("Branding synced!");
            } else showError(result.error || "Failed to sync");
        } catch (e: any) { showError(e.message || "Sync failed"); }
        finally { setIsSyncing(false); }
    }

    async function handleSave() {
        setIsSaving(true);
        try {
            const result = await updateAgentSettings(agent.id, {
                displayName, welcomeMessage, logoUrl,
                primaryColor, secondaryColor, backgroundColor,
                fontFamily, chatBubbleShape: bubbleShape,
                headerStyle, suggestedQuestions,
            });
            if (result.success) { showSuccess("Settings saved"); onSaved?.(); }
            else showError(result.error || "Failed to save");
        } catch (e: any) { showError(e.message || "Failed"); }
        finally { setIsSaving(false); }
    }

    async function confirmedReset() {
        setShowResetConfirm(false);
        setIsSaving(true);
        try {
            const result = await syncAgentBrandingAction(agent.id);
            const b = result.success ? result.branding : null;
            const { formatAgentName } = await import("@/lib/utils");
            const defaults = {
                displayName: b?.title ? formatAgentName(b.title) : agent.name,
                welcomeMessage: "", logoUrl: b?.logoUrl || "",
                primaryColor: b?.primaryColor || "#6366f1",
                secondaryColor: b?.secondaryColor || "#8b5cf6",
                backgroundColor: b?.backgroundColor || "",
                fontFamily: b?.fontFamily || "Inter",
                chatBubbleShape: "rounded" as BubbleShape,
                headerStyle: "glassmorphism" as HeaderStyle,
                suggestedQuestions: [],
            };
            setDisplayName(defaults.displayName); setWelcomeMessage(""); setLogoUrl(defaults.logoUrl);
            setPrimaryColor(defaults.primaryColor); setSecondaryColor(defaults.secondaryColor);
            setBackgroundColor(defaults.backgroundColor); setFontFamily(defaults.fontFamily);
            setBubbleShape("rounded"); setHeaderStyle("glassmorphism"); setSuggestedQuestions([]);
            await updateAgentSettings(agent.id, defaults);
            showSuccess(b ? "Reset to website branding" : "Reset to defaults");
            onSaved?.();
        } catch (e: any) { showError(e.message || "Reset failed"); }
        finally { setIsSaving(false); }
    }

    async function onLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploadingLogo(true);
        try {
            const fileName = `${agent.id}/logo-${Date.now()}`;
            const { error } = await supabase.storage.from('agent-documents').upload(fileName, file);
            if (error) throw error;
            const { data: { publicUrl } } = supabase.storage.from('agent-documents').getPublicUrl(fileName);
            setLogoUrl(publicUrl);
            showSuccess("Logo uploaded");
        } catch (e: any) { showError(e.message || "Upload failed"); }
        finally { setIsUploadingLogo(false); }
    }

    const logoSrc = logoUrl || (agent?.website_url && !logoError
        ? (() => { try { return `https://www.google.com/s2/favicons?domain=${new URL(agent.website_url.startsWith('http') ? agent.website_url : `https://${agent.website_url}`).hostname}&sz=256`; } catch { return null; } })()
        : null);

    return (
        <div className="flex flex-col h-full">

            {/* ── Scrollable content ──────────────────────────────────────── */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/8">

                {/* ── Sync banner ─────────────────────────────────────────── */}
                <button
                    type="button"
                    onClick={handleSyncBranding}
                    disabled={isSyncing}
                    className="w-full flex items-center justify-center gap-2 h-8 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all hover:brightness-110 active:scale-[0.99]"
                    style={{ background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.2)', color: 'rgba(165,163,255,0.85)' }}
                >
                    {isSyncing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    {isSyncing ? 'Syncing from website…' : 'Auto-fill from website'}
                </button>

                {/* ── Identity ─────────────────────────────────────────────── */}
                <Section icon={User2} title="Identity" color="#60a5fa" defaultOpen>
                    <div className="space-y-3">
                        <Row label="Display name"
                            right={
                                <button
                                    onClick={async () => { const { formatAgentName } = await import("@/lib/utils"); setDisplayName(formatAgentName(displayName)); }}
                                    className="text-[9px] font-bold uppercase tracking-wider text-indigo-400/60 hover:text-indigo-400 transition-colors flex items-center gap-1"
                                >
                                    <Sparkles className="w-2.5 h-2.5" /> Prettify
                                </button>
                            }
                        >
                            <Field value={displayName} onChange={setDisplayName} placeholder="e.g. Alenta AI" />
                        </Row>

                        <Row label="Welcome message">
                            <Field value={welcomeMessage} onChange={setWelcomeMessage} placeholder="Hello! How can I help you?" />
                        </Row>

                        <Row label="Agent logo">
                            <div className="flex items-center gap-3">
                                {/* Logo preview */}
                                <div className="relative group/logo w-12 h-12 rounded-xl shrink-0 overflow-hidden flex items-center justify-center"
                                    style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
                                    {logoSrc
                                        ? <img src={logoSrc} alt="logo" className="w-full h-full object-cover" onError={() => setLogoError(true)} />
                                        : <Bot className="w-5 h-5 text-white/20" />}
                                    {logoUrl && (
                                        <button
                                            onClick={() => { setLogoUrl(""); setLogoError(false); }}
                                            className="absolute inset-0 bg-black/60 opacity-0 group-hover/logo:opacity-100 flex items-center justify-center transition-opacity"
                                        >
                                            <X className="w-3.5 h-3.5 text-white" />
                                        </button>
                                    )}
                                </div>
                                {/* Upload */}
                                <div className="flex-1 relative">
                                    <input type="file" accept="image/*" onChange={onLogoUpload}
                                        className="absolute inset-0 opacity-0 cursor-pointer z-10" disabled={isUploadingLogo} />
                                    <div
                                        className="flex items-center justify-center gap-2 h-12 rounded-xl text-[10px] font-medium text-white/35 hover:text-white/55 transition-colors"
                                        style={{ background: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(255,255,255,0.1)' }}
                                    >
                                        {isUploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                                        {isUploadingLogo ? 'Uploading…' : 'Upload image'}
                                    </div>
                                </div>
                            </div>
                        </Row>
                    </div>
                </Section>

                {/* ── Colors ───────────────────────────────────────────────── */}
                <Section icon={Palette} title="Colors" color="#f472b6" defaultOpen>
                    <div className="space-y-2">
                        <ColorRow label="Primary" value={primaryColor} onChange={setPrimaryColor} />
                        <ColorRow label="Accent" value={secondaryColor} onChange={setSecondaryColor} />
                        <ColorRow label="Background" value={backgroundColor || "#030406"} onChange={setBackgroundColor} />
                    </div>
                </Section>

                {/* ── Typography ────────────────────────────────────────────── */}
                <Section icon={({ className, style }) => (
                    <svg className={className} style={style} viewBox="0 0 16 16" fill="currentColor">
                        <path d="M2 3h12v2H9v8H7V5H2V3z" />
                    </svg>
                )} title="Typography" color="#a78bfa">
                    <Row label="Font family">
                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => setFontOpen(o => !o)}
                                className="w-full flex items-center justify-between h-9 rounded-lg px-3 text-[12px] text-white/80 transition-all"
                                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
                            >
                                <span>{fontFamily}</span>
                                <ChevronDown className={cn("w-3.5 h-3.5 text-white/30 transition-transform", fontOpen && "rotate-180")} />
                            </button>
                            {fontOpen && (
                                <div className="absolute z-50 top-full mt-1 left-0 right-0 rounded-xl overflow-hidden shadow-2xl"
                                    style={{ background: '#1a1b28', border: '1px solid rgba(255,255,255,0.1)', maxHeight: 200, overflowY: 'auto' }}>
                                    {KNOWN_GOOGLE_FONTS.map(font => (
                                        <button
                                            key={font}
                                            type="button"
                                            onClick={() => { setFontFamily(font); setFontOpen(false); }}
                                            className={cn(
                                                "w-full px-3 py-2 text-left text-[11px] transition-colors",
                                                font === fontFamily ? "bg-indigo-500/20 text-indigo-300" : "text-white/60 hover:bg-white/5 hover:text-white/80"
                                            )}
                                        >
                                            {font}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </Row>
                </Section>

                {/* ── Layout ───────────────────────────────────────────────── */}
                <Section icon={Layout} title="Layout" color="#34d399">
                    <div className="space-y-4">
                        <Row label="Chat bubble shape">
                            <Segments
                                options={[
                                    { value: 'rounded' as BubbleShape, label: 'Round' },
                                    { value: 'pill' as BubbleShape, label: 'Pill' },
                                    { value: 'sharp' as BubbleShape, label: 'Sharp' },
                                ]}
                                value={bubbleShape}
                                onChange={setBubbleShape}
                            />
                        </Row>
                        <Row label="Header style">
                            <div className="grid grid-cols-3 gap-2">
                                {([
                                    { value: 'glassmorphism' as HeaderStyle, label: 'Glass' },
                                    { value: 'gradient' as HeaderStyle, label: 'Gradient' },
                                    { value: 'flat' as HeaderStyle, label: 'Flat' },
                                ]).map(o => (
                                    <button
                                        key={o.value}
                                        type="button"
                                        onClick={() => setHeaderStyle(o.value)}
                                        className={cn(
                                            "relative flex flex-col items-center gap-2 py-3 rounded-lg border text-[9px] font-bold uppercase tracking-wider transition-all",
                                            headerStyle === o.value
                                                ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-300"
                                                : "border-white/7 bg-white/3 text-white/30 hover:bg-white/5 hover:text-white/50"
                                        )}
                                    >
                                        {/* Mini preview */}
                                        <div className="w-8 h-4 rounded-md" style={{
                                            background: o.value === 'gradient'
                                                ? 'linear-gradient(135deg,#6366f1,#8b5cf6)'
                                                : o.value === 'glassmorphism'
                                                    ? 'rgba(255,255,255,0.1)'
                                                    : 'rgba(99,102,241,0.5)',
                                            border: '1px solid rgba(255,255,255,0.15)',
                                        }} />
                                        {o.label}
                                        {headerStyle === o.value && (
                                            <div className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-indigo-500 flex items-center justify-center">
                                                <Check className="w-1.5 h-1.5 text-white" />
                                            </div>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </Row>
                    </div>
                </Section>

                {/* ── Suggested Qs ─────────────────────────────────────────── */}
                <Section icon={MessageCircle} title="Suggested Questions" color="#fb923c">
                    <div className="space-y-3">
                        <div className="flex gap-2">
                            <input
                                value={newQuestion}
                                onChange={e => setNewQuestion(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && (() => {
                                    const q = newQuestion.trim();
                                    if (q && suggestedQuestions.length < 5) { setSuggestedQuestions([...suggestedQuestions, q]); setNewQuestion(""); }
                                })()}
                                placeholder="Type a starter question…"
                                className="flex-1 h-9 rounded-lg px-3 text-[11px] text-white placeholder:text-white/20 outline-none transition-all"
                                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
                            />
                            <button
                                type="button"
                                disabled={suggestedQuestions.length >= 5 || !newQuestion.trim()}
                                onClick={() => {
                                    const q = newQuestion.trim();
                                    if (q && suggestedQuestions.length < 5) { setSuggestedQuestions([...suggestedQuestions, q]); setNewQuestion(""); }
                                }}
                                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all disabled:opacity-30 hover:brightness-110"
                                style={{ background: 'rgba(99,102,241,0.2)', border: '1px solid rgba(99,102,241,0.3)' }}
                            >
                                <Plus className="w-4 h-4 text-indigo-400" />
                            </button>
                        </div>

                        <div className="text-[9px] text-white/25 flex justify-between">
                            <span>{suggestedQuestions.length}/5 questions</span>
                            {suggestedQuestions.length > 0 && (
                                <button onClick={() => setSuggestedQuestions([])} className="text-red-400/50 hover:text-red-400 transition-colors">Clear all</button>
                            )}
                        </div>

                        {suggestedQuestions.length === 0 ? (
                            <div className="flex flex-col items-center gap-1.5 py-5 rounded-lg" style={{ border: '1px dashed rgba(255,255,255,0.06)' }}>
                                <HelpCircle className="w-4 h-4 text-white/10" />
                                <p className="text-[10px] text-white/20">No questions yet</p>
                            </div>
                        ) : (
                            <div className="space-y-1">
                                {suggestedQuestions.map((q, i) => (
                                    <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg group/q transition-all"
                                        style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                                        <span className="flex-1 min-w-0 text-[11px] text-white/60 truncate">{q}</span>
                                        <button onClick={() => setSuggestedQuestions(suggestedQuestions.filter((_, j) => j !== i))}
                                            className="w-5 h-5 rounded flex items-center justify-center text-white/15 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover/q:opacity-100 transition-all shrink-0">
                                            <X className="w-3 h-3" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </Section>
            </div>

            {/* ── Footer ──────────────────────────────────────────────────── */}
            <div className="shrink-0 flex gap-2 pt-3 mt-2" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                <button
                    type="button"
                    onClick={() => setShowResetConfirm(true)}
                    disabled={isSaving}
                    className="flex items-center gap-1.5 h-9 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wider text-white/30 hover:text-red-400 hover:bg-red-500/8 transition-all"
                >
                    <RotateCcw className="w-3 h-3" /> Reset
                </button>
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="flex-1 flex items-center justify-center gap-2 h-9 rounded-lg text-[11px] font-bold uppercase tracking-widest transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60 text-white"
                    style={{ background: 'linear-gradient(135deg,#6366f1 0%,#8b5cf6 100%)', boxShadow: '0 4px 20px -4px rgba(99,102,241,0.5)' }}
                >
                    {isSaving ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…</> : <><Check className="w-3.5 h-3.5" /> Apply Settings</>}
                </button>
            </div>

            <ConfirmDialog
                isOpen={showResetConfirm}
                onClose={() => setShowResetConfirm(false)}
                onConfirm={confirmedReset}
                title="Reset Interface Settings?"
                description="This will restore the default theme. Your agent's knowledge is not affected."
                confirmText="Yes, Reset"
            />
        </div>
    );
}
