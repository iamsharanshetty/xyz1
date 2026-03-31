"use client";

import { useChat } from "@ai-sdk/react";
import { useState, useRef, useEffect } from "react";
import { Send, MessageCircle, Globe, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import { ShiningText } from "@/components/ui/ShiningText";

interface AgentPreviewTabProps {
    agent: {
        id: string;
        name: string;
        settings: {
            url?: string;
            persona?: string;
            logoUrl?: string;
            primaryColor?: string;
        };
    };
}

function getFaviconUrl(siteUrl: string): string {
    try {
        const url = new URL(siteUrl);
        return `https://www.google.com/s2/favicons?domain=${url.hostname}&sz=64`;
    } catch {
        return "";
    }
}

const PRIMARY_COLOR = "#8C36D1";

export function AgentPreviewTab({ agent }: AgentPreviewTabProps) {
    const siteUrl = agent.settings?.url || "";
    // Prioritize explicitly saved logo, fallback to extracted favicon, or nothing
    const faviconUrl = agent.settings?.logoUrl || (siteUrl ? getFaviconUrl(siteUrl) : "");
    const primaryColor = agent.settings?.primaryColor || PRIMARY_COLOR;
    const [input, setInput] = useState("");
    const [faviconError, setFaviconError] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const { messages, status, error, append, reload } = useChat({
        api: "/api/v2/chat",
        body: { agentId: agent.id },
        onError: (err: Error) => {
            console.error("Preview chat error:", err);
        },
    });

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const isChatLoading = status !== 'ready';
        if (!input.trim() || isChatLoading) return;
        append({ role: "user", content: input });
        setInput("");
    };

    const bgPrimary = { backgroundColor: primaryColor };

    return (
        <div className="space-y-6">
            {/* Header info */}
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-muted/30 border border-border/30">
                <Sparkles className="w-5 h-5 text-purple-400 shrink-0" />
                <div>
                    <p className="text-sm font-medium">Live Agent Preview</p>
                    <p className="text-xs text-muted-foreground">
                        This is exactly how your agent will appear and respond on your website. Try asking it a question.
                    </p>
                </div>
            </div>

            {/* Browser-like mockup wrapper */}
            <div className="max-w-[420px] mx-auto">
                {/* Browser chrome */}
                <div className="rounded-t-2xl bg-zinc-800/80 border border-zinc-700/50 px-4 py-2.5 flex items-center gap-3">
                    <div className="flex gap-1.5">
                        <div className="w-3 h-3 rounded-full bg-red-500/70" />
                        <div className="w-3 h-3 rounded-full bg-yellow-500/70" />
                        <div className="w-3 h-3 rounded-full bg-green-500/70" />
                    </div>
                    {siteUrl && (
                        <div className="flex-1 flex items-center gap-2 bg-zinc-700/50 rounded-md px-3 py-1">
                            <Globe className="w-3 h-3 text-zinc-400 shrink-0" />
                            <span className="text-xs text-zinc-400 truncate">{siteUrl}</span>
                        </div>
                    )}
                </div>

                {/* Chat widget */}
                <div className="rounded-b-2xl border border-t-0 border-zinc-700/50 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col h-[560px]">
                    {/* Chat Header */}
                    <div
                        className="p-4 flex items-center gap-3 text-white shrink-0"
                        style={bgPrimary}
                    >
                        {/* Logo / Avatar */}
                        <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center overflow-hidden shrink-0 ring-2 ring-white/30">
                            {faviconUrl && !faviconError ? (
                                <img
                                    src={faviconUrl}
                                    alt={agent.name}
                                    className="w-6 h-6 object-contain"
                                    onError={() => setFaviconError(true)}
                                />
                            ) : (
                                <MessageCircle className="w-5 h-5 text-white" />
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <h3 className="font-bold text-sm leading-tight truncate">{agent.name}</h3>
                            <div className="flex items-center gap-1.5 opacity-80">
                                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                                <span className="text-[10px] uppercase font-semibold tracking-wider">Online</span>
                            </div>
                        </div>
                    </div>

                    {/* Messages */}
                    <div className="flex-1 overflow-y-auto p-4 bg-slate-50 dark:bg-slate-950/50 space-y-3 scroll-smooth">
                        {messages.length === 0 && (
                            <div className="text-center text-slate-400 mt-8 space-y-2">
                                <div
                                    className="w-12 h-12 rounded-full mx-auto flex items-center justify-center"
                                    style={bgPrimary}
                                >
                                    {faviconUrl && !faviconError ? (
                                        <img
                                            src={faviconUrl}
                                            alt={agent.name}
                                            className="w-7 h-7 object-contain"
                                        />
                                    ) : (
                                        <MessageCircle className="w-6 h-6 text-white" />
                                    )}
                                </div>
                                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                                    Hi! I'm {agent.name}.
                                </p>
                                <p className="text-xs text-slate-400">
                                    How can I help you today?
                                </p>
                                {/* Suggested questions */}
                                <div className="flex flex-col gap-2 mt-4">
                                    {["What services do you offer?", "How can I get started?", "What are your pricing plans?"].map((q) => (
                                        <button
                                            key={q}
                                            onClick={() => {
                                                append({ role: "user", content: q });
                                            }}
                                            className="text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-purple-400/50 hover:text-purple-500 transition-all text-left"
                                        >
                                            {q}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {messages.map((m) => (
                            <div
                                key={m.id}
                                className={cn(
                                    "flex w-full",
                                    m.role === "user" ? "justify-end" : "justify-start"
                                )}
                            >
                                {m.role === "assistant" && (
                                    <div className="w-6 h-6 rounded-full mr-2 flex items-center justify-center shrink-0 mt-1 overflow-hidden" style={bgPrimary}>
                                        {faviconUrl && !faviconError ? (
                                            <img src={faviconUrl} alt="" className="w-4 h-4 object-contain" />
                                        ) : (
                                            <MessageCircle className="w-3 h-3 text-white" />
                                        )}
                                    </div>
                                )}
                                <div
                                    className={cn(
                                        "max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm",
                                        m.role === "user"
                                            ? "text-white rounded-br-none"
                                            : "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-none"
                                    )}
                                    style={m.role === "user" ? bgPrimary : {}}
                                >
                                    {m.role === "user" ? (
                                        m.content
                                    ) : (
                                        <ReactMarkdown
                                            components={{
                                                p: ({ children }) => <p className="mb-1.5 last:mb-0">{children}</p>,
                                                strong: ({ children }) => <strong className="font-bold">{children}</strong>,
                                                ul: ({ children }) => <ul className="list-disc ml-4 mb-1.5">{children}</ul>,
                                                li: ({ children }) => <li className="mb-0.5">{children}</li>,
                                            }}
                                        >
                                            {m.content}
                                        </ReactMarkdown>
                                    )}
                                </div>
                            </div>
                        ))}

                        {status !== 'ready' && (messages.length === 0 || messages[messages.length - 1]?.role !== "assistant" || !messages[messages.length - 1]?.content) && (
                            <div className="flex w-full justify-start">
                                <div className="w-6 h-6 rounded-full mr-2 flex items-center justify-center shrink-0 mt-1" style={bgPrimary}>
                                    <MessageCircle className="w-3 h-3 text-white" />
                                </div>
                                <ShiningText text={`${agent.name} is thinking...`} />
                            </div>
                        )}

                        {error && (
                            <div className="text-center text-red-400 text-xs">
                                Something went wrong.{" "}
                                <button onClick={() => reload()} className="underline">Retry</button>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input */}
                    <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                        <form onSubmit={handleSubmit} className="flex items-center gap-2">
                            <input
                                className="flex-1 bg-slate-100 dark:bg-slate-800 px-4 py-2.5 rounded-full text-sm outline-none focus:ring-2 focus:ring-purple-500/30 dark:text-white transition-all"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                placeholder="Type a message..."
                                disabled={status !== 'ready'}
                            />
                            <button
                                type="submit"
                                disabled={status !== 'ready' || !input.trim()}
                                className="p-2.5 rounded-full text-white shadow-md disabled:opacity-40 hover:opacity-90 transition-all active:scale-95"
                                style={bgPrimary}
                            >
                                <Send className="w-4 h-4 ml-0.5" />
                            </button>
                        </form>
                        <p className="text-center text-[10px] text-slate-400 mt-2">
                            Powered by <span className="font-semibold">Alenta AI</span>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
