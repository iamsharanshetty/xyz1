"use client"

import { useEffect, useState, useRef } from "react"
import { useChat } from "@ai-sdk/react"
import type { Message } from "ai"
import ReactMarkdown from "react-markdown"
import { ShiningText } from "@/components/ui/ShiningText"
import { useRouter } from "next/navigation"
import {
    PromptInput,
    PromptInputTextarea,
    PromptInputActions,
    PromptInputAction
} from "@/components/ui/PromptInput"
import { AnimatedGridPattern } from "@/components/ui/AnimatedGridPattern"
import { Particles } from "@/components/ui/Particles"
import { NeonButton } from "@/components/ui/NeonButton"
import { ArrowUp, Square, ArrowLeft, Globe, Bot } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { cn } from "@/lib/utils"
import { useTheme } from "next-themes"
import { TextLoop } from "@/components/ui/TextLoop"
import Link from "next/link"

interface AgentChatPageProps {
    agentId: string
    agentName: string
    agentUrl?: string
    backHref: string
    initialLogoUrl?: string
    initialPrimaryColor?: string
}

function getFaviconUrl(siteUrl: string): string {
    try {
        const url = new URL(siteUrl)
        return `https://www.google.com/s2/favicons?domain=${url.hostname}&sz=64`
    } catch {
        return ""
    }
}

