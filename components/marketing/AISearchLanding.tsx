"use client"

import { useEffect, useState } from "react"
import { Navbar } from "@/components/Navbar"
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
import { motion } from "framer-motion"
import { cn } from "@/lib/utils"
import { useTheme } from "next-themes"

export function AISearchLanding() {
    const { resolvedTheme } = useTheme()
    const [color, setColor] = useState("#ffffff")
    const [input, setInput] = useState("")
    const [isLoading, setIsLoading] = useState(false)

    useEffect(() => {
        setColor(resolvedTheme === "dark" ? "#ffffff" : "#000000")
    }, [resolvedTheme])

    const handleSubmit = () => {
        if (!input.trim() || isLoading) return
        setIsLoading(true)
        // Simulate navigation or search
        setTimeout(() => {
            setIsLoading(false)
        }, 2000)
    }

    const suggestions = [
        { text: "Analyze my website traffic", icon: Zap },
        { text: "Help me set up an AI agent", icon: Sparkles },
        { text: "How to capture more leads?", icon: MessageCircle },
        { text: "What's the latest in AI tech?", icon: Globe },
    ]

    return (
        <div className="relative min-h-screen bg-white dark:bg-black flex flex-col transition-colors selection:bg-blue-500/30 overflow-hidden">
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
                quantity={150}
                ease={80}
                color={color}
                refresh
            />

            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-20 mt-0">
                <div className="w-full max-w-2xl space-y-10">
                    {/* Hero text */}
                    <div className="text-center space-y-4">
                        <BlurIn
                            word="What would you like to build?"
                            className="text-4xl md:text-5xl font-bold tracking-tight text-slate-900 dark:text-white"
                        />
                        <div className="text-lg text-slate-500 dark:text-slate-400 h-7 flex justify-center items-center">
                            <BlurredStagger text="Create and manage AI agents for your business in seconds." />
                        </div>
                    </div>

                    {/* Search Box */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.4, delay: 0.2 }}
                        className="w-full"
                    >
                        <PromptInput
                            value={input}
                            onValueChange={setInput}
                            isLoading={isLoading}
                            onSubmit={handleSubmit}
                            className="p-3 border-slate-200/60 dark:border-white/10 bg-white/40 dark:bg-zinc-900/40 backdrop-blur-3xl rounded-2xl shadow-xl transition-all hover:bg-white/60 dark:hover:bg-zinc-900/60"
                        >
                            <PromptInputTextarea
                                placeholder="Ask Alenta AI to help you build or analyze..."
                                className="text-base py-1 px-2 min-h-[48px] placeholder:text-slate-400 dark:placeholder:text-zinc-500"
                            />
                            <PromptInputActions className="justify-end pt-3 px-1">
                                <PromptInputAction
                                    tooltip={isLoading ? "Stop generating" : "Send"}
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
                    </motion.div>

                    {/* Suggestions */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.5, delay: 0.3 }}
                        className="flex flex-wrap items-center justify-center gap-2 pt-2 max-w-2xl mx-auto"
                    >
                        {suggestions.map((s, i) => (
                            <NeonButton
                                key={i}
                                onClick={() => setInput(s.text)}
                                variant="default"
                                size="sm"
                                className="flex items-center gap-2 px-4 py-2 bg-white/50 dark:bg-zinc-900/40 backdrop-blur-sm whitespace-nowrap shadow-sm"
                            >
                                <s.icon className="size-3.5" />
                                <span className="text-xs font-medium">{s.text}</span>
                            </NeonButton>
                        ))}
                    </motion.div>
                </div>
            </main>
        </div>
    )
}
