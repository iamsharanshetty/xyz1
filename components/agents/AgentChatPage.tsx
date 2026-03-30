"use client"

import { useEffect, useState, useRef } from "react"
import { useChat } from "@ai-sdk/react"

import ReactMarkdown from "react-markdown"
import { ActionButton } from "@/components/chat/ActionButton"
import { MessageImage } from "@/components/chat/MessageImage"
import { ButtonAction, PageImage } from "@/lib/types/extractions"
import {
    PromptInput,
    PromptInputTextarea,
    PromptInputActions,
    PromptInputAction
} from "@/components/ui/PromptInput"
import { NeonButton } from "@/components/ui/NeonButton"
import { Button } from "@/components/ui/Button"
import { Badge } from "@/components/ui/Badge"
import { ArrowLeft, Globe, Bot, Sparkles, Send, ShieldCheck, Heart, LayoutGrid, Palette, BookOpen, BarChart3, Settings2, Rocket, Code, Copy, Check, MessageSquare, Zap, CheckCircle2, Terminal, X, Phone } from "lucide-react"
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
import { AgentInterfacePanel } from "@/components/agents/AgentInterfacePanel"
import { getDisplayImageSrc } from "@/lib/utils/imageProxy"
import { AppointmentFormCard } from "@/components/chat/AppointmentFormCard"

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
    /** Full agent settings object from DB — used by UI Controls panel */
    agentSettings?: Record<string, any>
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
    agentSettings,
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
    // overXxx already includes server-fetched branding (passed via SSR props)
    const [logoUrl, setLogoUrl] = useState(overLogo || "")
    const [primaryColor, setPrimaryColor] = useState(overPrimary || "")
    const [secondaryColor, setSecondaryColor] = useState(overSecondary || "")
    const [bgColor, setBgColor] = useState(overBg || "")
    const [fontFamily, setFontFamily] = useState(overFont || "")
    const [faviconError, setFaviconError] = useState(false)
    const [isIntegrationModalOpen, setIsIntegrationModalOpen] = useState(false)
    const [isPublishModalOpen, setIsPublishModalOpen] = useState(false)
    const [isCallModalOpen, setIsCallModalOpen] = useState(false)
    const [isCopied, setIsCopied] = useState(false)
    const [publishStatus, setPublishStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
    const [isUiControlsOpen, setIsUiControlsOpen] = useState(false)

    // Pre-chat lead capture state
    // ── IMPORTANT: initialize to `false` (safe SSR default) ──────────────────
    // Reading localStorage in the useState initializer causes a hydration mismatch:
    // the server always sees `false` (no localStorage) while the client sees `true`
    // (returning visitor), so React's tree diverges.  Instead we start both sides
    // at `false` and sync from localStorage in a client-only useEffect below.
    const [preChatCompleted, setPreChatCompleted] = useState<boolean>(false)
    const [visitorName, setVisitorName] = useState('') // eslint-disable-line @typescript-eslint/no-unused-vars
    const [visitorEmail, setVisitorEmail] = useState('') // eslint-disable-line @typescript-eslint/no-unused-vars
    const [preChatNameInput, setPreChatNameInput] = useState('')
    const [preChatEmailInput, setPreChatEmailInput] = useState('')
    const [preChatError, setPreChatError] = useState('')
    const [preChatSubmitting, setPreChatSubmitting] = useState(false)

    const handlePreChatSubmit = () => {
        const name = preChatNameInput.trim()
        const email = preChatEmailInput.trim()
        if (!name) { setPreChatError('Please enter your name.'); return }
        if (!email || !/^[^@]+@[^@]+\.[^@]+$/.test(email)) { setPreChatError('Please enter a valid email.'); return }
        setPreChatError('')
        setPreChatSubmitting(true)
        setVisitorName(name)
        setVisitorEmail(email)
        try { sessionStorage.setItem(`prechat_done_${agentId}`, '1') } catch { /* ignore */ }
        setTimeout(() => { setPreChatCompleted(true); setPreChatSubmitting(false) }, 400)
    }

    // ── Sync preChatCompleted from localStorage after first client render ─────
    // This runs ONLY in the browser. Both SSR and initial client render start at
    // `false` (matching), then this effect immediately corrects returning visitors
    // to `true` with no hydration error and no visible flash of the gate form.
    useEffect(() => {
        try {
            // Use sessionStorage so the form re-appears on every new browser session.
            // localStorage would persist forever and hide the form from returning visitors.
            if (sessionStorage.getItem(`prechat_done_${agentId}`)) {
                setPreChatCompleted(true);
            }
        } catch { /* storage unavailable (incognito etc.) — leave as false */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // Run once on mount only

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

    // ── Auto-fetch branding (client-side top-up) ──
    // Runs when agentUrl changes. Captures current state values at the time of
    // execution to avoid stale-closure issues.
    useEffect(() => {
        if (!agentUrl) return

        // Capture snapshot of current state to use in conditions
        // (these are the values as of when this effect fires, not stale closures)
        const currentLogo = logoUrl
        const currentPrimary = primaryColor
        const currentSecondary = secondaryColor
        const currentBg = bgColor
        const currentFont = fontFamily

        const isDefaultColor = currentPrimary === '#6366f1' || currentPrimary === '#50518b'
        const needsLogo = !currentLogo.trim()
        // Only re-fetch color if we have nothing or only a fallback default
        const needsColor = !currentPrimary.trim() || isDefaultColor
        const needsFont = !currentFont.trim()
        const needsBg = !currentBg.trim()

        // Skip the fetch entirely if we already have rich branding from the server
        if (!needsLogo && !needsColor && !needsFont && !needsBg) return

        let cancelled = false
        fetch(`/api/branding?url=${encodeURIComponent(agentUrl)}&t=${Date.now()}`)
            .then(r => r.ok ? r.json() : {})
            .then((data: any) => {
                if (cancelled) return
                // Only overwrite state values that are still empty/default
                if (needsLogo && data.logoUrl) setLogoUrl(data.logoUrl)
                if (needsColor && data.primaryColor) setPrimaryColor(data.primaryColor)
                if (needsFont && data.fontFamily) setFontFamily(data.fontFamily)
                if (needsBg && data.backgroundColor) setBgColor(data.backgroundColor)
                // Secondary color: always take from fetch if currently missing
                if (!currentSecondary && data.secondaryColor) setSecondaryColor(data.secondaryColor)
            })
            .catch(() => { })
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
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
                mutedTextColor: 'rgba(0,0,0,0.6)',
                surfaceColor: '#ffffff', // Use pure white for surfaces on light bg for better contrast
                glassColor: 'rgba(255,255,255,0.85)',
                borderColor: 'rgba(0,0,0,0.15)',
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

    // Store buttons/images (and appointment form flag) per message ID
    const [messageActions, setMessageActions] = useState<Map<string, { buttons?: ButtonAction[]; images?: PageImage[]; showAppointmentForm?: boolean; calendarUrl?: string; followUpQuestions?: string[] }>>(new Map());

    // Track dismissed appointment forms so user can close them without refilling
    const [dismissedForms, setDismissedForms] = useState<Set<string>>(new Set());

    // Lightbox state for full-screen image preview
    const [lightboxImage, setLightboxImage] = useState<PageImage | null>(null);

    // Store the last user message for use in onFinish
    const lastUserQueryRef = useRef<string>('');

    // Ref to track conversation ID from SSE stream data
    const conversationIdRef = useRef<string>('');
    // ✅ FIX: Track appointment flags from the SSE stream (always up-to-date)
    // This avoids relying on the stale agentSettings prop which may not have
    // the new appointmentEnabled field for agents that were configured post-deploy.
    const appointmentEnabledRef = useRef<boolean>(false);
    const appointmentServiceNameRef = useRef<string>('');
    const calendarUrlRef = useRef<string | undefined>(undefined);
    // Pre-fetched booking buttons — loaded on mount so appointment form/button shows instantly.
    // null  = pre-fetch not started or still in progress
    // []    = pre-fetch done, no external booking buttons found
    // [...]  = pre-fetch done, external booking buttons exist
    const preloadedBookingButtons = useRef<import('@/lib/types/extractions').ButtonAction[] | null>(null);
    const bookingButtonsPromise   = useRef<Promise<import('@/lib/types/extractions').ButtonAction[]> | null>(null);
    // ── DEDUPLICATION GUARDS ──────────────────────────────────────────────────
    // chatStreamData is an ever-growing array (Vercel AI SDK appends each turn).
    // processedDataCountRef lets us slice only the NEW items on each effect run,
    // preventing old uiAction signals from being replayed onto subsequent messages.
    const processedDataCountRef = useRef<number>(0);
    // bookingFormShownRef is a session-level guard: once the appointment form or
    // booking button has been shown, we never show it again regardless of what
    // future turns send, so the user is never asked to book twice.
    const bookingFormShownRef = useRef<boolean>(false);
    // Reactive flag so useChat body always sends the latest known value to the API
    const [hasExternalBookingPage, setHasExternalBookingPage] = useState<boolean>(false);

    const { messages, input, setInput, append, isLoading, data: chatStreamData } = useChat({
        api: "/api/v2/chat",
        // hasExternalBookingPage is set by the preload useEffect and tells the
        // backend to give the AI the correct instruction (redirect vs inline form)
        body: { agentId, websiteUrl: agentUrl, hasExternalBookingPage },
        onFinish: async (message) => {
            // ── Booking UI is decided SERVER-SIDE via chatStreamData uiAction ──
            // The chatStreamData useEffect below renders the form/button based on
            // the server's uiAction signal. No keyword scanning needed here.

            // Fetch per-message buttons/images (non-booking UI elements)
            if (message.role === 'assistant' && agentUrl) {
                try {
                    const query = lastUserQueryRef.current || messages.filter(m => m.role === 'user').slice(-1)[0]?.content || '';

                    logger.debug('Fetching buttons/images for message', {
                        messageId: message.id.substring(0, 8),
                        query: query.substring(0, 50),
                        websiteUrl: agentUrl
                    });

                    const shownImageUrls: string[] = [];
                    messageActions.forEach((actions) => {
                        actions.images?.forEach((img) => {
                            if (img.src && !shownImageUrls.includes(img.src)) {
                                shownImageUrls.push(img.src);
                            }
                        });
                    });

                    const response = await fetch('/api/v2/chat/actions', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            agentId,
                            websiteUrl: agentUrl,
                            query,
                            // Pass the CURRENT AI response as the primary scoring context.
                            // This lets the image scorer match images against what the AI
                            // actually described (e.g. "nail art", "gel manicure") rather
                            // than a stale previous-turn message.
                            assistantResponse: message.content,
                            shownImageUrls,
                        }),
                    });

                    if (!response.ok) throw new Error(`Failed to fetch actions: ${response.statusText}`);

                    const data = await response.json();

                    if ((data.buttons && data.buttons.length > 0) || (data.images && data.images.length > 0)) {
                        setMessageActions(prev => {
                            const newMap = new Map(prev);
                            const existing = newMap.get(message.id) || {};
                            const preloadHasBooking =
                                preloadedBookingButtons.current !== null &&
                                preloadedBookingButtons.current.length > 0;
                            const incomingBtns: ButtonAction[] = (data.buttons || []).filter(
                                (b: ButtonAction) => preloadHasBooking ? b.actionType !== 'booking' : true
                            );
                            const merged = [...(existing.buttons || []), ...incomingBtns];
                            const finalBtns = merged.filter(
                                (b, i, arr) => !b.href || arr.findIndex(x => x.href === b.href) === i
                            );
                            newMap.set(message.id, {
                                buttons: finalBtns,
                                images: data.images || [],
                                showAppointmentForm: existing.showAppointmentForm ?? false,
                            });
                            return newMap;
                        });
                    }

                    // ── Fetch follow-up questions in parallel (non-blocking) ──
                    fetch('/api/v2/chat/follow-up', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            assistantResponse: message.content,
                            agentName,
                            userQuery: query,
                        }),
                    })
                        .then(r => r.ok ? r.json() : { questions: [] })
                        .then((fData: { questions?: string[] }) => {
                            const qs = fData.questions || [];
                            if (qs.length > 0) {
                                setMessageActions(prev => {
                                    const m = new Map(prev);
                                    const ex = m.get(message.id) || {};
                                    m.set(message.id, { ...ex, followUpQuestions: qs });
                                    return m;
                                });
                            }
                        })
                        .catch(() => { /* silently ignore follow-up failures */ });

                } catch (err) {
                    logger.error('Failed to fetch actions:', {
                        error: err instanceof Error ? err.message : String(err),
                        messageId: message.id.substring(0, 8)
                    });
                }
            }
        },
    })

    // Extract conversationId + appointment flags + server uiAction from SSE stream data
    useEffect(() => {
        if (!chatStreamData || !Array.isArray(chatStreamData)) return;

        // ── KEY FIX: chatStreamData ACCUMULATES across turns (Vercel AI SDK appends).
        // Only process genuinely NEW items to avoid replaying previous turns'
        // uiAction signals (e.g. show_appointment_form) onto unrelated messages.
        const newItems = chatStreamData.slice(processedDataCountRef.current);
        if (newItems.length === 0) return;
        processedDataCountRef.current = chatStreamData.length;

        for (const item of newItems) {
            if (!item || typeof item !== 'object') continue;
            const data = item as any;

            // ── Handle initial metadata (sent before AI starts streaming) ──
            if (data.type === 'metadata') {
                if (data.conversationId) conversationIdRef.current = data.conversationId;
                if (typeof data.appointmentEnabled === 'boolean') {
                    appointmentEnabledRef.current = data.appointmentEnabled;
                }
                if (data.appointmentServiceName) appointmentServiceNameRef.current = data.appointmentServiceName;
                if (data.calendarUrl) calendarUrlRef.current = data.calendarUrl;
            }

            // ── Handle final usage event (sent after AI finishes) ──
            // Contains server-decided uiAction — the authoritative booking UI signal.
            if (data.type === 'usage' && data.uiAction) {
                const uiAction: string = data.uiAction;
                const calendarUrl: string | undefined = data.calendarUrl;
                setTimeout(() => {
                    setMessageActions(prev => {
                        const allMsgIds = Array.from(prev.keys());
                        const lastKey = allMsgIds[allMsgIds.length - 1];
                        if (!lastKey) return prev;
                        const next = new Map(prev);
                        const existing = next.get(lastKey) || {};

                        if (uiAction === 'show_appointment_form') {
                            // ── SESSION GUARD: never show the booking form/button more than once ──
                            if (bookingFormShownRef.current) return prev;
                            bookingFormShownRef.current = true;
                            next.set(lastKey, { ...existing, showAppointmentForm: true, calendarUrl });
                        } else if (uiAction === 'show_booking_button') {
                            // Apply preloaded booking buttons (also guarded)
                            if (bookingFormShownRef.current) return prev;
                            bookingFormShownRef.current = true;
                            const btns = preloadedBookingButtons.current || [];
                            if (btns.length > 0) {
                                next.set(lastKey, { ...existing, buttons: [btns[0]], showAppointmentForm: false });
                            }
                        }
                        return next;
                    });
                }, 50);
            }
        }
    }, [chatStreamData]);


    // ── Pre-fetch booking buttons on page load ──────────────────────────────────
    // This runs once when the component mounts so that when the user asks to
    // book an appointment the answer (external button vs inline form) is already
    // cached and can be rendered with ZERO additional waiting time.
    useEffect(() => {
        if (!agentUrl || !agentId) {
            // No website URL — definitely no external booking page
            preloadedBookingButtons.current = [];
            return;
        }

        let cancelled = false;

        const promise = fetch('/api/v2/chat/actions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                agentId,
                websiteUrl: agentUrl,
                query: 'book an appointment',
                previousAssistantMessage: '',
                shownImageUrls: [],
            }),
        })
            .then(r => r.json())
            .then((data): ButtonAction[] => {
                if (cancelled) return [];
                const bookingBtns: ButtonAction[] = (data.buttons || []).filter(
                    (b: ButtonAction) => b.actionType === 'booking' && !!b.href
                );
                preloadedBookingButtons.current = bookingBtns;
                if (bookingBtns.length > 0) setHasExternalBookingPage(true);
                return bookingBtns;
            })
            .catch((): ButtonAction[] => {
                if (!cancelled) preloadedBookingButtons.current = [];
                return [];
            });

        bookingButtonsPromise.current = promise;

        return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [agentId, agentUrl]);

    const messagesEndRef = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (messages.length > 0) {
            messagesEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" })
        }
    }, [messages, isLoading])

    const handleSubmit = async (text?: string) => {
        const content = (text ?? input).trim()
        if (!content || isLoading) return

        // Store the user's query for use in onFinish callback
        lastUserQueryRef.current = content;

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

    // ── Publish agent — marks agent active, future changes auto-sync via the script ──
    const publishAgent = async () => {
        setPublishStatus('loading')
        try {
            const res = await fetch(`/api/v2/agents/${agentId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'active' }),
            })
            if (!res.ok) throw new Error('Failed')
            setPublishStatus('success')
            setTimeout(() => {
                setPublishStatus('idle')
                setIsIntegrationModalOpen(false)
            }, 2000)
        } catch {
            setPublishStatus('error')
            setTimeout(() => setPublishStatus('idle'), 3000)
        }
    }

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
                @keyframes spin {
                  from { transform: rotate(0deg); }
                  to { transform: rotate(360deg); }
                }
                @keyframes shimmer {
                  0% { background-position: -200% center; }
                  100% { background-position: 200% center; }
                }
                @keyframes float {
                  0%, 100% { transform: translateY(0px); }
                  50% { transform: translateY(-8px); }
                }
                .scrollbar-hide::-webkit-scrollbar { display: none; }
                .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
            ` }} />
            <TextureOverlay />


            <div className="absolute inset-0 z-[1] pointer-events-none bg-[radial-gradient(#ffffff06_1px,transparent_1px)] [background-size:44px_44px] opacity-30" />

            {/* ── Pre-Chat Lead Capture Gate ── */}
            <AnimatePresence>
                {!preChatCompleted && (
                    <motion.div
                        key="prechat-gate"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, scale: 0.97 }}
                        transition={{ duration: 0.35 }}
                        className="absolute inset-0 z-[200] flex items-center justify-center px-4"
                        style={{ backdropFilter: 'blur(2px)' }}
                    >
                        <motion.div
                            initial={{ opacity: 0, y: 24, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -16, scale: 0.96 }}
                            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                            className="w-full max-w-md"
                            style={{
                                background: isLightBg
                                    ? 'rgba(255,255,255,0.92)'
                                    : 'rgba(15,15,23,0.88)',
                                backdropFilter: 'blur(32px) saturate(180%)',
                                borderRadius: '24px',
                                border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.18)}`,
                                boxShadow: isLightBg
                                    ? '0 24px 64px rgba(0,0,0,0.1), 0 0 0 1px rgba(255,255,255,0.8)'
                                    : `0 24px 64px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.04)`,
                                padding: '40px 36px 36px',
                            }}
                        >
                            {/* Logo + Title */}
                            <div className="flex flex-col items-center text-center mb-8">
                                {finalLogo ? (
                                    <div className="w-16 h-16 rounded-2xl overflow-hidden mb-4 shadow-lg flex items-center justify-center"
                                        style={{ background: '#fff', border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.15)}` }}>
                                        <img src={finalLogo} alt={formattedName} className="w-full h-full object-contain p-1" onError={() => setFaviconError(true)} />
                                    </div>
                                ) : (
                                    <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 shadow-lg"
                                        style={{ background: hexWithAlpha(theme.primaryColor, 0.12), border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.2)}` }}>
                                        <Bot className="w-8 h-8" style={{ color: theme.primaryColor }} />
                                    </div>
                                )}
                                <h2 className="text-xl font-bold mb-1" style={{ color: theme.textColor, fontFamily: brandFontFamily }}>
                                    Welcome to {formattedName}
                                </h2>
                                <p className="text-sm" style={{ color: theme.mutedTextColor }}>
                                    Please share your details to start the conversation.
                                </p>
                            </div>

                            {/* Fields */}
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-semibold mb-1.5 tracking-wide uppercase"
                                        style={{ color: theme.mutedTextColor }}>
                                        Your Name
                                    </label>
                                    <input
                                        type="text"
                                        value={preChatNameInput}
                                        onChange={e => setPreChatNameInput(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handlePreChatSubmit()}
                                        placeholder="e.g. Jane Smith"
                                        className="w-full px-4 py-3 rounded-xl text-[14px] outline-none transition-all"
                                        style={{
                                            background: isLightBg ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                                            border: `1.5px solid ${hexWithAlpha(theme.primaryColor, 0.2)}`,
                                            color: theme.textColor,
                                            fontFamily: bodyFontFamily,
                                        }}
                                        autoFocus
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1.5 tracking-wide uppercase"
                                        style={{ color: theme.mutedTextColor }}>
                                        Email Address
                                    </label>
                                    <input
                                        type="email"
                                        value={preChatEmailInput}
                                        onChange={e => setPreChatEmailInput(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handlePreChatSubmit()}
                                        placeholder="e.g. jane@email.com"
                                        className="w-full px-4 py-3 rounded-xl text-[14px] outline-none transition-all"
                                        style={{
                                            background: isLightBg ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
                                            border: `1.5px solid ${hexWithAlpha(theme.primaryColor, 0.2)}`,
                                            color: theme.textColor,
                                            fontFamily: bodyFontFamily,
                                        }}
                                    />
                                </div>

                                {preChatError && (
                                    <p className="text-xs font-medium" style={{ color: '#f87171' }}>
                                        {preChatError}
                                    </p>
                                )}

                                <motion.button
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={handlePreChatSubmit}
                                    disabled={preChatSubmitting}
                                    className="w-full py-3.5 rounded-xl text-[14px] font-bold tracking-wide mt-2 transition-all"
                                    style={{
                                        background: `linear-gradient(135deg, ${theme.primaryColor}, ${hexWithAlpha(theme.primaryColor, 0.75)})`,
                                        color: '#ffffff',
                                        boxShadow: `0 4px 20px ${hexWithAlpha(theme.primaryColor, 0.35)}`,
                                        opacity: preChatSubmitting ? 0.7 : 1,
                                    }}
                                >
                                    {preChatSubmitting ? 'Starting…' : 'Start Chat →'}
                                </motion.button>
                            </div>

                            <p className="text-center text-[11px] mt-5" style={{ color: theme.mutedTextColor, opacity: 0.5 }}>
                                Powered by Alenta AI · Your info is kept private
                            </p>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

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
                        "w-full max-w-6xl h-16 rounded-[24px] flex items-center px-4 md:px-6 gap-3 md:gap-6 transition-all duration-300 shadow-2xl relative overflow-hidden group"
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
                        {isPreview && !isAnonymousUser && (
                            <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                onClick={() => router.push(backHref)}
                                className="flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl border transition-all text-[11px] md:text-[12px] font-bold tracking-wider shadow-lg cursor-pointer"
                                style={{
                                    background: 'rgba(255,255,255,0.05)',
                                    borderColor: 'rgba(255,255,255,0.1)',
                                    color: theme.textColor,
                                }}
                            >
                                <LayoutGrid className="w-3.5 h-3.5 md:w-4 md:h-4" />
                                <span className="hidden sm:inline">DASHBOARD</span>
                            </motion.button>
                        )}

                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setIsCallModalOpen(true)}
                            className="flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl transition-all text-[11px] md:text-[12px] font-bold tracking-wider shadow-lg cursor-pointer"
                            style={{
                                background: 'rgba(255,255,255,0.05)',
                                color: '#22c55e',
                            }}
                        >
                            <Phone className="w-3.5 h-3.5 md:w-4 md:h-4" />
                            <span className="hidden sm:inline">CALL</span>
                        </motion.button>

                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => router.push(backHref)}
                            className="flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl transition-all text-[11px] md:text-[12px] font-bold tracking-wider shadow-lg cursor-pointer"
                            style={{
                                background: 'rgba(255,255,255,0.05)',
                                color: theme.mutedTextColor,
                            }}
                        >
                            <LayoutGrid className="w-3.5 h-3.5 md:w-4 md:h-4" />
                            <span className="hidden sm:inline">DASHBOARD</span>
                        </motion.button>

                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setIsUiControlsOpen(true)}
                            className="flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl transition-all text-[11px] md:text-[12px] font-bold tracking-wider shadow-lg cursor-pointer"
                            style={{
                                background: isUiControlsOpen ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.05)',
                                color: theme.textColor,
                            }}
                        >
                            <span>UI Controls</span>
                        </motion.button>

                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setIsIntegrationModalOpen(true)}
                            className="flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl border-0 transition-all text-[11px] md:text-[12px] font-bold tracking-wider shadow-lg"
                            style={{
                                background: 'linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)',
                                color: '#ffffff',
                                boxShadow: '0 4px 15px rgba(124,58,237,0.40)'
                            }}
                        >
                            <span>Integrate</span>
                        </motion.button>

                        <div className="w-[1px] h-6 mx-1 bg-white/10 hidden sm:block" />

                        <ThemeToggle className="w-9 h-9 md:w-10 md:h-10 rounded-2xl backdrop-blur-md transition-all flex items-center justify-center shrink-0 hover:bg-white/10" />
                    </div>
                </nav>
            </header>

            <Modal
                isOpen={isCallModalOpen}
                onClose={() => setIsCallModalOpen(false)}
                title={"Demo: Call Business"}
                className="max-w-md border-none"
            >
                <div className="p-8 flex flex-col items-center justify-center text-center space-y-6">
                    <div className="w-24 h-24 rounded-full bg-green-500/20 flex items-center justify-center animate-pulse">
                        <Phone className="w-10 h-10 text-green-500" />
                    </div>
                    <div>
                        <h3 className="text-2xl font-bold tracking-tight mb-2" style={{ color: theme.textColor }}>Calling {formattedName}...</h3>
                        <p className="text-sm opacity-70" style={{ color: theme.mutedTextColor }}>
                            This is a demo of the Call Business feature. In the future, this will initiate a voice call to the business using an AI voice agent or forward to their phone directly.
                        </p>
                    </div>
                    <Button 
                        onClick={() => setIsCallModalOpen(false)}
                        className="w-full h-12 rounded-xl mt-4 font-bold bg-zinc-800 hover:bg-zinc-700 text-white"
                    >
                        End Call Demo
                    </Button>
                </div>
            </Modal>

            <Modal
                isOpen={isIntegrationModalOpen}
                onClose={() => setIsIntegrationModalOpen(false)}
                title={""}
                className="max-w-2xl border-none"
            >
                {/* ── Premium Header Banner ── */}
                <div
                    className="relative overflow-hidden px-7 pt-7 pb-6 rounded-t-[28px]"
                    style={{ background: `linear-gradient(135deg, ${hexWithAlpha(theme.primaryColor, 0.18)} 0%, ${hexWithAlpha(theme.secondaryColor, 0.10)} 100%)` }}
                >
                    {/* Decorative glow blobs */}
                    <div className="absolute -top-8 -right-8 w-40 h-40 rounded-full blur-[60px] pointer-events-none opacity-30" style={{ background: theme.primaryColor }} />
                    <div className="absolute -bottom-4 left-10 w-24 h-24 rounded-full blur-[40px] pointer-events-none opacity-20" style={{ background: theme.secondaryColor }} />

                    <div className="relative z-10 flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div>
                                <div className="flex items-center gap-2 mb-0.5">
                                    <h2 className="text-[17px] font-black tracking-tight" style={{ color: theme.textColor }}>
                                        {isIntegrated ? 'Publish Agent' : 'Integrate Agent'}
                                    </h2>
                                    <Badge
                                        className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full border-0"
                                        style={{
                                            background: isIntegrated ? 'rgba(52,211,153,0.15)' : hexWithAlpha(theme.primaryColor, 0.15),
                                            color: isIntegrated ? '#34d399' : theme.primaryColor
                                        }}
                                    >
                                        {isIntegrated ? '● Live' : '● Draft'}
                                    </Badge>
                                </div>
                                <p className="text-[12px] font-medium" style={{ color: theme.mutedTextColor }}>
                                    Embed your AI agent anywhere in minutes
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── Body ── */}
                <div className="px-7 pb-7 pt-5 space-y-5">

                    {/* Code block */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Code className="w-3.5 h-3.5" style={{ color: theme.mutedTextColor }} />
                                <span className="text-[11px] font-black uppercase tracking-[0.12em]" style={{ color: theme.mutedTextColor }}>Embed Snippet</span>
                            </div>
                            <AnimatePresence mode="wait">
                                {isCopied ? (
                                    <motion.div
                                        key="copied"
                                        initial={{ opacity: 0, scale: 0.8 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: 0.8 }}
                                        className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-black uppercase tracking-widest"
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Copied!
                                    </motion.div>
                                ) : (
                                    <motion.span key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                                        className="text-[10px] font-semibold" style={{ color: theme.mutedTextColor }}
                                    >
                                        Click to copy
                                    </motion.span>
                                )}
                            </AnimatePresence>
                        </div>

                        <div className="relative group cursor-pointer" onClick={copyToClipboard}>
                            {/* Traffic-light dots */}
                            <div className="absolute top-0 left-0 right-0 h-9 flex items-center px-4 gap-1.5 rounded-t-2xl z-10"
                                style={{ background: 'rgba(0,0,0,0.5)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}
                            >
                                <div className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
                                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
                                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/70" />
                                <span className="ml-2 text-[10px] font-mono" style={{ color: 'rgba(255,255,255,0.3)' }}>widget.js</span>
                            </div>
                            <pre
                                className="pt-10 pb-5 px-5 rounded-2xl overflow-x-auto text-[12.5px] leading-[1.85] border transition-all duration-300 group-hover:border-white/20"
                                style={{
                                    background: 'rgba(0,0,0,0.6)',
                                    backdropFilter: 'blur(20px)',
                                    border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.12)}`,
                                    fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', ui-monospace, monospace",
                                }}
                            >
                                <code>
                                    {/* Comment */}
                                    <span style={{ color: '#6b7280' }}>{'<!-- Alenta AI Agent Embed -->'}</span>{'\n'}
                                    {/* Opening tag */}
                                    <span style={{ color: '#93c5fd' }}>{'<script'}</span>{'\n'}
                                    {'  '}<span style={{ color: '#86efac' }}>{'src'}</span><span style={{ color: '#cbd5e1' }}>{'='}</span><span style={{ color: '#fde68a' }}>{`"${origin}/widget.js"`}</span>{'\n'}
                                    {'  '}<span style={{ color: '#86efac' }}>{'data-agent-id'}</span><span style={{ color: '#cbd5e1' }}>{'='}</span><span style={{ color: '#fde68a' }}>{`"${agentId}"`}</span>{'\n'}
                                    {'  '}<span style={{ color: '#86efac' }}>{'data-primary-color'}</span><span style={{ color: '#cbd5e1' }}>{'='}</span><span style={{ color: '#fde68a' }}>{`"${primaryColor || '#8C36D1'}"`}</span>{'\n'}
                                    {'  '}<span style={{ color: '#c4b5fd' }}>{'defer'}</span>{'\n'}
                                    <span style={{ color: '#93c5fd' }}>{'>'}{'</script>'}</span>
                                </code>
                            </pre>
                            {/* Hover copy overlay */}
                            <motion.div
                                className="absolute inset-0 rounded-2xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                                style={{ background: hexWithAlpha(theme.primaryColor, 0.08) }}
                            >
                                <div
                                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm shadow-2xl"
                                    style={{ background: theme.accentGradient, color: '#fff' }}
                                >
                                    <Copy className="w-4 h-4" />
                                    Copy snippet
                                </div>
                            </motion.div>
                        </div>

                        <div className="flex items-center gap-2 px-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <p className="text-[11px] font-medium" style={{ color: theme.mutedTextColor }}>
                                Paste just before the closing <code className="font-mono bg-white/10 px-1.5 py-0.5 rounded text-[10px]">&lt;/body&gt;</code> tag of your site.
                            </p>
                        </div>
                    </div>

                    {/* Steps */}
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 mb-3">
                            <Terminal className="w-3.5 h-3.5" style={{ color: theme.mutedTextColor }} />
                            <span className="text-[11px] font-black uppercase tracking-[0.12em]" style={{ color: theme.mutedTextColor }}>Setup Steps</span>
                        </div>
                        {[
                            { icon: Copy, label: 'Copy snippet', desc: 'Click the code block above — it copies instantly to your clipboard.' },
                            { icon: Code, label: 'Paste into site', desc: 'Drop it just before </body> in your HTML, CMS, or template.' },
                            { icon: Zap, label: 'Go live', desc: 'Your AI agent appears on your site immediately — no build step needed.' },
                        ].map(({ icon: Icon, label, desc }, i) => (
                            <div
                                key={i}
                                className="flex items-start gap-4 p-4 rounded-2xl border transition-all duration-200 hover:border-white/10"
                                style={{
                                    background: hexWithAlpha(theme.primaryColor, 0.04),
                                    borderColor: hexWithAlpha(theme.primaryColor, 0.08),
                                }}
                            >
                                <div
                                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-[12px] font-black"
                                    style={{ background: hexWithAlpha(theme.primaryColor, 0.15), color: theme.primaryColor }}
                                >
                                    <Icon className="w-4 h-4" />
                                </div>
                                <div>
                                    <p className="text-[13px] font-bold mb-0.5" style={{ color: theme.textColor }}>{label}</p>
                                    <p className="text-[12px] leading-relaxed" style={{ color: theme.mutedTextColor }}>{desc}</p>
                                </div>
                                <div className="ml-auto shrink-0 mt-0.5">
                                    <div
                                        className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-black"
                                        style={{ background: hexWithAlpha(theme.primaryColor, 0.12), color: theme.primaryColor }}
                                    >
                                        {i + 1}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Footer CTA */}
                    {/* Publish error state */}
                    {publishStatus === 'error' && (
                        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-[12px] font-semibold">
                            Something went wrong. Please try again.
                        </div>
                    )}

                    <div className="flex items-center justify-between pt-4 mt-1 border-t border-white/[0.07]">
                        {/* Left: copy snippet helper */}
                        <button
                            onClick={copyToClipboard}
                            className="flex items-center gap-1.5 text-[11px] font-semibold transition-all duration-150 hover:opacity-100 opacity-60"
                            style={{ color: 'rgba(255,255,255,0.8)' }}
                        >
                            {isCopied
                                ? <><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /><span className="text-emerald-400">Copied! </span></>
                                : <><Copy className="w-3.5 h-3.5" /><span>Copy snippet</span></>
                            }
                        </button>

                        {/* Right: Close + Publish */}
                        <div className="flex items-center gap-2">
                            <Button
                                variant="ghost"
                                className="h-9 px-4 rounded-xl text-[12px] font-semibold transition-all"
                                style={{ color: 'rgba(255,255,255,0.45)' }}
                                onClick={() => { setIsIntegrationModalOpen(false); setPublishStatus('idle') }}
                                disabled={publishStatus === 'loading'}
                            >
                                Close
                            </Button>
                            <Button
                                className="h-9 px-5 rounded-xl text-[12px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all duration-200 hover:opacity-90 active:scale-95 disabled:opacity-60"
                                style={{
                                    background: 'linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)',
                                    color: '#ffffff',
                                    boxShadow: '0 4px 18px rgba(124,58,237,0.45)',
                                }}
                                onClick={publishAgent}
                                disabled={publishStatus === 'loading' || publishStatus === 'success'}
                            >
                                {publishStatus === 'loading' && <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />Publishing...</>}
                                {publishStatus === 'success' && <><Check className="w-3.5 h-3.5" />Published!</>}
                                {(publishStatus === 'idle' || publishStatus === 'error') && <><Rocket className="w-3.5 h-3.5" />Publish</>}
                            </Button>
                        </div>
                    </div>
                </div>
            </Modal>

            {/* ── UI Controls Slide-Over Drawer ── */}
            {isUiControlsOpen && (
                <motion.div
                    key="ui-controls-overlay"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[200]"
                    onClick={() => setIsUiControlsOpen(false)}
                    style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}
                />
            )}
            <motion.div
                initial={false}
                animate={isUiControlsOpen ? { x: 0, opacity: 1 } : { x: '100%', opacity: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                className="fixed top-0 right-0 bottom-0 z-[201] w-full max-w-[360px] flex flex-col"
                style={{
                    background: '#0d0e17',
                    borderLeft: `1px solid rgba(255,255,255,0.07)`,
                    boxShadow: '-24px 0 80px rgba(0,0,0,0.7)',
                }}
            >
                {/* Drawer Header */}
                <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-white/6">
                    <div className="flex items-center gap-2.5">
                        <div
                            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                            style={{ background: `linear-gradient(135deg, ${theme.primaryColor}30 0%, ${theme.secondaryColor}20 100%)`, border: `1px solid ${theme.primaryColor}35` }}
                        >
                            <svg className="w-3.5 h-3.5" style={{ color: theme.primaryColor }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                            </svg>
                        </div>
                        <div>
                            <h3 className="text-[13px] font-bold text-white tracking-tight leading-none">Appearance</h3>
                            <p className="text-[10px] text-white/35 mt-0.5">Customise how your chat looks</p>
                        </div>
                    </div>
                    <motion.button
                        whileHover={{ scale: 1.08 }}
                        whileTap={{ scale: 0.92 }}
                        onClick={() => setIsUiControlsOpen(false)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-white/30 hover:text-white/60 hover:bg-white/8 transition-all"
                    >
                        <X className="w-3.5 h-3.5" />
                    </motion.button>
                </div>

                {/* Drawer Body */}
                <div className="flex-1 overflow-hidden px-3 py-3">
                    <AgentInterfacePanel
                        agent={{
                            id: agentId,
                            name: agentName,
                            website_url: agentUrl,
                            settings: {
                                ...(agentSettings || {}),
                                displayName: agentSettings?.displayName || agentName,
                                primaryColor: agentSettings?.primaryColor || primaryColor,
                                secondaryColor: agentSettings?.secondaryColor || secondaryColor,
                                backgroundColor: agentSettings?.backgroundColor || bgColor,
                                fontFamily: agentSettings?.fontFamily || fontFamily,
                            }
                        }}
                        onSaved={() => {
                            router.refresh();
                        }}
                    />
                </div>
            </motion.div>
            <main className={cn(
                "flex-1 w-full mx-auto relative z-10 h-full flex flex-col",
                messages.length === 0 ? "overflow-y-auto" : "pt-20 md:pt-28 justify-start pb-20"
            )}>
                <AnimatePresence mode="wait">
                    {messages.length === 0 ? (
                        <motion.div
                            key="empty-state"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.4 }}
                            className="w-full min-h-full flex flex-col items-center justify-center px-5 pt-28 pb-16"
                        >
                            {/* ── Subtle brand atmosphere ── */}
                            <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
                                <div className="absolute top-0 left-0 right-0 h-80"
                                    style={{ background: `linear-gradient(180deg, ${hexWithAlpha(theme.primaryColor, isLightBg ? 0.06 : 0.1)} 0%, transparent 100%)` }}
                                />
                                <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full blur-3xl"
                                    style={{ background: `radial-gradient(ellipse, ${hexWithAlpha(theme.primaryColor, isLightBg ? 0.07 : 0.12)} 0%, transparent 70%)` }}
                                />
                            </div>

                            {/* ── Content ── */}
                            <div className="relative z-10 w-full max-w-3xl mx-auto flex flex-col items-center">

                                {/* Logo */}
                                <motion.div
                                    className="relative mb-7"
                                    initial={{ scale: 0.8, opacity: 0, y: -8 }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    transition={{ duration: 0.6, ease: [0.34, 1.3, 0.64, 1] }}
                                >
                                    <div className="absolute inset-0 rounded-3xl blur-2xl scale-110"
                                        style={{ background: hexWithAlpha(theme.primaryColor, 0.25) }}
                                    />
                                    <div className="relative w-[76px] h-[76px] rounded-3xl bg-white shadow-2xl flex items-center justify-center p-3.5"
                                        style={{ boxShadow: `0 0 0 1px ${hexWithAlpha(theme.primaryColor, 0.15)}, 0 20px 60px rgba(0,0,0,0.18), 0 0 40px ${hexWithAlpha(theme.primaryColor, 0.15)}` }}
                                    >
                                        {finalLogo ? (
                                            <img src={finalLogo} alt="" className="w-full h-full object-contain" onError={() => setFaviconError(true)} />
                                        ) : (
                                            <Bot className="w-10 h-10" style={{ color: theme.primaryColor }} />
                                        )}
                                    </div>
                                </motion.div>

                                {/* Heading */}
                                <motion.div
                                    className="text-center mb-10"
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: 0.08, duration: 0.55 }}
                                >
                                    <h1 className="mb-3" style={{ fontFamily: baseFontFamily }}>
                                        <span
                                            className={cn('block', isScriptFont ? 'font-[400]' : 'font-extrabold')}
                                            style={{
                                                fontFamily: brandFontFamily,
                                                fontSize: 'clamp(30px, 5.5vw, 52px)',
                                                letterSpacing: isScriptFont ? '0.01em' : '-0.03em',
                                                lineHeight: 1.05,
                                                color: theme.textColor,
                                            }}
                                        >
                                            {formattedName.split(' ').map((word, wi) => (
                                                <span
                                                    key={wi}
                                                    style={wi > 0 ? {
                                                        color: theme.primaryColor,
                                                        filter: isLightBg ? 'none' : 'brightness(2) saturate(0.8)',
                                                    } : {}}
                                                >
                                                    {wi > 0 ? ' ' : ''}{word}
                                                </span>
                                            ))}
                                        </span>
                                    </h1>
                                    <p
                                        className="text-[16px] md:text-[17px] leading-relaxed max-w-md mx-auto"
                                        style={{ color: theme.mutedTextColor, fontFamily: baseFontFamily }}
                                    >
                                        {_welcomeMessage || 'Ask me anything — I\'m here to help you.'}
                                    </p>
                                </motion.div>

                                {/* ── Main input bar ── */}
                                <motion.div
                                    className="w-full mb-5"
                                    initial={{ opacity: 0, y: 16, scale: 0.98 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    transition={{ delay: 0.16, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                                >
                                    <PromptInput
                                        value={input}
                                        onValueChange={setInput}
                                        isLoading={isLoading}
                                        onSubmit={() => handleSubmit()}
                                        className="p-0 border-none bg-transparent shadow-none"
                                    >
                                        <div
                                            className="w-full flex items-stretch gap-3 px-5 py-3 rounded-2xl transition-all"
                                            style={{
                                                background: isLightBg ? '#ffffff' : 'rgba(255,255,255,0.06)',
                                                border: `1.5px solid ${hexWithAlpha(theme.primaryColor, isLightBg ? 0.2 : 0.18)}`,
                                                boxShadow: isLightBg
                                                    ? `0 4px 24px rgba(0,0,0,0.08), 0 0 0 4px ${hexWithAlpha(theme.primaryColor, 0.04)}`
                                                    : `0 4px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.06)`,
                                            }}
                                        >
                                            <div className="relative flex-1 min-w-0 flex items-center">
                                                <PromptInputTextarea
                                                    className="w-full bg-transparent border-none shadow-none focus-visible:ring-0 font-normal p-0 resize-none max-h-[120px] [&::-webkit-scrollbar]:hidden self-center"
                                                    style={{
                                                        color: theme.textColor,
                                                        fontFamily: bodyFontFamily,
                                                        fontSize: '15px',
                                                        lineHeight: '24px',
                                                        minHeight: '40px',
                                                    }}
                                                    placeholder=""
                                                />
                                                {!input && (
                                                    <div
                                                        className="absolute inset-0 pointer-events-none select-none flex items-center"
                                                        style={{
                                                            color: theme.mutedTextColor,
                                                            opacity: 0.5,
                                                            fontFamily: baseFontFamily,
                                                            fontSize: '15px',
                                                            lineHeight: '40px',
                                                        }}
                                                    >
                                                        <ClientTextLoop agentName={agentName} />
                                                    </div>
                                                )}
                                            </div>
                                            <PromptInputActions className="p-0 m-0 flex-shrink-0">
                                                <PromptInputAction tooltip={isLoading ? 'Thinking…' : 'Send'}>
                                                    <motion.button
                                                        type="button"
                                                        whileHover={{ scale: 1.08 }}
                                                        whileTap={{ scale: 0.92 }}
                                                        onClick={() => handleSubmit()}
                                                        disabled={!input.trim() && !isLoading}
                                                        className="w-10 h-10 rounded-xl flex items-center justify-center border-none outline-none"
                                                        style={{
                                                            background: !input.trim() && !isLoading
                                                                ? hexWithAlpha(theme.primaryColor, 0.12)
                                                                : theme.accentGradient,
                                                            boxShadow: !input.trim() && !isLoading
                                                                ? 'none'
                                                                : `0 4px 20px ${hexWithAlpha(theme.primaryColor, 0.5)}`,
                                                            opacity: !input.trim() && !isLoading ? 0.5 : 1,
                                                            transition: 'all 0.2s ease',
                                                        }}
                                                    >
                                                        {isLoading
                                                            ? <div className="w-2.5 h-2.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                                                            : <Send className="w-4 h-4 text-white" />}
                                                    </motion.button>
                                                </PromptInputAction>
                                            </PromptInputActions>
                                        </div>
                                    </PromptInput>
                                </motion.div>

                                {/* ── Suggestion chips ── */}
                                {suggestedQuestions.length > 0 && (
                                    <motion.div
                                        className="flex flex-wrap justify-center gap-2.5 w-full"
                                        initial={{ opacity: 0, y: 8 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: 0.28, duration: 0.45 }}
                                    >
                                        {suggestedQuestions.map((q, i) => (
                                            <motion.button
                                                key={i}
                                                initial={{ opacity: 0, scale: 0.93 }}
                                                animate={{ opacity: 1, scale: 1 }}
                                                transition={{ delay: 0.32 + i * 0.05 }}
                                                whileHover={{ scale: 1.04, y: -2 }}
                                                whileTap={{ scale: 0.97 }}
                                                onClick={() => handleSubmit(q)}
                                                className="group flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-medium border transition-all duration-200"
                                                style={{
                                                    background: hexWithAlpha(theme.primaryColor, 0.07),
                                                    borderColor: hexWithAlpha(theme.primaryColor, 0.2),
                                                    color: theme.textColor,
                                                    fontFamily: baseFontFamily,
                                                }}
                                                onMouseEnter={e => {
                                                    (e.currentTarget as HTMLElement).style.background = hexWithAlpha(theme.primaryColor, 0.14)
                                                    ;(e.currentTarget as HTMLElement).style.borderColor = hexWithAlpha(theme.primaryColor, 0.35)
                                                }}
                                                onMouseLeave={e => {
                                                    (e.currentTarget as HTMLElement).style.background = hexWithAlpha(theme.primaryColor, 0.07)
                                                    ;(e.currentTarget as HTMLElement).style.borderColor = hexWithAlpha(theme.primaryColor, 0.2)
                                                }}
                                            >
                                                <Sparkles className="w-3 h-3 flex-shrink-0" style={{ color: theme.primaryColor }} />
                                                {q}
                                            </motion.button>
                                        ))}
                                    </motion.div>
                                )}

                                {/* Footer */}
                                <motion.p
                                    className="mt-10 text-[10px] uppercase tracking-[0.2em] font-semibold"
                                    style={{ color: theme.mutedTextColor, opacity: 0.3, fontFamily: baseFontFamily }}
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 0.3 }}
                                    transition={{ delay: 0.8 }}
                                >
                                    Powered by Alenta AI
                                </motion.p>

                            </div>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="message-list"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="flex-1 overflow-y-auto scrollbar-hide px-3 md:px-6"
                        >
                            <div className="max-w-5xl w-full mx-auto space-y-10 pb-12 pt-4">
                                {messages.filter(m => m.role !== 'assistant' || m.content.trim().length > 0).map((m) => (
                                    <motion.div
                                        key={m.id}
                                        initial={{ opacity: 0, y: 12, scale: 0.98 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                                        className={cn("flex w-full group/msg", m.role === 'user' ? "justify-end" : "justify-start")}
                                    >
                                        <div className={cn(
                                            "relative flex items-start",
                                            m.role === 'user'
                                                ? "flex-row-reverse max-w-[85%] sm:max-w-[78%]"
                                                : "flex-row max-w-[85%] sm:max-w-[78%] md:max-w-full"
                                        )}>
                                            {m.role === 'assistant' && (
                                                <motion.div
                                                    whileHover={{ rotate: 0, scale: 1.06 }}
                                                    className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center shrink-0 shadow-2xl ring-1 ring-white/20 mr-4 mt-1 p-2 transition-transform"
                                                    style={{ transform: 'rotate(-3deg)', boxShadow: `0 8px 24px ${hexWithAlpha(theme.primaryColor, 0.25)}, 0 2px 8px rgba(0,0,0,0.3)` }}
                                                >
                                                    {finalLogo ? (
                                                        <img src={finalLogo} alt="" className="w-full h-full object-contain" onError={() => setFaviconError(true)} />
                                                    ) : (
                                                        <Bot className="w-5 h-5" style={{ color: theme.primaryColor }} />
                                                    )}
                                                </motion.div>
                                            )}

                                            <div className="flex flex-col gap-2 min-w-0 flex-1">
                                                <div
                                                    className={cn(
                                                        "px-5 py-4 text-base leading-[1.75] relative transition-all duration-300 w-fit",
                                                        bubbleRadius,
                                                        m.role === 'user' ? "rounded-tr-sm ml-auto" : "rounded-tl-sm border"
                                                    )}
                                                    style={m.role === 'user' ? {
                                                        background: theme.accentGradient,
                                                        color: theme.userBubbleText,
                                                        fontFamily: bodyFontFamily,
                                                        boxShadow: `0 4px 20px ${hexWithAlpha(theme.primaryColor, 0.35)}, 0 1px 3px rgba(0,0,0,0.2)`,
                                                    } : {
                                                        background: hexWithAlpha(theme.surfaceColor, 0.82),
                                                        backdropFilter: 'blur(30px) saturate(180%)',
                                                        border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.18)}`,
                                                        color: theme.textColor,
                                                        fontFamily: bodyFontFamily,
                                                        boxShadow: `0 2px 16px rgba(0,0,0,0.15), inset 0 1px 0 rgba(255,255,255,0.04)`,
                                                    }}
                                                >
                                                    {m.role === 'assistant' ? (
                                                        <>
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
                                                            {/* Render buttons + appointment form from messageActions */}
                                                            {(() => {
                                                                const actions = messageActions.get(m.id);
                                                                const isFormDismissed = dismissedForms.has(m.id);
                                                                return (
                                                                    <>
                                                                        {actions?.buttons && actions.buttons.length > 0 && (
                                                                            <div className="mt-4 flex flex-wrap gap-2">
                                                                                {actions.buttons.map((button: ButtonAction, idx: number) => (
                                                                                    <ActionButton key={idx} button={button} primaryColor={theme.primaryColor} />
                                                                                ))}
                                                                            </div>
                                                                        )}
                                                                    </>
                                                                );
                                                            })()}
                                                        </>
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

                                                {/* ── Appointment form or Calendar widget ── */}
                                                {m.role === 'assistant' && (() => {
                                                    const actions = messageActions.get(m.id);
                                                    const isFormDismissed = dismissedForms.has(m.id);
                                                    const hasExternalBookingBtn = actions?.buttons?.some(
                                                        (b: ButtonAction) => b.actionType === 'booking' && !!b.href
                                                    );
                                                    if (!actions?.showAppointmentForm || isFormDismissed || hasExternalBookingBtn) return null;
                                                    
                                                    if (actions.calendarUrl) {
                                                        return (
                                                            <div className="w-full max-w-[360px] relative mt-4 overflow-hidden rounded-xl border border-white/10 shadow-xl bg-black/10">
                                                                <button 
                                                                    onClick={() => setDismissedForms(prev => new Set([...prev, m.id]))}
                                                                    className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/40 text-white/70 hover:text-white backdrop-blur-md transition-colors"
                                                                >
                                                                    <X size={14} />
                                                                </button>
                                                                <iframe 
                                                                    src={actions.calendarUrl} 
                                                                    className="w-full h-[500px] border-0"
                                                                    title="Book Appointment"
                                                                />
                                                            </div>
                                                        );
                                                    }

                                                    return (
                                                        <div className="w-full max-w-[360px]">
                                                            <AppointmentFormCard
                                                                agentId={agentId}
                                                                conversationId={conversationIdRef.current}
                                                                agentName={agentName}
                                                                theme={{
                                                                    primaryColor: theme.primaryColor,
                                                                    secondaryColor: theme.secondaryColor || theme.primaryColor,
                                                                    surfaceColor: 'rgba(255,255,255,0.06)',
                                                                    textColor: isEffectivelyLight ? '#1a1a2e' : '#ffffff',
                                                                    mutedTextColor: isEffectivelyLight ? 'rgba(30,30,60,0.55)' : 'rgba(255,255,255,0.45)',
                                                                    accentGradient: theme.accentGradient || `linear-gradient(135deg, ${theme.primaryColor}, ${theme.primaryColor}cc)`,
                                                                    glassColor: isEffectivelyLight
                                                                        ? 'rgba(255,255,255,0.92)'
                                                                        : 'rgba(15,15,30,0.85)',
                                                                }}
                                                                serviceName={appointmentServiceNameRef.current || 'Appointment'}
                                                                fieldConfig={agentSettings?.appointmentFields}
                                                                onDismiss={() => setDismissedForms(prev => new Set([...prev, m.id]))}
                                                            />
                                                        </div>
                                                    );
                                                })()}

                                                {/* Images Strip */}
                                                {m.role === 'assistant' && (() => {
                                                    const actions = messageActions.get(m.id);
                                                    if (!actions?.images || actions.images.length === 0) return null;

                                                    return (
                                                        <div className="mt-1 w-full max-w-full relative animate-in fade-in slide-in-from-bottom-2 duration-300 md:hidden">
                                                            <div className="flex gap-3 overflow-x-auto pb-3 pt-1 custom-scrollbar px-1" style={{ scrollbarWidth: 'thin' }}>
                                                                {actions.images.map((image: PageImage, idx: number) => (
                                                                    <button
                                                                        key={idx}
                                                                        className="shrink-0 w-60 rounded-xl overflow-hidden shadow-sm hover:shadow-md cursor-zoom-in hover:scale-[1.02] transition-all duration-200 active:scale-95 focus:outline-none focus:ring-2 focus:ring-primary/50 bg-white/5 border border-white/10 flex flex-col items-center justify-center p-1"
                                                                        onClick={() => setLightboxImage(image)}
                                                                        aria-label={image.alt || image.title || `Photo ${idx + 1}`}
                                                                    >
                                                                        <MessageImage image={image} className="h-40 object-cover w-full rounded-lg bg-black/10" />
                                                                        {(image.title || image.alt) && (
                                                                            <span className="text-[11px] mt-2 mb-1 px-2 w-full truncate text-center text-slate-500 dark:text-slate-400">
                                                                                {image.title || image.alt}
                                                                            </span>
                                                                        )}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    );
                                                })()}

                                                {/* ── Follow-up Question Bubbles ── */}
                                                {m.role === 'assistant' && (() => {
                                                    const actions = messageActions.get(m.id);
                                                    const qs = actions?.followUpQuestions;
                                                    // Only show on the very last assistant message to avoid clutter
                                                    const isLastAssistant = messages.filter(x => x.role === 'assistant').at(-1)?.id === m.id;
                                                    if (!qs || qs.length === 0 || !isLastAssistant) return null;
                                                    return (
                                                        <div className="mt-3 flex flex-col gap-2 animate-in fade-in slide-in-from-bottom-3 duration-500 md:hidden">
                                                            {/* Label */}
                                                            <div className="flex items-center gap-1.5 mb-0.5">
                                                                <Sparkles
                                                                    className="w-3 h-3 shrink-0"
                                                                    style={{ color: theme.primaryColor, opacity: 0.7 }}
                                                                />
                                                                <span
                                                                    className="text-[10px] font-black uppercase tracking-[0.15em]"
                                                                    style={{ color: theme.mutedTextColor, opacity: 0.5 }}
                                                                >
                                                                    You might also ask
                                                                </span>
                                                            </div>

                                                            {/* Bubbles */}
                                                            {qs.map((q, qi) => (
                                                                <motion.button
                                                                    key={qi}
                                                                    initial={{ opacity: 0, x: -10, scale: 0.96 }}
                                                                    animate={{ opacity: 1, x: 0, scale: 1 }}
                                                                    transition={{ delay: 0.08 + qi * 0.08, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                                                                    whileHover={{ scale: 1.02, x: 3 }}
                                                                    whileTap={{ scale: 0.97 }}
                                                                    onClick={() => handleSubmit(q)}
                                                                    className="group flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-left w-fit max-w-[92%] transition-all duration-200 text-[13px] font-medium"
                                                                    style={{
                                                                        background: hexWithAlpha(theme.primaryColor, 0.07),
                                                                        border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.18)}`,
                                                                        color: theme.textColor,
                                                                        fontFamily: bodyFontFamily,
                                                                        boxShadow: `0 2px 8px rgba(0,0,0,0.08)`,
                                                                    }}
                                                                    onMouseEnter={e => {
                                                                        (e.currentTarget as HTMLElement).style.background = hexWithAlpha(theme.primaryColor, 0.14);
                                                                        (e.currentTarget as HTMLElement).style.borderColor = hexWithAlpha(theme.primaryColor, 0.32);
                                                                        (e.currentTarget as HTMLElement).style.boxShadow = `0 4px 16px ${hexWithAlpha(theme.primaryColor, 0.18)}`;
                                                                    }}
                                                                    onMouseLeave={e => {
                                                                        (e.currentTarget as HTMLElement).style.background = hexWithAlpha(theme.primaryColor, 0.07);
                                                                        (e.currentTarget as HTMLElement).style.borderColor = hexWithAlpha(theme.primaryColor, 0.18);
                                                                        (e.currentTarget as HTMLElement).style.boxShadow = `0 2px 8px rgba(0,0,0,0.08)`;
                                                                    }}
                                                                >
                                                                    <span
                                                                        className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-black transition-all duration-200"
                                                                        style={{
                                                                            background: hexWithAlpha(theme.primaryColor, 0.15),
                                                                            color: theme.primaryColor,
                                                                        }}
                                                                    >
                                                                        {qi + 1}
                                                                    </span>
                                                                    <span className="leading-snug">{q}</span>
                                                                    <svg
                                                                        className="w-3.5 h-3.5 ml-auto shrink-0 opacity-0 group-hover:opacity-60 -translate-x-1 group-hover:translate-x-0 transition-all duration-200"
                                                                        style={{ color: theme.primaryColor }}
                                                                        fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}
                                                                    >
                                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                                                                    </svg>
                                                                </motion.button>
                                                            ))}
                                                        </div>
                                                    );
                                                })()}
                                            </div>

                                            {/* Desktop: right panel — gallery + follow-up questions. Hidden on mobile. */}
                                            {m.role === 'assistant' && (() => {
                                                const actions = messageActions.get(m.id);
                                                const hasImages = (actions?.images?.length ?? 0) > 0;
                                                const qs = actions?.followUpQuestions ?? [];
                                                const isLastAssistant = messages.filter(x => x.role === 'assistant').at(-1)?.id === m.id;
                                                const hasFollowUp = qs.length > 0 && isLastAssistant;
                                                if (!hasImages && !hasFollowUp) return null;
                                                return (
                                                    <div
                                                        className="hidden md:flex flex-col ml-6 w-72 shrink-0 animate-in fade-in slide-in-from-right-3 duration-500 self-start gap-4"
                                                        style={{ marginTop: '2px' }}
                                                    >
                                                        {/* ── Gallery section ── */}
                                                        {hasImages && (
                                                            <div className="flex flex-col">
                                                                {/* Gallery header */}
                                                                <div className="flex items-center gap-1.5 mb-2.5 px-0.5">
                                                                    <div
                                                                        className="w-[3px] h-3.5 rounded-full shrink-0"
                                                                        style={{ background: theme.accentGradient }}
                                                                    />
                                                                    <span
                                                                        className="text-[10px] font-black uppercase tracking-[0.16em]"
                                                                        style={{ color: theme.mutedTextColor, opacity: 0.65 }}
                                                                    >
                                                                        Gallery
                                                                    </span>
                                                                    <span
                                                                        className="ml-auto text-[9px] font-semibold tabular-nums"
                                                                        style={{ color: theme.mutedTextColor, opacity: 0.35 }}
                                                                    >
                                                                        {actions!.images!.length} photos
                                                                    </span>
                                                                </div>
                                                                {/* Scroll container */}
                                                                <div className="relative">
                                                                    <div
                                                                        className="flex flex-col gap-2 max-h-[300px] overflow-y-auto scrollbar-hide"
                                                                        style={{ scrollbarWidth: 'none' }}
                                                                    >
                                                                        {actions!.images!.map((image: PageImage, idx: number) => (
                                                                            <button
                                                                                key={idx}
                                                                                className="group/img shrink-0 w-full rounded-2xl overflow-hidden cursor-zoom-in transition-all duration-300 focus:outline-none text-left"
                                                                                style={{
                                                                                    background: hexWithAlpha(theme.surfaceColor, 0.55),
                                                                                    border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.14)}`,
                                                                                    boxShadow: `0 4px 16px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.04)`,
                                                                                }}
                                                                                onClick={() => setLightboxImage(image)}
                                                                                aria-label={image.alt || image.title || `Photo ${idx + 1}`}
                                                                            >
                                                                                <div className="relative overflow-hidden" style={{ aspectRatio: '4/3' }}>
                                                                                    <MessageImage
                                                                                        image={image}
                                                                                        className="w-full h-full object-cover transition-transform duration-500 group-hover/img:scale-[1.07]"
                                                                                    />
                                                                                    <div
                                                                                        className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity duration-200"
                                                                                        style={{ background: 'rgba(0,0,0,0.32)' }}
                                                                                    >
                                                                                        <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.18)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.28)' }}>
                                                                                            <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
                                                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M11 8v6M8 11h6" />
                                                                                            </svg>
                                                                                        </div>
                                                                                    </div>
                                                                                </div>
                                                                                {(image.title || image.alt) && (
                                                                                    <div className="px-3 py-2" style={{ borderTop: `1px solid ${hexWithAlpha(theme.primaryColor, 0.07)}` }}>
                                                                                        <p className="text-[11px] font-medium leading-snug line-clamp-1" style={{ color: theme.mutedTextColor, fontFamily: bodyFontFamily }}>
                                                                                            {image.title || image.alt}
                                                                                        </p>
                                                                                    </div>
                                                                                )}
                                                                            </button>
                                                                        ))}
                                                                        <div className="h-2 shrink-0" />
                                                                    </div>
                                                                    {actions!.images!.length > 2 && (
                                                                        <div
                                                                            className="absolute bottom-0 left-0 right-0 h-10 pointer-events-none rounded-b-2xl"
                                                                            style={{ background: `linear-gradient(to bottom, transparent, ${hexWithAlpha(theme.backgroundColor || '#030406', 0.88)})` }}
                                                                        />
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* ── Follow-up questions section ── */}
                                                        {hasFollowUp && (
                                                            <div className="flex flex-col">
                                                                {/* Section header */}
                                                                <div className="flex items-center gap-1.5 mb-2.5 px-0.5">
                                                                    <Sparkles className="w-3 h-3 shrink-0" style={{ color: theme.primaryColor, opacity: 0.7 }} />
                                                                    <span
                                                                        className="text-[10px] font-black uppercase tracking-[0.15em]"
                                                                        style={{ color: theme.mutedTextColor, opacity: 0.65 }}
                                                                    >
                                                                        Ask next
                                                                    </span>
                                                                </div>

                                                                {/* Question cards */}
                                                                <div className="flex flex-col gap-2">
                                                                    {qs.map((q, qi) => (
                                                                        <motion.button
                                                                            key={qi}
                                                                            initial={{ opacity: 0, y: 8 }}
                                                                            animate={{ opacity: 1, y: 0 }}
                                                                            transition={{ delay: 0.1 + qi * 0.07, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                                                                            whileHover={{ scale: 1.02 }}
                                                                            whileTap={{ scale: 0.97 }}
                                                                            onClick={() => handleSubmit(q)}
                                                                            className="group/q w-full text-left flex items-start gap-2.5 px-3.5 py-3 rounded-2xl transition-all duration-200 focus:outline-none"
                                                                            style={{
                                                                                background: hexWithAlpha(theme.surfaceColor, 0.5),
                                                                                border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.14)}`,
                                                                                boxShadow: `0 2px 10px rgba(0,0,0,0.12)`,
                                                                            }}
                                                                            onMouseEnter={e => {
                                                                                (e.currentTarget as HTMLElement).style.background = hexWithAlpha(theme.primaryColor, 0.1);
                                                                                (e.currentTarget as HTMLElement).style.borderColor = hexWithAlpha(theme.primaryColor, 0.28);
                                                                                (e.currentTarget as HTMLElement).style.boxShadow = `0 4px 16px ${hexWithAlpha(theme.primaryColor, 0.15)}`;
                                                                            }}
                                                                            onMouseLeave={e => {
                                                                                (e.currentTarget as HTMLElement).style.background = hexWithAlpha(theme.surfaceColor, 0.5);
                                                                                (e.currentTarget as HTMLElement).style.borderColor = hexWithAlpha(theme.primaryColor, 0.14);
                                                                                (e.currentTarget as HTMLElement).style.boxShadow = `0 2px 10px rgba(0,0,0,0.12)`;
                                                                            }}
                                                                        >
                                                                            {/* Number badge */}
                                                                            <span
                                                                                className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-black mt-0.5"
                                                                                style={{ background: hexWithAlpha(theme.primaryColor, 0.15), color: theme.primaryColor }}
                                                                            >
                                                                                {qi + 1}
                                                                            </span>
                                                                            {/* Question text */}
                                                                            <span
                                                                                className="text-[12px] font-medium leading-snug flex-1"
                                                                                style={{ color: theme.textColor, fontFamily: bodyFontFamily }}
                                                                            >
                                                                                {q}
                                                                            </span>
                                                                            {/* Arrow */}
                                                                            <svg
                                                                                className="w-3 h-3 shrink-0 mt-0.5 opacity-0 group-hover/q:opacity-50 transition-opacity duration-200"
                                                                                style={{ color: theme.primaryColor }}
                                                                                fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}
                                                                            >
                                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                                                                            </svg>
                                                                        </motion.button>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}

                                        </div>
                                    </motion.div>
                                ))}

                                {isLoading && (messages.length === 0 || messages[messages.length - 1]?.role !== 'assistant' || messages[messages.length - 1]?.content.trim().length === 0) && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 8 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        className="flex justify-start items-center"
                                    >
                                        <motion.div
                                            className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center shrink-0 shadow-xl ring-1 ring-white/20 mr-4 mt-1 p-2"
                                            style={{ transform: 'rotate(-3deg)', boxShadow: `0 8px 24px ${hexWithAlpha(theme.primaryColor, 0.25)}` }}
                                        >
                                            {finalLogo ? (
                                                <img src={finalLogo} alt="" className="w-full h-full object-contain" onError={() => setFaviconError(true)} />
                                            ) : (
                                                <Bot className="w-5 h-5" style={{ color: theme.primaryColor }} />
                                            )}
                                        </motion.div>
                                        <div
                                            className="px-4 py-3.5 rounded-2xl border flex items-center gap-1 backdrop-blur-xl"
                                            style={{
                                                background: hexWithAlpha(theme.surfaceColor, 0.7),
                                                border: `1px solid ${hexWithAlpha(theme.primaryColor, 0.18)}`,
                                                boxShadow: `0 4px 20px rgba(0,0,0,0.15)`,
                                            }}
                                        >
                                            {[0, 1, 2].map((i) => (
                                                <motion.div
                                                    key={i}
                                                    className="w-2 h-2 rounded-full"
                                                    style={{ backgroundColor: theme.primaryColor }}
                                                    animate={{ y: [0, -6, 0], opacity: [0.5, 1, 0.5] }}
                                                    transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.18, ease: 'easeInOut' }}
                                                />
                                            ))}
                                        </div>
                                    </motion.div>
                                )}
                                <div ref={messagesEndRef} className="h-2" />
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </main>

            {
                messages.length > 0 && (
                    <footer
                        className={cn(
                            "z-[60] px-4 pb-4 pt-0 pointer-events-none transition-all duration-500",
                            isPreview ? "absolute bottom-0 left-0 right-0" : "fixed bottom-0 left-0 right-0"
                        )}
                        style={{
                            background: `linear-gradient(to bottom, transparent 0%, ${hexWithAlpha(isLightBg ? '#ffffff' : '#0a0b12', isLightBg ? 0.9 : 0.92)} 40%)`,
                        }}
                    >
                        <div className="max-w-5xl w-full mx-auto pointer-events-auto">
                            {/* ── identical markup to the empty-state input card ── */}
                            <div
                                className={cn(
                                    "rounded-[28px] overflow-hidden transition-all duration-700 border",
                                    currentTheme === 'light' ? "shadow-[0_15px_40px_rgba(0,0,0,0.06)]" : "shadow-[0_20px_60px_rgba(0,0,0,0.6)]"
                                )}
                                style={{
                                    background: hexWithAlpha(theme.surfaceColor, currentTheme === 'light' || isLightBg ? 0.95 : 0.7),
                                    backdropFilter: 'blur(40px) saturate(200%)',
                                    borderColor: hexWithAlpha(theme.primaryColor, isLightBg ? 0.35 : 0.25),
                                    boxShadow: currentTheme === 'light' || isLightBg
                                        ? '0 20px 50px rgba(0,0,0,0.08)'
                                        : `0 20px 60px ${hexWithAlpha(theme.primaryColor, 0.2)}`,
                                    fontFamily: baseFontFamily,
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
                                    >
                                        <div className="relative flex-1 flex items-center min-h-[44px] px-4">
                                            <PromptInputTextarea
                                                className="text-lg py-2 px-3 z-10 bg-transparent border-none shadow-none focus-visible:ring-0 leading-relaxed max-h-[180px] font-medium text-left resize-none [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:w-0"
                                                style={{ color: theme.textColor, fontFamily: bodyFontFamily }}
                                                placeholder=""
                                            />
                                            {!input && (
                                                <div className="absolute left-7 top-1/2 -translate-y-1/2 pointer-events-none text-[15px] font-bold tracking-tight uppercase" style={{ color: theme.mutedTextColor, opacity: isLightBg ? 0.7 : 0.4, fontFamily: baseFontFamily }}>
                                                    <ClientTextLoop agentName={agentName} />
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

            {/* Lightbox */}
            {lightboxImage && (
                <div
                    className="fixed inset-0 z-[500] flex items-center justify-center animate-in fade-in duration-200"
                    onClick={() => setLightboxImage(null)}
                    role="dialog"
                    aria-modal="true"
                >
                    <div className="absolute inset-0 bg-black/85 backdrop-blur-md" />
                    <div
                        className="relative z-10 max-w-[92vw] max-h-[88vh] flex flex-col items-center animate-in zoom-in-95 duration-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            className="absolute -top-12 right-0 text-white/70 hover:text-white transition-colors p-2 rounded-full hover:bg-white/10"
                            onClick={() => setLightboxImage(null)}
                            aria-label="Close"
                        >
                            <X className="w-6 h-6" />
                        </button>
                        {/* Load full-size image directly from its source URL.
                            The proxy (getDisplayImageSrc) re-streams binary data server-side
                            which corrupts CDN-delivered WebP/AVIF at full resolution.
                            The lightbox is a native modal — it can fetch cross-origin images
                            directly without any proxy. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={lightboxImage.src}
                            alt={lightboxImage.alt || lightboxImage.title || ""}
                            className="max-w-full max-h-[82vh] object-contain rounded-2xl shadow-2xl"
                        />
                        {(lightboxImage.alt || lightboxImage.title) && (
                            <p className="mt-4 text-white/75 text-sm text-center max-w-sm">
                                {lightboxImage.alt || lightboxImage.title}
                            </p>
                        )}
                    </div>
                </div>
            )}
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
