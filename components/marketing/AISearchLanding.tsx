"use client"

import { useEffect, useState, useRef } from "react"
import { useChat } from "@ai-sdk/react"
import type { Message } from "ai"
import ReactMarkdown from "react-markdown"
import { Navbar } from "@/components/Navbar"
import { ShiningText } from "@/components/ui/shining-text"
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
import { NeonButton } from "@/components/ui/NeonButton" // Added NeonButton import
import { ArrowUp, Square, Search, Sparkles, Globe, MessageCircle, Zap, ArrowRight } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { cn } from "@/lib/utils"
import { useTheme } from "next-themes"

export function AISearchLanding() {
    const { resolvedTheme } = useTheme()
    const [color, setColor] = useState("#ffffff")

    // Use AI SDK for chat with conversational flow
    const { messages, input, setInput, append, isLoading } = useChat({
        api: "/api/v2/chat",
        body: {
            agentId: process.env.NEXT_PUBLIC_DEMO_AGENT_ID || "81172d0e-e966-4ff1-b4f7-6f740a1ccde9",
            websiteUrl: "https://alenta.ai",
            conversationContext: {
                mode: "homepage_demo",
                instructions: `You are Alenta AI, a friendly and helpful assistant. Your goal is to have a natural conversation with users about AI agents and lead generation.

Conversation Flow:
1. Answer their initial questions naturally and enthusiastically
2. After 2-3 exchanges, if they seem interested, ask if they'd like to try Alenta AI with their own website
3. If they agree, ask: "Great! What's your website URL?" or "Perfect! Please share your website URL so I can help you set up an AI agent."
4. If they say they don't have a website, respond warmly: "No worries! Alenta AI would be perfect when you do have a website or even for static sites. We also offer custom plans if you're interested. Feel free to ask me anything else about our features!"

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

    const handleSubmit = () => {
        if (!input.trim() || isLoading) return
        // Hide URL form when user is typing/sending new message
        setShowUrlForm(false)
        append({ role: "user", content: input })
        setInput("")
    }

    // Show URL form automatically after 2-3 exchanges
    useEffect(() => {
        if (messages.length > 0) {
            const lastMessage = messages[messages.length - 1]

            // Show form automatically after 2-3 exchanges (4-6 messages)
            // Only when last message is from assistant (so it appears after AI responds)
            if (lastMessage.role === 'assistant' &&
                messages.length >= 4 &&
                messages.length <= 6 &&
                !isSubmittingUrl &&
                !websiteUrl) {
                // Show form after a brief delay
                setTimeout(() => setShowUrlForm(true), 500)
            }

            // Also show if AI explicitly asks for URL (backup)
            if (lastMessage.role === 'assistant' && messages.length >= 4) {
                const content = lastMessage.content.toLowerCase()
                const isAskingForUrl = (
                    (content.includes('website url') && (content.includes('?') || content.includes('share') || content.includes('enter'))) ||
                    (content.includes('your website') && content.includes('?')) ||
                    content.includes('share your url') ||
                    content.includes("what's your website") ||
                    content.includes('enter your website') ||
                    (content.includes('url') && content.includes('please'))
                )

                if (isAskingForUrl && !isSubmittingUrl) {
                    setTimeout(() => setShowUrlForm(true), 500)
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

        // Send confirmation message
        await append({
            role: 'assistant',
            content: `Perfect! I'll help you set up an AI agent for ${websiteUrl}. Redirecting to your dashboard...`
        })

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
        <div className="relative h-screen bg-background flex flex-col transition-colors selection:bg-blue-500/30 overflow-hidden">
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
                    ? "relative z-10 h-full flex flex-col items-center justify-center -mt-20"
                    : "fixed top-28 bottom-36 left-0 right-0 z-10 overflow-y-auto scrollbar-hide px-4"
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
                                    word="How can I help you today?"
                                    className="text-4xl md:text-5xl font-extrabold tracking-tight text-foreground drop-shadow-sm"
                                />
                                <div className="text-lg text-muted-foreground h-7 flex justify-center items-center font-medium">
                                    <BlurredStagger text="Create and manage AI agents for your business in seconds." />
                                </div>

                                {/* Animated Slider with Suggested Questions */}
                                <div className="relative h-12 flex items-center justify-center overflow-hidden mt-6">
                                    <AnimatePresence mode="wait">
                                        <motion.button
                                            key={currentSlide}
                                            initial={{ opacity: 0, y: 20 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -20 }}
                                            transition={{ duration: 0.5, ease: "easeInOut" }}
                                            onClick={() => {
                                                append({ role: "user", content: sliderQuestions[currentSlide] })
                                            }}
                                            className="text-base md:text-lg font-medium bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent hover:from-blue-500 hover:to-violet-500 transition-all cursor-pointer hover:scale-105 active:scale-95 px-4 py-2 rounded-lg hover:bg-blue-50/50 dark:hover:bg-blue-950/30"
                                        >
                                            {sliderQuestions[currentSlide]}
                                        </motion.button>
                                    </AnimatePresence>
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
                                        <ShiningText text="Alenta AI is thinking..." />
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
                                            <div className="max-w-md w-full p-4 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 rounded-2xl border-2 border-blue-200 dark:border-blue-800/50 shadow-lg">
                                                <form onSubmit={handleUrlSubmit} className="space-y-3">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <Globe className="size-5 text-blue-600 dark:text-blue-400" />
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
                                                            className="flex-1 px-4 py-2.5 rounded-lg border-2 border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
                                                            required
                                                            autoFocus
                                                        />
                                                        <NeonButton
                                                            type="submit"
                                                            variant="solid"
                                                            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700"
                                                        >
                                                            <ArrowRight className="size-4" />
                                                        </NeonButton>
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
                        messages.length > 0 && "fixed bottom-0 left-0 right-0 py-6 bg-gradient-to-t from-white dark:from-black via-white/80 dark:via-black/80 to-transparent flex justify-center"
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
                            >                          <PromptInputTextarea
                                    placeholder="Ask Alenta AI..."
                                    className="text-sm py-0.5 px-2 min-h-[24px] placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                                />
                                <PromptInputActions className="justify-end pt-1.5 px-1">
                                    <PromptInputAction
                                        tooltip={isLoading ? "Generating..." : "Send"}
                                    >
                                        <NeonButton
                                            size="icon"
                                            variant="solid"
                                            className="h-8 w-8 rounded-lg bg-blue-600 hover:bg-blue-700 transition-all shadow-md hover:scale-105 active:scale-95 border-none"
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
                                        className="relative pt-4 w-full overflow-hidden"
                                    >
                                        <motion.div
                                            className="flex gap-3"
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
