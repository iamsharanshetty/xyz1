"use client"

import { useEffect, useState, useRef } from "react"
import { useChat } from "@ai-sdk/react"
import type { Message } from "ai"
import ReactMarkdown from "react-markdown"
import { Navbar } from "@/components/Navbar"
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
import { ArrowUp, Square, Search, Sparkles, Globe, MessageCircle, Zap, ArrowRight } from "lucide-react"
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
    const [currentSlide, setCurrentSlide] = useState(0)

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
        }
        checkUser()
    }, [])

    const handleCreateAgent = () => {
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
                setTimeout(() => {
                    router.push(`/login?next=/dashboard/create&url=${encodeURIComponent(finalUrl)}`)
                }, 1000)
            } else {
                setTimeout(() => {
                    router.push(`/dashboard/create?url=${encodeURIComponent(finalUrl)}`)
                }, 1500)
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

        // Require login before proceeding
        if (!user) {
            router.push(`/login?next=/dashboard/create&url=${encodeURIComponent(websiteUrl)}`)
            return
        }

        setIsSubmittingUrl(true)

        // Set redirecting message instead of adding a message bubble
        setRedirectingMessage(`Perfect! I'll help you set up an AI agent for ${websiteUrl}. Redirecting...`)

        // Redirect to dashboard with URL
        setTimeout(() => {
            router.push(`/dashboard/create?url=${encodeURIComponent(websiteUrl)}`)
        }, 1500)
    }

    const suggestions = [
        { text: "What is Alenta AI?", icon: Sparkles },
        { text: "How to capture more leads?", icon: MessageCircle },
        { text: "Is it easy to deploy?", icon: Zap },
        { text: "Analyze my website", icon: Globe },
    ]

    return (
        <div className="relative h-screen bg-background flex flex-col transition-colors selection:bg-primary/30 overflow-hidden">
            <Navbar forceScrolled={messages.length > 0} />

            <AnimatedGridPattern
                numSquares={60}
                maxOpacity={0.1}
                duration={3}
                repeatDelay={1}
                className={cn(
                    "z-0",
                    "[mask-image:radial-gradient(600px_circle_at_center,white,transparent)]",
                    "inset-x-0 inset-y-[-20%] h-[140%] skew-y-12 opacity-40 dark:opacity-20 flex-none",
                )}
            />

            <Particles
                className="absolute inset-0 z-10"
                quantity={80}
                ease={80}
                color={color}
                refresh
            />

            <main className={cn(
                "transition-all duration-500 ease-in-out w-full max-w-4xl mx-auto",
                messages.length === 0
                    ? "relative z-10 h-full flex flex-col items-center justify-center"
                    : "fixed top-28 bottom-24 left-0 right-0 z-10 overflow-y-auto scrollbar-hide px-4"
            )}>
                <div className={cn(
                    "w-full transition-all duration-500 flex flex-col mx-auto",
                    messages.length === 0 ? "max-w-2xl px-6 md:px-0 space-y-10" : "max-w-3xl pb-4"
                )}>
                    {/* Hero text */}
                    <AnimatePresence mode="wait">
                        {messages.length === 0 && (
                            <motion.div
                                initial={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -40, scale: 0.95 }}
                                transition={{ duration: 0.5, ease: "easeInOut" }}
                                className="text-center space-y-4 mb-4"
                            >
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-primary/20 blur-[100px] rounded-full -z-10 pointer-events-none" />
                                <BlurIn
                                    word="Type in Your Website's URL"
                                    className="text-4xl md:text-5xl font-extrabold tracking-tight text-foreground drop-shadow-sm"
                                />
                                <div className="mt-4 text-lg text-muted-foreground font-medium max-w-2xl mx-auto px-4">
                                    <BlurredStagger text="And watch how Alenta turns your dead website into a LIVE AGENT" />
                                </div>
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
                                            "max-w-[85%] rounded-2xl px-5 py-3.5 text-sm leading-relaxed break-words",
                                            m.role === 'user'
                                                ? "bg-primary text-primary-foreground rounded-br-sm"
                                                : "bg-white/5 dark:bg-zinc-800/50 text-foreground rounded-bl-sm"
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
                                            <div className="max-w-md w-full p-4 bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-950/30 dark:to-indigo-950/30 rounded-2xl shadow-lg">
                                                <form onSubmit={handleUrlSubmit} className="space-y-3">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <Globe className="size-5 text-primary dark:text-purple-400" />
                                                        <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                                            Enter your website URL
                                                        </label>
                                                    </div>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="url"
                                                            value={websiteUrl}
                                                            onChange={(e) => setWebsiteUrl(e.target.value)}
                                                            placeholder="https://example.com"
                                                            className="flex-1 px-4 py-2.5 rounded-lg bg-white dark:bg-zinc-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                                                            required
                                                            autoFocus
                                                        />
                                                        <NeonSubmitButton
                                                            type="submit"
                                                            variant="solid"
                                                            className="px-6 py-2.5"
                                                        >
                                                            <ArrowRight className="size-4" />
                                                        </NeonSubmitButton>
                                                    </div>
                                                    <p className="text-xs text-slate-600 dark:text-slate-400">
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
                        messages.length > 0 && "fixed bottom-0 left-0 right-0 py-4 bg-gradient-to-t from-white dark:from-black via-white/80 dark:via-black/80 to-transparent flex justify-center"
                    )}>
                        <motion.div
                            layout
                            className="w-full max-w-2xl"
                        >
                            <PromptInput
                                value={input}
                                onValueChange={setInput}
                                isLoading={isLoading}
                                onSubmit={handleSubmit}
                                className="p-1.5 border-white/20 dark:border-white/10 bg-white/80 dark:bg-black/60 backdrop-blur-2xl rounded-2xl shadow-2xl ring-1 ring-black/5 dark:ring-white/10 transition-all hover:bg-white/90 dark:hover:bg-black/70"
                            >
                                <div className="relative flex-1 flex items-center">
                                    <PromptInputTextarea
                                        className="text-sm py-0.5 px-2 z-10 bg-transparent"
                                    />
                                    {!input && (
                                        <div className="absolute left-2 pointer-events-none text-slate-400 dark:text-zinc-500 text-sm">
                                            <TextLoop interval={3}>
                                                {[
                                                    "An AI Sales Rep that never misses a lead...",
                                                    "Captivate visitors with instant answers...",
                                                    "Stop making users search—let them engage...",
                                                    "Turn your dead website into a live agent..."
                                                ].map((text) => (
                                                    <span key={text}>{text}</span>
                                                ))}
                                            </TextLoop>
                                        </div>
                                    )}
                                </div>
                                <PromptInputActions className="justify-end pt-1.5 px-1">
                                    <PromptInputAction
                                        tooltip={isLoading ? "Generating..." : "Send"}
                                    >
                                        <NeonButton
                                            size="icon"
                                            variant="solid"
                                            className="h-8 w-8 rounded-lg bg-primary hover:bg-primary/90 transition-all shadow-md hover:scale-105 active:scale-95 border-none"
                                            onClick={handleSubmit}
                                            disabled={!input.trim() && !isLoading}
                                        >
                                            {isLoading ? (
                                                <Square className="size-3.5 fill-current" />
                                            ) : (
                                                <ArrowUp className="size-4 text-white" />
                                            )}
                                        </NeonButton>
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
                                        transition={{ duration: 0.3 }}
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
                                                <motion.div
                                                    key={i}
                                                    initial={{ opacity: 0, scale: 0.8 }}
                                                    animate={{ opacity: 1, scale: 1 }}
                                                    transition={{ delay: i * 0.05 }}
                                                    whileHover={{ scale: 1.08, y: -3 }}
                                                    whileTap={{ scale: 0.95 }}
                                                >
                                                    <NeonButton
                                                        onClick={() => append({ role: 'user', content: s.text })}
                                                        variant="default"
                                                        size="sm"
                                                        className="flex items-center gap-2 px-5 py-2.5 bg-white/60 dark:bg-zinc-900/50 backdrop-blur-sm whitespace-nowrap shadow-sm hover:shadow-lg transition-all border border-slate-200/50 dark:border-zinc-700/50"
                                                    >
                                                        <s.icon className="size-4" />
                                                        <span className="text-sm font-medium">{s.text}</span>
                                                    </NeonButton>
                                                </motion.div>
                                            ))}
                                        </motion.div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </motion.div>
                    </div>
                </div>
            </main >
        </div >
    )
}
