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
import { ArrowUp, Square, Search, Sparkles, Globe, MessageCircle, Zap } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { cn } from "@/lib/utils"
import { useTheme } from "next-themes"

export function AISearchLanding() {
    const { resolvedTheme } = useTheme()
    const [color, setColor] = useState("#ffffff")

    // Use AI SDK for chat
    const { messages, input, setInput, append, isLoading } = useChat({
        api: "/api/v2/chat",
        body: {
            // TODO: Move this to NEXT_PUBLIC_DEMO_AGENT_ID env variable
            agentId: "12d2bfc4-5ff5-437a-a4ab-029ffb12bb1b", // Local agent ID
            websiteUrl: "https://alenta.ai"
        },
        onError: (err: Error) => {
            console.error("Chat error:", err)
        },
    })

    const [user, setUser] = useState<any>(null)
    const router = useRouter()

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
            router.push('/agent-setup')
        } else {
            router.push('/login?next=/agent-setup')
        }
    }

    useEffect(() => {
        setColor(resolvedTheme === "dark" ? "#ffffff" : "#000000")
    }, [resolvedTheme])

    const messagesEndRef = useRef<HTMLDivElement>(null)

    // Auto-scroll to center
    useEffect(() => {
        if (messages.length > 0) {
            messagesEndRef.current?.scrollIntoView({ block: "center", behavior: "auto" })
        }
    }, [messages, isLoading])

    const handleSubmit = () => {
        if (!input.trim() || isLoading) return
        append({ role: "user", content: input })
        setInput("")
    }

    const suggestions = [
        { text: "What is Alenta AI?", icon: Sparkles },
        { text: "How to capture more leads?", icon: MessageCircle },
        { text: "Is it easy to deploy?", icon: Zap },
        { text: "Analyze my website", icon: Globe },
    ]

    return (
        <div className="relative h-screen bg-white dark:bg-black flex flex-col transition-colors selection:bg-blue-500/30 overflow-y-auto overflow-x-hidden">
            <Navbar />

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
                "relative z-10 flex-1 flex flex-col items-center w-full transition-all duration-500 ease-in-out",
                messages.length === 0 ? "justify-center px-6 py-20" : "justify-start pt-32"
            )}>
                <div className={cn(
                    "w-full max-w-2xl transition-all duration-500 flex flex-col px-6 md:px-0",
                    messages.length === 0 ? "space-y-10" : "flex-1 pb-36"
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
                                <BlurIn
                                    word="What would you like to build?"
                                    className="text-4xl md:text-5xl font-bold tracking-tight text-slate-900 dark:text-white"
                                />
                                <div className="text-lg text-slate-500 dark:text-slate-400 h-7 flex justify-center items-center">
                                    <BlurredStagger text="Create and manage AI agents for your business in seconds." />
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
                                            "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xs break-words",
                                            m.role === 'user'
                                                ? "bg-blue-600 text-white rounded-br-none"
                                                : "bg-white dark:bg-zinc-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-zinc-700 rounded-bl-none"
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
                                className="p-1.5 border-slate-200/60 dark:border-white/10 bg-white dark:bg-zinc-950/80 backdrop-blur-3xl rounded-xl shadow-xl transition-all hover:bg-white dark:hover:bg-zinc-950"
                            >
                                <PromptInputTextarea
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

                            {/* Suggestions */}
                            <AnimatePresence>
                                {messages.length === 0 && (
                                    <motion.div
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0, height: 0 }}
                                        transition={{ duration: 0.3 }}
                                        className="flex flex-wrap items-center justify-center gap-2 pt-4 max-w-2xl mx-auto overflow-hidden"
                                    >
                                        {suggestions.map((s, i) => (
                                            <NeonButton
                                                key={i}
                                                onClick={() => append({ role: 'user', content: s.text })}
                                                variant="default"
                                                size="sm"
                                                className="flex items-center gap-2 px-4 py-2 bg-white/50 dark:bg-zinc-900/40 backdrop-blur-sm whitespace-nowrap shadow-sm"
                                            >
                                                <s.icon className="size-3.5" />
                                                <span className="text-xs font-medium">{s.text}</span>
                                            </NeonButton>
                                        ))}

                                        <div className="w-full flex justify-center pt-6">
                                            <NeonButton
                                                onClick={handleCreateAgent}
                                                variant="solid"
                                                className="px-8 py-3.5 text-base font-semibold rounded-full shadow-xl shadow-blue-500/10 transform hover:scale-105 transition-all flex items-center gap-2"
                                            >
                                                <Sparkles className="h-4 w-4" />
                                                Create your agent
                                            </NeonButton>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </motion.div>
                    </div>
                </div>
            </main>
        </div>
    )
}