export function AgentChatPage({ agentId, agentName, agentUrl, backHref, initialLogoUrl, initialPrimaryColor }: AgentChatPageProps) {
    const { resolvedTheme } = useTheme()
    const [color, setColor] = useState(initialPrimaryColor || "#ffffff") // Use passed color or default
    const [logoUrl, setLogoUrl] = useState(initialLogoUrl || (agentUrl ? getFaviconUrl(agentUrl) : ""))
    const router = useRouter()
    const faviconUrl = agentUrl ? getFaviconUrl(agentUrl) : ""
    const [faviconError, setFaviconError] = useState(false)

    const { messages, input, setInput, append, isLoading } = useChat({
        api: "/api/v2/chat",
        body: { agentId },
        onError: (err: Error) => {
            console.error("Agent chat error:", err)
        },
    })

    const messagesEndRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        // If initialPrimaryColor is set, we might want to use it regardless of theme, 
        // or adapt it. For now, let's keep the user's color if provided, otherwise default.
        if (!initialPrimaryColor) {
            setColor(resolvedTheme === "dark" ? "#ffffff" : "#000000")
        }
    }, [resolvedTheme, initialPrimaryColor])

    useEffect(() => {
        if (messages.length > 0) {
            messagesEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" })
        }
    }, [messages, isLoading])

    const handleSubmit = async () => {
        const text = input.trim()
        if (!text || isLoading) return
        append({ role: "user", content: text })
        setInput("")
    }


    return (
        <div className="relative h-screen flex flex-col overflow-hidden" style={{ background: "linear-gradient(135deg, #0a0f1e 0%, #0d1117 50%, #0f0a1e 100%)" }}>
            {/* Centered radial glow */}
            <div className="absolute inset-0 z-0 pointer-events-none" style={{ background: "radial-gradient(ellipse 80% 60% at 50% 40%, rgba(99,102,241,0.12) 0%, rgba(139,92,246,0.06) 40%, transparent 70%)" }} />
            {/* Animated background */}
            <AnimatedGridPattern
                numSquares={60}
                maxOpacity={0.15}
                duration={3}
                repeatDelay={1}
                className={cn(
                    "z-0",
                    "[mask-image:radial-gradient(700px_circle_at_center,white,transparent)]",
                    "inset-x-0 inset-y-[-20%] h-[140%] skew-y-12 opacity-30 flex-none",
                )}
            />
            <Particles
                className="absolute inset-0 z-10"
                quantity={70}
                ease={80}
                color="#ffffff"
                refresh
            />

            {/* Top bar */}
            <div className="relative z-20 flex items-center gap-4 px-6 py-4 border-b border-white/8" style={{ background: "rgba(10,15,30,0.7)", backdropFilter: "blur(20px)" }}>
                <Link href={backHref}>
                    <button className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors group">
                        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
                        Back to Dashboard
                    </button>
                </Link>

                <div className="flex-1 flex items-center justify-center gap-3">
                    {/* Agent logo — white bg so dark favicons are always visible */}
                    <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center overflow-hidden ring-2 ring-primary/30 shadow-md shadow-primary/10 p-1 shrink-0">
                        {logoUrl && !faviconError ? (
                            <img
                                src={logoUrl}
                                alt={agentName}
                                className="w-full h-full object-contain"
                                onError={() => setFaviconError(true)}
                            />
                        ) : (
                            <Bot className="w-4 h-4 text-primary" />
                        )}
                    </div>
                    <div className="text-center">
                        <p className="text-sm font-semibold">{agentName}</p>
                        <div className="flex items-center justify-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                            <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Live Preview</span>
                        </div>
                    </div>
                </div>

                {agentUrl && (
                    <a
                        href={agentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <Globe className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline truncate max-w-[150px]">{agentUrl.replace(/^https?:\/\//, '')}</span>
                    </a>
                )}
            </div>

            {/* Main chat area */}
            <main className={cn(
                "transition-all duration-500 ease-in-out w-full max-w-4xl mx-auto",
                messages.length === 0
                    ? "relative z-10 flex-1 flex flex-col items-center justify-center"
                    : "fixed top-[73px] bottom-24 left-0 right-0 z-10 overflow-y-auto scrollbar-hide px-4"
            )}>
                <div className={cn(
                    "w-full transition-all duration-500 flex flex-col mx-auto",
                    messages.length === 0 ? "max-w-2xl px-6 md:px-0 space-y-10" : "max-w-3xl pb-4"
                )}>

                    {/* Hero — shown when no messages */}
                    <AnimatePresence mode="wait">
                        {messages.length === 0 && (
                            <motion.div
                                initial={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -40, scale: 0.95 }}
                                transition={{ duration: 0.5, ease: "easeInOut" }}
                                className="text-center space-y-6"
                            >
                                {/* Big logo */}
                                <div className="flex flex-col items-center gap-4">
                                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[250px] bg-primary/20 blur-[100px] rounded-full -z-10 pointer-events-none" />
                                    {/* Hero logo — white card so any favicon colour shows clearly */}
                                    <div className="relative">
                                        <div className="w-24 h-24 rounded-3xl bg-white flex items-center justify-center overflow-hidden shadow-2xl shadow-primary/30 ring-4 ring-white/20 p-3">
                                            {logoUrl && !faviconError ? (
                                                <img
                                                    src={logoUrl}
                                                    alt={agentName}
                                                    className="w-full h-full object-contain"
                                                    onError={() => setFaviconError(true)}
                                                />
                                            ) : (
                                                <Bot className="w-12 h-12 text-primary" />
                                            )}
                                        </div>
                                        {/* Online indicator */}
                                        <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-green-500 ring-2 ring-background flex items-center justify-center">
                                            <span className="w-2.5 h-2.5 rounded-full bg-green-300 animate-ping" />
                                        </span>
                                    </div>
                                    <div>
                                        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-foreground">
                                            Hi! I'm {agentName}.
                                        </h1>
                                        <p className="mt-3 text-lg text-muted-foreground">
                                            Ask me anything about{" "}
                                            {agentUrl ? (
                                                <span className="text-primary font-medium">
                                                    {agentUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                                                </span>
                                            ) : "this business"}.
                                        </p>
                                    </div>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Messages */}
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
                                        m.role === "user" ? "justify-end" : "justify-start"
                                    )}>
                                        {m.role === "assistant" && (
                                            <div className="w-7 h-7 rounded-full bg-white ring-2 ring-primary/20 flex items-center justify-center shrink-0 mr-2 mt-1 overflow-hidden shadow-sm p-1">
                                                {logoUrl && !faviconError ? (
                                                    <img src={logoUrl} alt="" className="w-full h-full object-contain" />
                                                ) : (
                                                    <Bot className="w-3.5 h-3.5 text-primary" />
                                                )}
                                            </div>
                                        )}
                                        <div className={cn(
                                            "max-w-[85%] rounded-2xl px-5 py-3.5 text-sm leading-relaxed break-words",
                                            m.role === "user"
                                                ? "bg-primary text-primary-foreground rounded-br-sm"
                                                : "bg-white/10 dark:bg-zinc-800/80 text-slate-200 dark:text-slate-100 rounded-bl-sm border border-border/30"
                                        )}>
                                            {m.role === "assistant" ? (
                                                <div className="prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed text-slate-200 dark:text-slate-100 prose-p:text-slate-200 dark:prose-p:text-slate-100 prose-strong:text-white prose-li:text-slate-200">
                                                    <ReactMarkdown>{m.content}</ReactMarkdown>
                                                </div>
                                            ) : (
                                                <div className="whitespace-pre-wrap">{m.content}</div>
                                            )}
                                        </div>
                                    </div>
                                ))}

                                {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
                                    <div className="flex w-full justify-start py-2 px-1">
                                        <ShiningText text={`${agentName} is thinking...`} />
                                    </div>
                                )}

                                <div ref={messagesEndRef} className="h-0" />
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Input area */}
                    <div className={cn(
                        "w-full transition-all duration-500 z-50 px-6",
                        messages.length > 0 && "fixed bottom-0 left-0 right-0 py-4 flex justify-center"
                    )} style={messages.length > 0 ? { background: "linear-gradient(to top, #0a0f1e 0%, rgba(10,15,30,0.85) 60%, transparent 100%)" } : {}}>
                        <motion.div layout className="w-full max-w-2xl">
                            <PromptInput
                                value={input}
                                onValueChange={setInput}
                                isLoading={isLoading}
                                onSubmit={handleSubmit}
                                className="p-1.5 border-white/10 bg-white/5 backdrop-blur-2xl rounded-2xl shadow-2xl ring-1 ring-indigo-500/10 transition-all hover:bg-white/8 hover:border-indigo-400/20"
                            >
                                <div className="relative flex-1 flex items-center">
                                    <PromptInputTextarea className="text-sm py-0.5 px-2 z-10 bg-transparent text-white placeholder-slate-400" />
                                    {!input && (
                                        <div className="absolute left-2 pointer-events-none text-slate-400 dark:text-zinc-500 text-sm">
                                            <TextLoop interval={3}>
                                                {[
                                                    `Ask ${agentName} anything...`,
                                                    "What services do you offer?",
                                                    "How can I get started?",
                                                    "Where are you located?",
                                                ].map((text) => (
                                                    <span key={text}>{text}</span>
                                                ))}
                                            </TextLoop>
                                        </div>
                                    )}
                                </div>
                                <PromptInputActions className="justify-end pt-1.5 px-1">
                                    <PromptInputAction tooltip={isLoading ? "Generating..." : "Send"}>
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

                            {/* Powered by tag */}
                            <div className="flex items-center justify-center mt-2.5">
                                <a
                                    href="https://alenta.ai"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="group flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 dark:bg-white/5 border border-white/10 dark:border-white/10 hover:border-primary/30 transition-all duration-200 hover:bg-primary/5"
                                >
                                    <span className="text-[10px] text-muted-foreground/60 group-hover:text-muted-foreground transition-colors tracking-wide">
                                        Powered by
                                    </span>
                                    <span className="text-[10px] font-semibold bg-gradient-to-r from-violet-400 to-purple-500 bg-clip-text text-transparent">
                                        Alenta AI
                                    </span>
                                    <svg className="w-2.5 h-2.5 text-violet-400/70 group-hover:text-violet-400 transition-colors" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                                    </svg>
                                </a>
                            </div>

                        </motion.div>
                    </div>
                </div>
            </main>
        </div>
    )
}
