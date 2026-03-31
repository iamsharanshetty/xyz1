"use client"

import { useEffect, useState, useRef } from "react"
import { useChat } from "@ai-sdk/react"
import type { Message } from "ai"
import ReactMarkdown from "react-markdown"
import { Navbar } from "@/components/Navbar"
import { Footer } from "@/components/Footer"
import { ShiningText } from "@/components/ui/ShiningText"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import {
    PromptInput,
    PromptInputTextarea,
    PromptInputActions,
    PromptInputAction
} from "@/components/ui/PromptInput"
import { AnimatedGridPattern } from "@/components/ui/AnimatedGridPattern"
import { BlurIn } from "@/components/ui/BlurIn"
import { BlurredStagger } from "@/components/ui/BlurredStagger"
import { Particles } from "@/components/ui/Particles"
import { NeonButton } from "@/components/ui/NeonButton" // Reverted to original NeonButton component
import { Button as NeonSubmitButton } from "@/components/ui/neon-button"
import { ArrowUp, Square, Sparkles, Globe, MessageCircle, Zap, ArrowRight } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { cn } from "@/lib/utils"
import { useTheme } from "next-themes"
import { TextLoop } from "@/components/ui/TextLoop"

export function AISearchLanding() {
    const { resolvedTheme } = useTheme()
    const [color, setColor] = useState("#ffffff")

    // Use AI SDK for chat with conversational flow
    const { messages, input, setInput, append, isLoading, setMessages } = useChat({
        api: "/api/v2/chat",
        body: {
            agentId: process.env.NEXT_PUBLIC_DEMO_AGENT_ID || "81172d0e-e966-4ff1-b4f7-6f740a1ccde9",
            websiteUrl: "https://alenta.ai",
            conversationContext: {
                mode: "homepage_demo",
                instructions: `You are Alenta AI, a friendly and helpful assistant. Your goal is to have a natural conversation with users about AI agents and lead generation.

Conversation Flow:
1. Answer their initial questions naturally and enthusiastically using information found in your knowledge base.
2. After 2-3 exchanges, if they seem interested, ask if they'd like to try Alenta AI with their own website
3. If they agree, ask: "Great! What's your website URL?" or "Perfect! Please share your website URL so I can help you set up an AI agent."
4. If they say they don't have a website, respond warmly: "No worries! Alenta AI would be perfect when you do have a website or even for static sites. Feel free to ask me anything else about our features!"

Keep responses concise, friendly, and focused on helping them understand how Alenta AI can benefit their business.`
            }
        },
        onError: (err: Error) => {
            console.error("Chat error:", err)
        },
    })

    const [user, setUser] = useState<any>(null)
    const router = useRouter()
    const [_currentSlide, setCurrentSlide] = useState(0)

    // Conversation flow state
    const [showUrlForm, setShowUrlForm] = useState(false)
    const [websiteUrl, setWebsiteUrl] = useState('')
    const [isSubmittingUrl, setIsSubmittingUrl] = useState(false)
    const [redirectingMessage, setRedirectingMessage] = useState<string | null>(null)

    // Expanded slider questions for auto-rotation
    const sliderQuestions = [
        "What is Alenta AI?",
        "How to capture more leads?",
        "Is it easy to deploy?",
        "Analyze my website",
        "What pricing plans are available?",
        "How does the AI agent learn?",
        "Can I customize my agent?",
        "What integrations do you support?"
    ]

    useEffect(() => {
        const checkUser = async () => {
            const supabase = createClient()
            const { data: { user } } = await supabase.auth.getUser()
            setUser(user)

            // Prefetch dashboard route immediately so navigation is instant
            if (user) {
                router.prefetch('/dashboard/create')
                router.prefetch('/dashboard')
            }
        }
        checkUser()
    }, [])

    const _handleCreateAgent = () => {
        if (user) {
            router.push('/dashboard/create')
        } else {
            router.push('/login?next=/dashboard/create')
        }
    }

    useEffect(() => {
        setColor(resolvedTheme === "dark" ? "#ffffff" : "#000000")
    }, [resolvedTheme])

    // Auto-rotate slider every 3 seconds
    useEffect(() => {
        if (messages.length === 0) {
            const interval = setInterval(() => {
                setCurrentSlide((prev) => (prev + 1) % sliderQuestions.length)
            }, 3000)
            return () => clearInterval(interval)
        }
    }, [messages.length, sliderQuestions.length])

    const messagesEndRef = useRef<HTMLDivElement>(null)

    // Auto-scroll to center
    useEffect(() => {
        if (messages.length > 0) {
            messagesEndRef.current?.scrollIntoView({ block: "center", behavior: "auto" })
        }
    }, [messages, isLoading])

    const handleSubmit = async () => {
        const text = input.trim()
        if (!text || isLoading) return

        // Check for URL in input
        // Matches: http://google.com, https://google.com, google.com, www.google.com
        const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(\/[^\s]*)?)/g;
        const urls = text.match(urlRegex);

        // Filter out common non-URL words that might match loosely (like 'website.com' is valid but 'ai.agent' might be borderline)
        // We focus on mostly clear URLs.
        const foundUrl = urls?.find(u => u.includes('.') && !u.endsWith('.'));

        const isUrlIntent = (
            text.toLowerCase().includes('website') ||
            text.toLowerCase().includes('url') ||
            text.toLowerCase().includes('link') ||
            (foundUrl && foundUrl === text) // Just a URL
        );

        if (foundUrl && isUrlIntent) {
            // Normalize URL
            let finalUrl = foundUrl;
            if (!finalUrl.startsWith('http')) {
                finalUrl = `https://${finalUrl}`;
            }

            // Clear input and show user message
            setInput("")
            setShowUrlForm(false)

            // Add user message manually
            const userMsg: Message = {
                id: Date.now().toString(),
                role: 'user',
                content: text,
                createdAt: new Date()
            }
            // Set redirecting message instead of adding a message bubble
            setRedirectingMessage(`Analyzing ${finalUrl}... Redirecting to your dashboard...`)

            setMessages(prev => [...prev, userMsg])

            // Handle Auth & Redirect
            if (!user) {
                setTimeout(async () => {
                    const supabase = createClient()
                    await supabase.auth.signInAnonymously()
                    router.push(`/try?url=${encodeURIComponent(finalUrl)}`)
                }, 50)
            } else {
                setTimeout(() => {
                    router.push(`/dashboard/create?url=${encodeURIComponent(finalUrl)}`)
                }, 50)
            }

            return;
        }

        // Hide URL form when user is typing/sending new message
        setShowUrlForm(false)
        append({ role: "user", content: text })
        setInput("")
    }

    // Show URL form ONLY when AI explicitly asks for it
    useEffect(() => {
        if (messages.length > 0) {
            const lastMessage = messages[messages.length - 1]

            // Only check when last message is from assistant
            if (lastMessage.role === 'assistant' && !isSubmittingUrl && !websiteUrl) {
                const content = lastMessage.content.toLowerCase()

                // Strict intent check:
                // 1. AI explicitly asks for URL/Website
                // 2. OR User explicitly asked to analyze/audit
                const lastUserMessage = messages[messages.length - 2]?.content.toLowerCase() || ""
                const aiContent = content.toLowerCase()

                const aiAskingForUrl = (
                    (aiContent.includes("what is your website") ||
                        aiContent.includes("what's your website") ||
                        aiContent.includes("share your url") ||
                        aiContent.includes("provide your url") ||
                        aiContent.includes("enter your website")) &&
                    aiContent.length < 300 // Only if response is relatively short/focused
                )

                const userAskedToAnalyze = (
                    lastUserMessage.includes("analyze") ||
                    lastUserMessage.includes("audit") ||
                    lastUserMessage.includes("check my")
                )

                const isAskingForUrl = (aiAskingForUrl || (userAskedToAnalyze && aiContent.includes("url"))) &&
                    !aiContent.includes("received your url") // Explicitly ignore our own confirmation message

                if (isAskingForUrl) {
                    // Small delay to feel natural
                    setTimeout(() => setShowUrlForm(true), 800)
                }
            }
        }
    }, [messages, isSubmittingUrl, websiteUrl])

    // Hide form when user starts typing
    useEffect(() => {
        if (input.trim().length > 0) {
            setShowUrlForm(false)
        }
    }, [input])

    // Handle URL submission
    const handleUrlSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!websiteUrl.trim()) return

        setIsSubmittingUrl(true)

        // Require login before proceeding
        if (!user) {
            setRedirectingMessage(`Analyzing ${websiteUrl}... Redirecting...`)
            setTimeout(async () => {
                const supabase = createClient()
                await supabase.auth.signInAnonymously()
                router.push(`/try?url=${encodeURIComponent(websiteUrl)}`)
            }, 50)
            return
        }

        // Set redirecting message instead of adding a message bubble
        setRedirectingMessage(`Perfect! I'll help you set up an AI agent for ${websiteUrl}. Redirecting...`)

        // Redirect to dashboard with URL - near-instant for best UX
        setTimeout(() => {
            router.push(`/dashboard/create?url=${encodeURIComponent(websiteUrl)}`)
        }, 50)
    }

    const suggestions = [
        { text: "An AI Sales Rep that never misses a lead", icon: Sparkles },
        { text: "Captivate visitors with instant answers", icon: MessageCircle },
        { text: "Stop making users search—let them engage", icon: Zap },
        { text: "Turn your dead website into a live agent", icon: Globe },
    ]

    return (
        <div className="relative h-screen bg-background flex flex-col transition-colors selection:bg-primary/30 overflow-hidden">
            {/* Subtle radial glow: purple center, fades out — works in both light & dark */}
            <div
                className="pointer-events-none absolute inset-0 z-0"
                style={{
                    background: [
                        'radial-gradient(ellipse 70% 55% at 50% 0%, hsl(273 65% 51% / 0.12) 0%, transparent 70%)',
                        'radial-gradient(ellipse 40% 30% at 50% 100%, hsl(273 65% 51% / 0.06) 0%, transparent 70%)',
                    ].join(', '),
                }}
            />
            <Navbar forceScrolled={messages.length > 0} />

            <AnimatedGridPattern
                numSquares={60}
                maxOpacity={0.05}
                duration={3}
                repeatDelay={1}
                className={cn(
                    "z-0",
                    "[mask-image:radial-gradient(600px_circle_at_center,white,transparent)]",
                    "inset-x-0 inset-y-[-20%] h-[140%] skew-y-12 opacity-30 dark:opacity-15 flex-none",
                )}
            />

            <Particles
                className="absolute inset-0 z-10"
                quantity={50}
                ease={80}
                color={color}
                refresh
            />

            <main className={cn(
                "transition-all duration-500 ease-in-out w-full max-w-5xl mx-auto",
                messages.length === 0
                    ? "relative z-10 h-full flex flex-col items-center justify-center px-4"
                    : "fixed top-28 bottom-24 left-0 right-0 z-10 overflow-y-auto scrollbar-hide px-4"
            )}>
                <div className={cn(
                    "w-full transition-all duration-500 flex flex-col mx-auto",
                    messages.length === 0 ? "max-w-3xl px-6 md:px-0 space-y-12" : "max-w-3xl pb-4"
                )}>
                    {/* Hero text */}
                    <AnimatePresence mode="wait">
                        {messages.length === 0 && (
                            <motion.div
                                initial={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -40, scale: 0.95 }}
                                transition={{ duration: 0.5, ease: "easeInOut" }}
                                className="text-center space-y-5 mb-12"
                            >
                                {/* Purple glow orb behind title */}
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-primary/8 dark:bg-primary/10 blur-[120px] rounded-full -z-10 pointer-events-none" />

                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: 0.1, duration: 0.5, ease: "easeOut" }}
                                >
                                    <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-foreground">
                                        Type in Your{" "}
                                        <span
                                            style={{
                                                background: 'linear-gradient(135deg, hsl(273 65% 51%), hsl(300 70% 60%))',
                                                WebkitBackgroundClip: 'text',
                                                WebkitTextFillColor: 'transparent',
                                                backgroundClip: 'text',
                                            }}
                                        >
                                            Website's URL
                                        </span>
                                    </h1>
                                </motion.div>
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: 0.2, duration: 0.5, ease: "easeOut" }}
                                    className="mt-4 text-lg md:text-xl text-muted-foreground font-normal max-w-2xl mx-auto leading-relaxed"
                                >
                                    And watch how Alenta turns your dead website into a{" "}
                                    <span className="font-semibold text-foreground tracking-wide">LIVE AGENT</span>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Messages Display */}
                    <AnimatePresence>
                        {messages.length > 0 && (
                            <motion.div
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="flex-1 w-full space-y-4 p-4 px-6 md:px-0"
                            >
                                {messages.map((m: Message) => (
                                    <div key={m.id} className={cn(
                                        "flex w-full",
                                        m.role === 'user' ? "justify-end" : "justify-start"
                                    )}>
                                        <div className={cn(
                                            "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed break-words shadow-sm transition-all",
                                            m.role === 'user'
                                                ? "bg-foreground text-background rounded-br-sm"
                                                : "bg-muted/50 backdrop-blur-sm text-foreground rounded-bl-sm border border-border"
                                        )}>
                                            {m.role === 'assistant' ? (
                                                <div className="prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed prose-pre:bg-zinc-100 dark:prose-pre:bg-zinc-900 prose-pre:p-2 prose-pre:rounded-md">
                                                    <ReactMarkdown>
                                                        {m.content}
                                                    </ReactMarkdown>
                                                </div>
                                            ) : (
                                                <div className="whitespace-pre-wrap">{m.content}</div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                                {/* Loading State */}
                                {isLoading && messages[messages.length - 1]?.role !== 'assistant' && (
                                    <div className="flex w-full justify-start py-2 px-1">
                                        <ShiningText text={redirectingMessage || "Alenta AI is thinking..."} />
                                    </div>
                                )}

                                {/* Custom Loading state for redirection phase when not using generic SDK loading */}
                                {redirectingMessage && !isLoading && (
                                    <div className="flex w-full justify-start py-2 px-1">
                                        <ShiningText text={redirectingMessage} />
                                    </div>
                                )}

                                {/* URL Collection Form */}
                                <AnimatePresence>
                                    {showUrlForm && !isSubmittingUrl && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 20, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: -20, scale: 0.95 }}
                                            transition={{ duration: 0.3 }}
                                            className="w-full flex justify-start"
                                        >
                                            <div className="max-w-md w-full p-5 bg-background/80 backdrop-blur-xl rounded-2xl shadow-lg border border-border">
                                                <form onSubmit={handleUrlSubmit} className="space-y-4">
                                                    <div className="flex items-center gap-2.5 mb-3">
                                                        <Globe className="size-5 text-muted-foreground" />
                                                        <label className="text-sm font-medium text-foreground">
                                                            Enter your website URL
                                                        </label>
                                                    </div>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="url"
                                                            value={websiteUrl}
                                                            onChange={(e) => setWebsiteUrl(e.target.value)}
                                                            placeholder="https://example.com"
                                                            className="flex-1 px-4 py-2.5 rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring outline-none transition-all border border-border text-sm"
                                                            required
                                                            autoFocus
                                                        />
                                                        <button
                                                            type="submit"
                                                            className={cn(
                                                                "px-4 py-2.5 rounded-lg bg-foreground text-background",
                                                                "transition-all duration-200 hover:opacity-90 active:scale-95",
                                                                "flex items-center justify-center gap-2 text-sm font-medium",
                                                                "shadow-sm hover:shadow-md"
                                                            )}
                                                        >
                                                            Continue
                                                            <ArrowRight className="size-4" />
                                                        </button>
                                                    </div>
                                                    <p className="text-xs text-muted-foreground">
                                                        {user ? "We'll analyze your website and set up your AI agent" : "You'll need to log in to continue"}
                                                    </p>
                                                </form>
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                <div ref={messagesEndRef} className="h-0" />
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Search Box / Input Area */}
                    <div className={cn(
                        "w-full transition-all duration-500 z-50 px-6",
                        messages.length > 0 && "fixed bottom-0 left-0 right-0 py-4 bg-gradient-to-t from-background via-background/90 to-transparent flex justify-center"
                    )}>
                        <motion.div
                            layout
                            className="w-full max-w-3xl"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.2, duration: 0.6 }}
                        >
                            <PromptInput
                                value={input}
                                onValueChange={setInput}
                                isLoading={isLoading}
                                onSubmit={handleSubmit}
                                className="p-1.5 border border-border bg-background/80 backdrop-blur-xl rounded-2xl shadow-sm transition-all hover:shadow-md hover:border-border/80"
                            >
                                <div className="relative flex-1 flex items-center">
                                    <PromptInputTextarea
                                        className="text-base py-2 px-4 z-10 bg-transparent placeholder:text-muted-foreground"
                                    />
                                    {!input && (
                                        <div className="absolute left-4 pointer-events-none text-muted-foreground text-base">
                                            <TextLoop interval={3}>
                                                {[
                                                    "Ask Alenta AI anything..",
                                                    "What is Alenta AI?",
                                                    "How to capture more leads?",
                                                    "Is it easy to deploy?",
                                                    "Analyze my website"
                                                ].map((text) => (
                                                    <span key={text}>{text}</span>
                                                ))}
                                            </TextLoop>
                                        </div>
                                    )}
                                </div>
                                <PromptInputActions className="justify-end pt-1.5 px-1.5">
                                    <PromptInputAction
                                        tooltip={isLoading ? "Generating..." : "Send"}
                                    >
                                        <button
                                            onClick={handleSubmit}
                                            disabled={!input.trim() && !isLoading}
                                            className={cn(
                                                "h-9 w-9 rounded-lg bg-foreground text-background",
                                                "flex items-center justify-center",
                                                "transition-all duration-200 hover:scale-105 active:scale-95",
                                                "disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100",
                                                "shadow-sm hover:shadow-md"
                                            )}
                                        >
                                            {isLoading ? (
                                                <Square className="size-4 fill-current" />
                                            ) : (
                                                <ArrowUp className="size-4" />
                                            )}
                                        </button>
                                    </PromptInputAction>
                                </PromptInputActions>
                            </PromptInput>

                            {/* Suggestions - Animated Horizontal Slider */}
                            <AnimatePresence>
                                {messages.length === 0 && (
                                    <motion.div
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0, height: 0 }}
                                        transition={{ duration: 0.3, delay: 0.3 }}
                                        className="relative pt-4 w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,white_15%,white_85%,transparent)]"
                                    >
                                        <motion.div
                                            className="flex gap-4 px-10"
                                            animate={{
                                                x: [0, -1000],
                                            }}
                                            transition={{
                                                x: {
                                                    duration: 25,
                                                    repeat: Infinity,
                                                    ease: "linear",
                                                    repeatType: "loop"
                                                }
                                            }}
                                        >
                                            {/* Render suggestions 4 times for seamless infinite loop */}
                                            {[...suggestions, ...suggestions, ...suggestions, ...suggestions].map((s, i) => (
                                                <motion.button
                                                    key={i}
                                                    whileHover={{ scale: 1.02, y: -2 }}
                                                    whileTap={{ scale: 0.98 }}
                                                    onClick={() => {
                                                        setInput(s.text)
                                                        handleSubmit()
                                                    }}
                                                    className="flex items-center gap-2.5 px-4 py-2.5 bg-background/60 backdrop-blur-sm whitespace-nowrap shadow-sm transition-all border border-border rounded-full cursor-pointer select-none hover:bg-background/80 hover:shadow-md hover:border-border/80 group"
                                                >
                                                    <s.icon className="size-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                                                    <span className="text-sm font-medium text-foreground">{s.text}</span>
                                                </motion.button>
                                            ))}
                                        </motion.div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </motion.div>
                    </div>
                </div>
            </main >

            {messages.length === 0 && (
                <div className="relative z-10">
                    <Footer />
                </div>
            )}
        </div >
    )
}
