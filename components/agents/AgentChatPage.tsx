"use client"

import { useEffect, useState, useRef } from "react"
import { useChat } from "@ai-sdk/react"

import ReactMarkdown from "react-markdown"
import {
    PromptInput,
    PromptInputTextarea,
    PromptInputActions,
    PromptInputAction
} from "@/components/ui/PromptInput"
import { NeonButton } from "@/components/ui/NeonButton"
import { Button } from "@/components/ui/Button"
import { ArrowLeft, Globe, Bot, Sparkles, Send, ShieldCheck, Heart, LayoutGrid, Palette, BookOpen, BarChart3, Settings2, Rocket, Code, Copy, Check, MessageSquare } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { cn, decodeHTMLEntities, formatAgentName } from "@/lib/utils"
import { logger } from "@/lib/utils/logger"
import { useTheme } from "next-themes"
import { ThemeToggle } from "@/components/ThemeToggle"
import { TextLoop } from "@/components/ui/TextLoop"
import Link from "next/link"
import { useSearchParams, useRouter } from "next/navigation"
import { Suspense } from "react"
import { ErrorBoundary } from "@/components/ui/ErrorBoundary"
import { generateTheme, hexWithAlpha, darkenHex, hexToHsl, getContrastColor } from "@/lib/utils/colors"
import { sanitizeCssValue } from "@/lib/utils/validation"
import { AnimatedGridPattern } from "@/components/ui/animated-grid-pattern"
import { SCRIPT_FONTS } from "@/lib/services/branding"
import { Modal } from "@/components/ui/Modal"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card"

type BubbleShape = 'rounded' | 'pill' | 'sharp'
type HeaderStyle = 'glassmorphism' | 'gradient' | 'flat'

interface AgentChatPageProps {
    agentId: string
    agentName: string
    agentUrl?: string
    backHref: string
    // Branding options
    initialLogoUrl?: string
    initialPrimaryColor?: string
    initialSecondaryColor?: string
    initialBackgroundColor?: string
    welcomeMessage?: string
    fontFamily?: string
    chatBubbleShape?: BubbleShape
    headerStyle?: HeaderStyle
    suggestedQuestions?: string[]
    isPreview?: boolean
    status?: string
}

const BUBBLE_RADIUS: Record<BubbleShape, string> = {
    rounded: 'rounded-3xl',
    pill: 'rounded-full',
    sharp: 'rounded-sm',
}

/** Load a Google Font by name dynamically */
function GoogleFontLoader({ font }: { font: string }) {
    const fonts = ["Inter", "Playfair Display", "Lora"];
    if (font && !fonts.includes(font)) fonts.push(font);

    const importString = fonts
        .map(f => `family=${encodeURIComponent(f)}:wght@300;400;500;600;700;800;900`)
        .join('&');

    return (
        <style>{`@import url('https://fonts.googleapis.com/css2?${importString}&display=swap');`}</style>
    )
}

/** Premium Noise Texture */
function TextureOverlay() {
    return (
        <div className="absolute inset-0 pointer-events-none opacity-[0.012] mix-blend-overlay z-[2] select-none scale-[2] hidden md:block">
            <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
                <filter id="noiseFilter">
                    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="4" stitchTiles="stitch" />
                </filter>
                <rect width="100%" height="100%" filter="url(#noiseFilter)" />
            </svg>
        </div>
    )
}

export function AgentChatPage(props: AgentChatPageProps) {
    return (
        <ErrorBoundary label="Chat Widget">
            <Suspense fallback={<div className="h-full w-full bg-slate-950 animate-pulse" />}>
                <AgentChatContent {...props} />
            </Suspense>
        </ErrorBoundary>
    )
}

function AgentChatContent({
    agentId,
    agentName: propAgentName,
    agentUrl,
    backHref,
    initialLogoUrl: propLogoUrl,
    initialPrimaryColor: propPrimaryColor,
    initialSecondaryColor: propSecondaryColor,
    initialBackgroundColor: propBgColor,
    welcomeMessage: propWelcome,
    fontFamily: propFont,
    chatBubbleShape: propShape = 'rounded',
    headerStyle: propHeader = 'glassmorphism',
    suggestedQuestions: propQuestions = [],
    isPreview: propPreview = false,
    status,
}: AgentChatPageProps) {
    const searchParams = useSearchParams()
    const router = useRouter()
    const { theme: currentTheme } = useTheme()

    // ── Live Streaming Overrides ──
    const agentName = decodeHTMLEntities(searchParams.get('name') || propAgentName)
    const _welcomeMessage = decodeHTMLEntities(searchParams.get('welcome') || propWelcome)
    const overLogo = searchParams.get('logo') || propLogoUrl
    const overPrimary = searchParams.get('primary') || propPrimaryColor
    const overSecondary = searchParams.get('secondary') || propSecondaryColor
    const overBg = searchParams.get('bg') || propBgColor
    const overFont = searchParams.get('font') || propFont
    const overShape = (searchParams.get('shape') as BubbleShape) || propShape
    const overHeader = (searchParams.get('header') as HeaderStyle) || propHeader
    const overQuestions = searchParams.get('questions')
        ? searchParams.get('questions')!.split('||').filter(Boolean)
        : propQuestions
    const isPreview = searchParams.get('preview') === 'true' || propPreview

    // ── Pre-fetch dashboard to make back button instant ──
    useEffect(() => {
        if (backHref) {
            router.prefetch(backHref);
        }
    }, [backHref, router]);

    // ── Branding state ──
    const [logoUrl, setLogoUrl] = useState(overLogo || "")
    const [primaryColor, setPrimaryColor] = useState(overPrimary || "")
    const [secondaryColor, setSecondaryColor] = useState(overSecondary || "")
    const [bgColor, setBgColor] = useState(overBg || "")
    const [fontFamily, setFontFamily] = useState(overFont || "")
    const [faviconError, setFaviconError] = useState(false)
    const [isIntegrationModalOpen, setIsIntegrationModalOpen] = useState(false)
    const [isCopied, setIsCopied] = useState(false)

    // Anonymous User Limitation State
    const [isAnonymousUser, setIsAnonymousUser] = useState(false)
    const [anonymousMessageCount, setAnonymousMessageCount] = useState(0)

    useEffect(() => {
        const checkUser = async () => {
            try {
                const { createClient } = await import('@/lib/supabase/client')
                const supabase = createClient()
                const { data: { user } } = await supabase.auth.getUser()

                if (user?.is_anonymous) {
                    setIsAnonymousUser(true)
                    // Load counter from local storage with error handling
                    try {
                        const count = parseInt(localStorage.getItem(`anon_msg_count_${agentId}`) || '0', 10)
                        setAnonymousMessageCount(count)
                    } catch (e) {
                        logger.warn("[Storage] localStorage access failed (possibly incognito mode)", { error: e });
                    }
                }
            } catch (e) {
                logger.error("Failed to check user authentication status", { error: e });
            }
        }
        checkUser()
    }, [agentId])

    // In preview/streaming mode, sync state with changes
    useEffect(() => {
        if (isPreview || searchParams.get('streaming') === 'true') {
            setLogoUrl(overLogo || "")
            setPrimaryColor(overPrimary || "")
            setSecondaryColor(overSecondary || "")
            setBgColor(overBg || "")
            setFontFamily(overFont || "")
            setFaviconError(false) // Reset error when streaming new logo
        }
    }, [isPreview, overLogo, overPrimary, overSecondary, overBg, overFont, searchParams])

    const chatBubbleShape = isPreview ? overShape : overShape
    const _headerStyle = isPreview ? overHeader : overHeader
    const suggestedQuestions = isPreview ? overQuestions : overQuestions

    // Auto-fetch branding
    useEffect(() => {
        const isDefaultColor = primaryColor === '#6366f1' || primaryColor === '#50518b'
        const needsLogo = !logoUrl.trim()
        const needsColor = !primaryColor.trim() || isDefaultColor
        if (!agentUrl || (!needsLogo && !needsColor)) return

        let cancelled = false
        fetch(`/api/branding?url=${encodeURIComponent(agentUrl)}`)
            .then(r => r.ok ? r.json() : {})
            .then((data: any) => {
                if (cancelled) return
                if (needsLogo && data.logoUrl) setLogoUrl(data.logoUrl)
                if (data.primaryColor && (needsColor || needsLogo)) setPrimaryColor(data.primaryColor)
                if (!secondaryColor && data.secondaryColor) setSecondaryColor(data.secondaryColor)
                if (!bgColor && data.backgroundColor) setBgColor(data.backgroundColor)
                if (!fontFamily && data.fontFamily) setFontFamily(data.fontFamily)
            })
            .catch(() => { })
        return () => { cancelled = true }
    }, [agentUrl])

    // Detect if the website's own background is a light color (e.g. beige, cream, white)
    const isLightBg = (() => {
        if (!bgColor) return false;
        try {
            const [, , l] = hexToHsl(bgColor);
            return l > 60;
        } catch { return false; }
    })();

    const theme = generateTheme(primaryColor || '#6366f1', {
        // Light mode toggle — always use white bg + dark text
        ...(currentTheme === 'light' ? {
            backgroundColor: '#ffffff',
            surfaceColor: '#f8fafc',
            textColor: '#0f172a',
            mutedTextColor: '#64748b',
            glassColor: 'rgba(255,255,255,0.8)',
            borderColor: 'rgba(0,0,0,0.1)',
        } : {
            // Apply the website's actual background color (works for both light AND dark sites)
            ...(bgColor ? { backgroundColor: bgColor } : {}),
            // If the website has a light background (beige/cream/white), adapt text + surfaces for readability
            ...(bgColor && isLightBg ? {
                textColor: '#1a1a1a',
                mutedTextColor: 'rgba(0,0,0,0.5)',
                surfaceColor: darkenHex(bgColor, 5),
                glassColor: hexWithAlpha(bgColor, 0.85),
                borderColor: 'rgba(0,0,0,0.1)',
            } : {}),
        }),
        ...(secondaryColor ? { secondaryColor } : {}),
    })

    const isEffectivelyLight = currentTheme === 'light' || (currentTheme === 'dark' && bgColor && isLightBg);

    const finalLogo = (() => {
        if (logoUrl && !faviconError) return logoUrl
        if (agentUrl) {
            try {
                const host = agentUrl.startsWith('http') ? new URL(agentUrl).hostname : agentUrl.split('/')[0]
                return `https://www.google.com/s2/favicons?domain=${host}&sz=128`
            } catch { return null }
        }
        return null
    })()

    const { messages, input, setInput, append, isLoading } = useChat({
        api: "/api/v2/chat",
        body: { agentId },
    })

    const messagesEndRef = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (messages.length > 0) {
            messagesEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" })
        }
    }, [messages, isLoading])

    const handleSubmit = async (text?: string) => {
        const content = (text ?? input).trim()
        if (!content || isLoading) return

        if (isAnonymousUser) {
            if (anonymousMessageCount >= 5) {
                return;
            }
            const newCount = anonymousMessageCount + 1;
            setAnonymousMessageCount(newCount);
            // Save counter to local storage with error handling
            try {
                localStorage.setItem(`anon_msg_count_${agentId}`, newCount.toString());
            } catch (e) {
                logger.warn("[Storage] localStorage write failed", { error: e });
            }
        }

        append({ role: "user", content })
        setInput("")
    }

    const limitReached = isAnonymousUser && anonymousMessageCount >= 5;

    const bubbleRadius = BUBBLE_RADIUS[chatBubbleShape]

    const isScriptFont = fontFamily ? SCRIPT_FONTS.some(f => f.toLowerCase() === fontFamily.toLowerCase()) : false
    const baseFontFamily = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif"
    const brandFontFamily = fontFamily ? `'${fontFamily}', ${baseFontFamily}` : baseFontFamily

    // Primary font decision for all body text / input / messages
    const bodyFontFamily = isScriptFont ? baseFontFamily : brandFontFamily

    // For script fonts, we use a beautiful Serif for the "Welcome to" part to avoid the blobby look
    const headingBaseFontFamily = isScriptFont ? "'Playfair Display', 'Lora', serif" : bodyFontFamily
    const formattedName = formatAgentName(agentName)

    const isIntegrated = status === 'active' || status === 'running'

    const origin = typeof window !== "undefined" ? window.location.origin : "https://alenta.ai";
    const embedCode = `<!-- Alenta AI Agent Embed -->
<script
  src="${origin}/widget.js"
  data-agent-id="${agentId}"
  data-primary-color="${primaryColor || '#8C36D1'}"
  defer
></script>`;

    const copyToClipboard = () => {
        navigator.clipboard.writeText(embedCode);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
    };

    return (
        <div
            className={cn("flex flex-col h-full relative overflow-hidden", isPreview ? "rounded-none shadow-none" : "shadow-none")}
            style={{
                fontFamily: bodyFontFamily,
                backgroundColor: theme.backgroundColor || '#030406',
            }}
        >
            <div className="absolute inset-0 z-0 pointer-events-none" style={{ color: theme.primaryColor }}>
                <AnimatedGridPattern
                    numSquares={45}
                    maxOpacity={currentTheme === 'light' ? 0.08 : 0.25}
                    duration={3.5}
                    repeatDelay={0.5}
                    className={cn(
                        "[mask-image:radial-gradient(1000px_circle_at_center,white,transparent)]",
                        "inset-x-0 inset-y-[-30%] h-[200%] skew-y-12 opacity-50",
                    )}
                />
            </div>

            {/* Atmospheric Brand DNA Layer - Deep depth and brand warmth */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
                <div
                    className={cn(
                        "absolute -top-[20%] -left-[10%] w-[90%] h-[90%] rounded-full blur-[60px] md:blur-[130px] transition-opacity duration-500",
                        currentTheme === 'light' ? "opacity-10" : "opacity-30"
                    )}
                    style={{ background: `radial-gradient(circle, ${theme.primaryColor} 0%, transparent 70%)` }}
                />
                <div
                    className={cn(
                        "absolute -bottom-[20%] -right-[10%] w-[70%] h-[70%] rounded-full blur-[50px] md:blur-[120px] transition-opacity duration-500",
                        currentTheme === 'light' ? "opacity-5" : "opacity-15"
                    )}
                    style={{ background: `radial-gradient(circle, ${theme.secondaryColor} 0%, transparent 70%)` }}
                />

                {/* Secondary brand color anchor (e.g. White for Noble Auto) */}
                <div
                    className="absolute bottom-[10%] left-[5%] w-[40%] h-[40%] rounded-full opacity-[0.03] blur-[80px] md:blur-[150px]"
                    style={{ background: theme.secondaryColor }}
                />
            </div>
            {fontFamily && <GoogleFontLoader font={fontFamily} />}
            <style dangerouslySetInnerHTML={{
                __html: `
                html, body, #__next { 
                  height: 100%; 
                  margin: 0; 
                  padding: 0; 
                  background: ${sanitizeCssValue(theme.backgroundColor)}; 
                  overflow: hidden; 
                  transition: background 0.5s ease; 
                }
                * { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
            ` }} />
            <TextureOverlay />


            <div className="absolute inset-0 z-[1] pointer-events-none bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:40px_40px] opacity-40" />

            <header className={cn(
                "z-[100] px-4 py-4 md:px-6 md:py-8 flex items-center justify-center gap-3 md:gap-4 transition-all duration-300",
                isPreview ? "absolute top-0 left-0 right-0" : "fixed top-0 left-0 right-0"
            )}>
                {!isPreview && (
                    <motion.button
                        whileHover={{ scale: 1.05, backgroundColor: 'rgba(255,255,255,0.08)' }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => router.push(backHref)}
                        className="relative z-10 w-12 h-12 md:w-14 md:h-14 rounded-2xl flex items-center justify-center transition-all shadow-2xl backdrop-blur-md group"
                        style={{
                            background: currentTheme === 'light' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)',
                            border: currentTheme === 'light' ? '1px solid rgba(0,0,0,0.1)' : '1px solid rgba(255,255,255,0.1)',
                        }}
                    >
                        <ArrowLeft className="w-5 h-5 transition-colors" style={{ color: theme.mutedTextColor }} />
                    </motion.button>
                )}

                <nav
                    className={cn(
                        "w-full max-w-5xl h-16 rounded-[24px] flex items-center px-4 md:px-6 gap-3 md:gap-6 transition-all duration-300 shadow-2xl relative overflow-hidden group"
                    )}
                    style={{
                        background: theme.glassColor,
                        backdropFilter: 'blur(30px) saturate(180%)',
                        border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.2)}`,
                        boxShadow: currentTheme === 'light'
                            ? '0 10px 30px rgba(0,0,0,0.04)'
                            : `0 10px 40px ${hexWithAlpha('#000000', 0.5)}`,
                    }}
                >
                    <div className="absolute inset-0 bg-gradient-to-tr from-white/5 to-transparent pointer-events-none" />

                    <div className="flex items-center gap-3 relative z-10 shrink-0">
                        <div
                            className="w-9 h-9 md:w-10 md:h-10 rounded-2xl flex items-center justify-center overflow-hidden shadow-2xl p-2 transition-transform duration-700 hover:rotate-[360deg] relative group/logo"
                            style={{
                                background: '#ffffff',
                                border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.3)}`
                            }}
                        >
                            <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/10 to-transparent opacity-0 group-hover/logo:opacity-100 transition-opacity" />
                            {finalLogo ? (
                                <img src={finalLogo} alt="" className="w-full h-full object-contain relative z-10" onError={() => setFaviconError(true)} />
                            ) : (
                                <Bot className="w-5 h-5 relative z-10" style={{ color: theme.primaryColor }} />
                            )}
                        </div>
                        <h2 className="hidden sm:block text-[15px] md:text-[16px] font-black tracking-tight leading-none truncate max-w-[120px] md:max-w-[200px]" style={{ color: theme.textColor, fontFamily: brandFontFamily }}>
                            {formattedName || 'AI Assistant'}
                        </h2>
                    </div>

                    <div className="flex-1" />

                    <div className="relative z-10 flex items-center gap-2 md:gap-3">
                        <Link href={`/dashboard/agent/${agentId}?tab=interface`}>
                            <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                className="flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl border transition-all text-[11px] md:text-[12px] font-bold tracking-wider shadow-lg"
                                style={{
                                    background: 'rgba(255,255,255,0.05)',
                                    borderColor: 'rgba(255,255,255,0.1)',
                                    color: theme.textColor,
                                }}
                            >
                                <span>UI Controls</span>
                            </motion.button>
                        </Link>

                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setIsIntegrationModalOpen(true)}
                            className="flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl border transition-all text-[11px] md:text-[12px] font-bold tracking-wider shadow-lg"
                            style={{
                                background: isIntegrated ? theme.accentGradient : 'rgba(255,255,255,0.05)',
                                borderColor: isIntegrated ? 'transparent' : 'rgba(255,255,255,0.1)',
                                color: isIntegrated ? getContrastColor(theme.primaryColor) : theme.textColor,
                                boxShadow: isIntegrated ? `0 4px 15px ${hexWithAlpha(theme.primaryColor, 0.4)}` : 'none'
                            }}
                        >
                            {isIntegrated ? (
                                <span>Publish</span>
                            ) : (
                                <span>Integration</span>
                            )}
                        </motion.button>

                        <div className="w-[1px] h-6 mx-1 bg-white/10 hidden sm:block" />

                        <ThemeToggle className="w-9 h-9 md:w-10 md:h-10 rounded-2xl backdrop-blur-md transition-all flex items-center justify-center shrink-0 hover:bg-white/10" />
                    </div>
                </nav>
            </header>

            <Modal
                isOpen={isIntegrationModalOpen}
                onClose={() => setIsIntegrationModalOpen(false)}
                title={isIntegrated ? "Publish Agent" : "Integrate Agent"}
                className="sm:max-w-2xl border-none shadow-2xl rounded-[32px] overflow-hidden"
            >
                <div className="space-y-6 py-2">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold uppercase tracking-widest opacity-60">Embed Code</h3>
                            {isCopied && <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest animate-pulse">Copied to clipboard!</span>}
                        </div>
                        <div className="relative group">
                            <pre
                                className="p-6 rounded-2xl bg-zinc-950 text-zinc-50 overflow-x-auto text-xs font-mono border border-white/5 shadow-2xl cursor-pointer hover:border-white/20 transition-all"
                                onClick={copyToClipboard}
                            >
                                <code>{embedCode}</code>
                            </pre>
                            <Button
                                size="icon"
                                variant="secondary"
                                className="absolute top-4 right-4 h-10 w-10 bg-white/10 hover:bg-white/20 text-white border-white/10 rounded-xl transition-all"
                                onClick={copyToClipboard}
                            >
                                {isCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                            </Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground font-medium flex items-center gap-2">
                            <ShieldCheck className="w-3 h-3 text-emerald-500" />
                            Paste this code just before the closing <code>&lt;/body&gt;</code> tag of your website.
                        </p>
                    </div>

                    <Card className="bg-white/5 border-white/10 rounded-2xl overflow-hidden shadow-xl">
                        <CardHeader className="pb-3 px-6 pt-5 bg-gradient-to-r from-primary/10 to-transparent">
                            <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                                <MessageSquare className="w-4 h-4 text-primary" /> Setup workflow
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-sm space-y-4 px-6 pb-6 text-muted-foreground leading-relaxed">
                            {[
                                "Copy the code snippet above with a single click.",
                                "Insert it into your CMS or HTML template.",
                                "Your agent will go live instantly on your domain.",
                            ].map((step, i) => (
                                <div key={i} className="flex items-center gap-4">
                                    <div className="w-6 h-6 rounded-lg bg-primary/20 text-primary flex items-center justify-center text-[11px] font-black shrink-0">
                                        0{i + 1}
                                    </div>
                                    <p className="font-medium text-[13px]">{step}</p>
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    <div className="pt-2 flex justify-end">
                        <Button
                            className="rounded-xl px-8 font-black uppercase tracking-widest text-[11px] h-11"
                            style={{ background: theme.accentGradient }}
                            onClick={() => setIsIntegrationModalOpen(false)}
                        >
                            Got it
                        </Button>
                    </div>
                </div>
            </Modal>

            <main className={cn(
                "flex-1 w-full mx-auto relative z-10 h-full flex flex-col pt-20 md:pt-28 pb-20 md:pb-32",
                messages.length === 0 ? "justify-center" : "justify-start"
            )}>
                <AnimatePresence mode="wait">
                    {messages.length === 0 ? (
                        <motion.div
                            key="empty-state"
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.8, ease: "easeOut" }}
                            className="max-w-2xl w-full mx-auto px-4 md:px-8 text-center space-y-5 md:space-y-6"
                        >

                            <div className="flex justify-center mb-2">
                                <div className="w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-white p-3 shadow-xl transform -rotate-2 border border-black/5 flex items-center justify-center">
                                    {finalLogo ? (
                                        <img src={finalLogo} alt="" className="w-full h-full object-contain" onError={() => setFaviconError(true)} />
                                    ) : (
                                        <Bot className="w-8 h-8" style={{ color: theme.primaryColor }} />
                                    )}
                                </div>
                            </div>

                            <div className="space-y-2 md:space-y-3">
                                <h1 className={cn(
                                    "tracking-tight leading-[1.1] flex flex-col items-center gap-0 overflow-visible text-2xl md:text-5xl text-center transition-all duration-500",
                                    isScriptFont ? "font-[400]" : "font-[900]",
                                    currentTheme === 'light' ? "drop-shadow-[0_2px_10px_rgba(0,0,0,0.05)]" : "drop-shadow-[0_4px_30px_rgba(0,0,0,0.3)]"
                                )} style={{ color: theme.textColor, fontFamily: headingBaseFontFamily }}>
                                    <span className="opacity-70 text-base md:text-xl font-medium italic translate-y-1">
                                        Welcome to
                                    </span>
                                    <span className="px-4 text-3xl md:text-5xl break-keep max-w-full text-balance" style={{
                                        fontFamily: brandFontFamily,
                                        fontWeight: isScriptFont ? 400 : 900,
                                        letterSpacing: isScriptFont ? '0.01em' : '-0.02em',
                                        lineHeight: 1.05
                                    }}>
                                        {formattedName}
                                    </span>
                                    <span className="rounded-full opacity-60 shadow-lg w-10 md:w-14 h-1 mt-2 md:mt-3 shrink-0" style={{ background: theme.accentGradient, boxShadow: currentTheme === 'light' ? 'none' : '0 4px 12px rgba(0,0,0,0.4)' }} />
                                </h1>
                                <p className={cn(
                                    "max-w-lg mx-auto font-medium leading-relaxed tracking-tight text-base md:text-xl transition-all duration-500 px-4",
                                    currentTheme === 'light' ? "" : "drop-shadow-lg"
                                )} style={{ color: theme.mutedTextColor, fontFamily: baseFontFamily }}>
                                    I am your personal AI assistant. How can I facilitate your experience today?
                                </p>
                            </div>

                            <div className="max-w-xl w-full mx-auto pt-2">
                                <div
                                    className={cn(
                                        "rounded-[28px] overflow-hidden transition-all duration-700 border",
                                        currentTheme === 'light' ? "shadow-[0_15px_40px_rgba(0,0,0,0.06)]" : "shadow-[0_20px_60px_rgba(0,0,0,0.6)]"
                                    )}
                                    style={{
                                        background: hexWithAlpha(theme.surfaceColor, currentTheme === 'light' ? 0.9 : 0.7),
                                        backdropFilter: 'blur(40px) saturate(200%)',
                                        borderColor: hexWithAlpha(theme.primaryColor, 0.25),
                                        boxShadow: currentTheme === 'light'
                                            ? '0 20px 50px rgba(0,0,0,0.06)'
                                            : `0 20px 60px ${hexWithAlpha(theme.primaryColor, 0.2)}`,
                                        fontFamily: baseFontFamily,
                                    }}
                                >
                                    <PromptInput
                                        value={input}
                                        onValueChange={setInput}
                                        isLoading={isLoading}
                                        onSubmit={() => handleSubmit()}
                                        className="p-1.5 gap-0 border-none bg-transparent"
                                    >
                                        <div className="relative flex-1 flex items-center min-h-[44px] px-4">
                                            <PromptInputTextarea
                                                className="text-lg py-2 px-3 z-10 bg-transparent border-none shadow-none focus-visible:ring-0 leading-relaxed max-h-[180px] font-medium text-left"
                                                style={{ color: theme.textColor, fontFamily: bodyFontFamily }}
                                                placeholder=""
                                            />
                                            {!input && (
                                                <div className="absolute left-7 top-1/2 -translate-y-1/2 pointer-events-none text-[15px] font-bold tracking-tight uppercase" style={{ color: theme.mutedTextColor, opacity: 0.4, fontFamily: baseFontFamily }}>
                                                    <ClientTextLoop
                                                        agentName={agentName}
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        <PromptInputActions className="pb-1.5 pr-1.5 pt-0 justify-end">
                                            <PromptInputAction tooltip={isLoading ? "Please wait..." : "Send Message"}>
                                                <motion.div
                                                    whileHover={{ scale: 1.05, filter: "brightness(1.5) saturate(1.2)" }}
                                                    whileTap={{ scale: 0.95 }}
                                                    className="inline-flex"
                                                >
                                                    <NeonButton
                                                        size="icon"
                                                        className="h-10 w-10 rounded-[18px] flex items-center justify-center transition-all duration-300 shadow-2xl border-none group"
                                                        onClick={() => handleSubmit()}
                                                        disabled={!input.trim() && !isLoading}
                                                        style={{
                                                            background: isLoading ? 'rgba(255,255,255,0.05)' : theme.accentGradient,
                                                            boxShadow: isLoading ? 'none' : `0 0 25px ${hexWithAlpha(theme.primaryColor, 0.6)}`
                                                        }}
                                                    >
                                                        {isLoading ? (
                                                            <div className="w-1.5 h-1.5 bg-white rounded-full animate-ping" />
                                                        ) : (
                                                            <Send className="w-5 h-5 text-white transition-all duration-300" />
                                                        )}
                                                    </NeonButton>
                                                </motion.div>
                                            </PromptInputAction>
                                        </PromptInputActions>
                                    </PromptInput>
                                </div>
                            </div>

                            {suggestedQuestions.length > 0 && (
                                <div className="flex flex-wrap justify-center gap-3 pt-6">
                                    {suggestedQuestions.map((q, i) => (
                                        <motion.button
                                            key={i}
                                            whileHover={{ y: -4, scale: 1.02, backgroundColor: hexWithAlpha(theme.primaryColor, 0.2) }}
                                            whileTap={{ scale: 0.98 }}
                                            onClick={() => handleSubmit(q)}
                                            className="px-6 py-3 rounded-2xl text-[13px] font-bold border transition-all whitespace-nowrap backdrop-blur-md shadow-xl"
                                            style={{
                                                background: hexWithAlpha(theme.primaryColor, 0.1),
                                                borderColor: hexWithAlpha(theme.primaryColor, 0.3),
                                                color: '#ffffff',
                                            }}
                                        >
                                            {q}
                                        </motion.button>
                                    ))}
                                </div>
                            )}

                        </motion.div>
                    ) : (
                        <motion.div
                            key="message-list"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="flex-1 overflow-y-auto scrollbar-hide px-3 md:px-6"
                        >
                            <div className="max-w-4xl w-full mx-auto space-y-10 pb-12 pt-4">
                                {messages.filter(m => m.role !== 'assistant' || m.content.trim().length > 0).map((m) => (
                                    <motion.div
                                        key={m.id}
                                        initial={{ opacity: 0, y: 15 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        className={cn("flex w-full group/msg", m.role === 'user' ? "justify-end" : "justify-start")}
                                    >
                                        <div className={cn(
                                            "relative flex max-w-[85%] sm:max-w-[78%]",
                                            m.role === 'user' ? "flex-row-reverse" : "flex-row"
                                        )}>
                                            {m.role === 'assistant' && (
                                                <div className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center shrink-0 shadow-2xl ring-1 ring-white/20 mr-4 mt-1 p-2 transform rotate-[-3deg] hover:rotate-0 transition-transform">
                                                    {finalLogo ? (
                                                        <img src={finalLogo} alt="" className="w-full h-full object-contain" onError={() => setFaviconError(true)} />
                                                    ) : (
                                                        <Bot className="w-5 h-5" style={{ color: theme.primaryColor }} />
                                                    )}
                                                </div>
                                            )}

                                            <div
                                                className={cn(
                                                    "px-6 py-5 text-base leading-[1.7] relative transition-all duration-300",
                                                    bubbleRadius,
                                                    m.role === 'user' ? "rounded-tr-sm shadow-2xl" : "rounded-tl-sm border shadow-2xl"
                                                )}
                                                style={m.role === 'user' ? {
                                                    background: theme.accentGradient,
                                                    color: theme.userBubbleText,
                                                    fontFamily: bodyFontFamily,
                                                } : {
                                                    background: hexWithAlpha(theme.surfaceColor, 0.85),
                                                    backdropFilter: 'blur(25px) saturate(160%)',
                                                    border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.2)}`,
                                                    color: theme.textColor,
                                                    fontFamily: bodyFontFamily,
                                                }}
                                            >
                                                {m.role === 'assistant' ? (
                                                    <div
                                                        className={cn(
                                                            "prose max-w-none prose-p:my-2 font-medium text-base",
                                                            !isEffectivelyLight ? "prose-invert prose-headings:text-white prose-strong:text-white prose-a:text-indigo-400" : "prose-slate prose-headings:text-slate-900 prose-strong:text-slate-900 prose-a:text-indigo-600"
                                                        )}
                                                        style={{
                                                            fontFamily: bodyFontFamily,
                                                            fontSize: '16px'
                                                        }}
                                                    >
                                                        <ReactMarkdown>{m.content}</ReactMarkdown>
                                                    </div>
                                                ) : (
                                                    <div className="whitespace-pre-wrap font-medium">{m.content}</div>
                                                )}

                                                <div className={cn(
                                                    "absolute bottom-[-22px] opacity-0 group-hover/msg:opacity-60 transition-opacity text-[9px] font-black uppercase tracking-[0.2em] text-white/50",
                                                    m.role === 'user' ? "right-2" : "left-2"
                                                )}>
                                                    {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </div>
                                            </div>
                                        </div>
                                    </motion.div>
                                ))}

                                {isLoading && (messages.length === 0 || messages[messages.length - 1]?.role !== 'assistant' || messages[messages.length - 1]?.content.trim().length === 0) && (
                                    <div className="flex justify-start items-center">
                                        <div className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center shrink-0 shadow-2xl ring-1 ring-white/20 mr-4 mt-1 p-2 transform rotate-[-3deg]">
                                            {finalLogo ? (
                                                <img src={finalLogo} alt="" className="w-full h-full object-contain" onError={() => setFaviconError(true)} />
                                            ) : (
                                                <Bot className="w-5 h-5" style={{ color: theme.primaryColor }} />
                                            )}
                                        </div>
                                        <motion.div
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            className="px-4 py-3 bg-white/5 rounded-2xl border border-white/10 flex items-center justify-center shadow-xl backdrop-blur-md"
                                        >
                                            <div className="flex gap-1.5 px-1">
                                                <div className="w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:-0.3s]" style={{ backgroundColor: theme.primaryColor }} />
                                                <div className="w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:-0.15s]" style={{ backgroundColor: theme.primaryColor }} />
                                                <div className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ backgroundColor: theme.primaryColor }} />
                                            </div>
                                        </motion.div>
                                    </div>
                                )}
                                <div ref={messagesEndRef} className="h-8" />
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </main>

            {
                messages.length > 0 && (
                    <footer className={cn(
                        "z-[60] p-6 pb-8 pointer-events-none transition-all duration-300",
                        isPreview ? "absolute bottom-0 left-0 right-0" : "fixed bottom-0 left-0 right-0"
                    )}>
                        <div className="max-w-4xl w-full mx-auto pointer-events-auto relative">
                            <div
                                className="rounded-[32px] overflow-hidden transition-all duration-700 shadow-[0_30px_80px_rgba(0,0,0,0.6)] border"
                                style={{
                                    background: hexWithAlpha(theme.surfaceColor, 0.8),
                                    backdropFilter: 'blur(40px) saturate(200%)',
                                    borderColor: hexWithAlpha(theme.primaryColor, 0.3),
                                    boxShadow: `0 20px 60px ${hexWithAlpha('#000000', 0.6)}`,
                                }}
                            >
                                {limitReached ? (
                                    <div className="flex flex-col items-center justify-center p-5 text-center animate-in fade-in zoom-in-95 duration-300">
                                        <h3 className="text-[15px] font-bold mb-1.5" style={{ color: theme.textColor }}>
                                            Free limit reached (5/5 messages)
                                        </h3>
                                        <p className="text-[13px] mb-4 opacity-80" style={{ color: theme.textColor }}>
                                            Please log in or map this agent to your own account to continue.
                                        </p>
                                        <Link href="/login" className="inline-block w-full max-w-[240px]">
                                            <Button className="w-full shadow-lg transition-transform hover:scale-105 border-none font-semibold" style={{ background: theme.primaryColor, color: '#ffffff' }}>
                                                Log in or Sign up
                                            </Button>
                                        </Link>
                                    </div>
                                ) : (
                                    <PromptInput
                                        value={input}
                                        onValueChange={setInput}
                                        isLoading={isLoading}
                                        onSubmit={() => handleSubmit()}
                                        className="p-1.5 gap-0 border-none bg-transparent"
                                        disabled={isLoading}
                                    >
                                        <div className="relative flex-1 flex items-center min-h-[36px] px-4">
                                            <PromptInputTextarea
                                                className="text-base py-1.5 px-3 z-10 bg-transparent border-none shadow-none focus-visible:ring-0 leading-relaxed max-h-[180px] font-medium"
                                                style={{ color: theme.textColor, fontFamily: bodyFontFamily }}
                                                placeholder=""
                                            />
                                            {!input && (
                                                <div className="absolute left-7 top-1/2 -translate-y-1/2 pointer-events-none text-base opacity-30 font-bold tracking-tight uppercase" style={{ color: theme.textColor }}>
                                                    <TextLoop interval={4}>
                                                        {[
                                                            `Direct Request to ${agentName}...`,
                                                            "Check available slots",
                                                            "Corporate service inquiries",
                                                        ].map((text) => (
                                                            <span key={text} className="block truncate">{text}</span>
                                                        ))}
                                                    </TextLoop>
                                                </div>
                                            )}
                                        </div>

                                        <PromptInputActions className="pb-1.5 pr-1.5 pt-0 justify-end">
                                            <PromptInputAction tooltip={isLoading ? "Please wait..." : "Send Message"}>
                                                <motion.div
                                                    whileHover={{ scale: 1.05, filter: "brightness(1.5) saturate(1.2)" }}
                                                    whileTap={{ scale: 0.95 }}
                                                    className="inline-flex"
                                                >
                                                    <NeonButton
                                                        size="icon"
                                                        className="h-10 w-10 rounded-[18px] flex items-center justify-center transition-all duration-300 shadow-2xl border-none group"
                                                        onClick={() => handleSubmit()}
                                                        disabled={!input.trim() && !isLoading}
                                                        style={{
                                                            background: isLoading ? 'rgba(255,255,255,0.05)' : theme.accentGradient,
                                                            boxShadow: isLoading ? 'none' : `0 0 25px ${hexWithAlpha(theme.primaryColor, 0.6)}`
                                                        }}
                                                    >
                                                        {isLoading ? (
                                                            <div className="w-1.5 h-1.5 bg-white rounded-full animate-ping" />
                                                        ) : (
                                                            <Send className="w-5 h-5 text-white transition-all duration-300" />
                                                        )}
                                                    </NeonButton>
                                                </motion.div>
                                            </PromptInputAction>
                                        </PromptInputActions>
                                    </PromptInput>
                                )}
                            </div>
                        </div>
                    </footer>
                )
            }
        </div>
    )
}
function ClientTextLoop({ agentName }: { agentName: string }) {
    const [mounted, setMounted] = useState(false)
    useEffect(() => setMounted(true), [])
    if (!mounted) return null
    return (
        <TextLoop interval={3}>
            {[
                `Direct Request to ${agentName}...`,
                "Check available slots",
                "Corporate service inquiries",
            ].map((text) => (
                <span key={text} className="block truncate">{text}</span>
            ))}
        </TextLoop>
    )
}
