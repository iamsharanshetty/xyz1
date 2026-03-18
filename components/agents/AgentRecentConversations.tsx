"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { MessageCircle, User, Bot, ExternalLink, Clock, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { formatDistanceToNow } from "date-fns";
import ReactMarkdown from "react-markdown";
import { ScrollArea } from "@/components/ui/ScrollArea";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/Dialog";

interface Message {
    id: string;
    role: "user" | "assistant";
    content: string;
    timestamp: string;
}

interface Conversation {
    id: string;
    userMessage: string;
    assistantMessage: string | null;
    timestamp: string;
}

interface AgentRecentConversationsProps {
    agentId: string;
    initialConversations: Message[];
}

/**
 * Groups flat message pairs (user + assistant) back into Conversation objects.
 * Each pair shares a common base ID: `{convId}_user` and `{convId}_assistant`.
 */
function groupMessagesToConversations(messages: Message[]): Conversation[] {
    const map = new Map<string, Conversation>();

    // Sort descending by timestamp so the most recent come first
    const sorted = [...messages].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    sorted.forEach((msg) => {
        // Strip the trailing `_user` / `_assistant` suffix to get the conversation ID
        const parts = msg.id.split("_");
        const suffix = parts[parts.length - 1];
        const baseId =
            suffix === "user" || suffix === "assistant"
                ? parts.slice(0, -1).join("_")
                : msg.id;

        if (!map.has(baseId)) {
            map.set(baseId, {
                id: baseId,
                userMessage: "",
                assistantMessage: null,
                timestamp: msg.timestamp,
            });
        }

        const conv = map.get(baseId)!;
        if (msg.role === "user") {
            conv.userMessage = msg.content;
        } else {
            conv.assistantMessage = msg.content;
        }
    });

    return Array.from(map.values());
}

export function AgentRecentConversations({
    agentId,
    initialConversations,
}: AgentRecentConversationsProps) {
    const [conversations, setConversations] = useState<Conversation[]>(() =>
        groupMessagesToConversations(initialConversations)
    );
    const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const supabase = createClient();

    // ── Sync when initialConversations changes (e.g. after router.refresh()) ──
    useEffect(() => {
        setConversations(groupMessagesToConversations(initialConversations));
    }, [initialConversations]);

    // ── Manual + periodic refresh ──
    const fetchLatest = useCallback(async () => {
        setIsRefreshing(true);
        try {
            const { data, error } = await supabase
                .from("conversations")
                .select("id, user_message, assistant_response, created_at")
                .eq("agent_id", agentId)
                .order("created_at", { ascending: false })
                .limit(50);

            if (error || !data) return;

            const messages: Message[] = data.flatMap((row: any) => [
                {
                    id: `${row.id}_user`,
                    role: "user" as const,
                    content: row.user_message || "",
                    timestamp: row.created_at,
                },
                {
                    id: `${row.id}_assistant`,
                    role: "assistant" as const,
                    content: row.assistant_response || "",
                    timestamp: row.created_at,
                },
            ]);

            setConversations(groupMessagesToConversations(messages));
        } finally {
            setIsRefreshing(false);
        }
    }, [agentId, supabase]);

    // Poll every 30 seconds as a real-time fallback
    useEffect(() => {
        const interval = setInterval(fetchLatest, 30_000);
        return () => clearInterval(interval);
    }, [fetchLatest]);

    // ── Supabase Realtime subscription ──
    useEffect(() => {
        const channel = supabase
            .channel(`agent_conversations_${agentId}`)
            .on(
                "postgres_changes",
                {
                    event: "INSERT",
                    schema: "public",
                    table: "conversations",
                    filter: `agent_id=eq.${agentId}`,
                },
                (payload) => {
                    const row = payload.new as any;

                    // Build and prepend the new conversation immediately
                    const newConv: Conversation = {
                        id: row.id,
                        userMessage: row.user_message || "",
                        assistantMessage: row.assistant_response || null,
                        timestamp: row.created_at,
                    };

                    setConversations((prev) => {
                        // Avoid duplicates
                        if (prev.some((c) => c.id === newConv.id)) return prev;
                        return [newConv, ...prev];
                    });
                }
            )
            .on(
                "postgres_changes",
                {
                    event: "UPDATE",
                    schema: "public",
                    table: "conversations",
                    filter: `agent_id=eq.${agentId}`,
                },
                (payload) => {
                    const row = payload.new as any;
                    setConversations((prev) =>
                        prev.map((c) =>
                            c.id === row.id
                                ? {
                                    ...c,
                                    userMessage: row.user_message || c.userMessage,
                                    assistantMessage: row.assistant_response ?? c.assistantMessage,
                                }
                                : c
                        )
                    );
                }
            )
            .subscribe((status) => {
                // If realtime fails, trigger an immediate manual fetch
                if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    fetchLatest();
                }
            });

        return () => {
            supabase.removeChannel(channel);
        };
    }, [agentId, supabase, fetchLatest]);

    return (
        <>
            <Card className="glass-card rounded-2xl overflow-hidden border-none flex flex-col h-[600px]">
                <CardHeader className="pb-3">
                    <CardTitle className="text-lg flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                            <MessageCircle className="w-5 h-5 text-green-500" />
                            Recent Conversations
                        </span>
                        <button
                            onClick={fetchLatest}
                            disabled={isRefreshing}
                            className="p-1.5 rounded-lg hover:bg-muted/50 transition-colors text-muted-foreground/50 hover:text-muted-foreground disabled:opacity-40"
                            title="Refresh conversations"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                        </button>
                    </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 min-h-0 p-0">
                    {conversations.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-muted-foreground text-sm p-4">
                            <MessageCircle className="w-8 h-8 opacity-20 mb-2" />
                            <p>No conversations yet.</p>
                        </div>
                    ) : (
                        <ScrollArea className="h-full px-4 pb-4">
                            <div className="space-y-3 pr-2">
                                {conversations.map((conv) => (
                                    <div
                                        key={conv.id}
                                        onClick={() => setSelectedConv(conv)}
                                        className="group flex flex-col gap-2 p-4 rounded-xl border border-border/40 bg-card/30 hover:bg-card/80 hover:border-primary/20 backdrop-blur-sm transition-all cursor-pointer relative overflow-hidden"
                                    >
                                        <div className="flex justify-between items-center z-10">
                                            <div className="flex items-center gap-2">
                                                <Badge
                                                    variant="secondary"
                                                    className="bg-primary/10 text-primary text-[10px] px-1.5 py-0 h-5"
                                                >
                                                    User
                                                </Badge>
                                                <span className="text-xs text-muted-foreground tabular-nums flex items-center gap-1">
                                                    <Clock className="w-3 h-3" />
                                                    {formatDistanceToNow(new Date(conv.timestamp), {
                                                        addSuffix: true,
                                                    })}
                                                </span>
                                            </div>
                                            <ExternalLink className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </div>

                                        <p className="text-sm font-medium text-foreground/90 line-clamp-2 leading-relaxed z-10">
                                            {conv.userMessage || <span className="italic text-muted-foreground/50">No message</span>}
                                        </p>

                                        {conv.assistantMessage && (
                                            <div className="flex items-center gap-2 pt-2 mt-1 border-t border-border/20">
                                                <div className="w-5 h-5 rounded-full bg-green-500/10 flex items-center justify-center shrink-0">
                                                    <Bot className="w-3 h-3 text-green-600" />
                                                </div>
                                                <p className="text-xs text-muted-foreground line-clamp-1">
                                                    AI Replied
                                                </p>
                                            </div>
                                        )}

                                        {/* Hover Gradient Overlay */}
                                        <div className="absolute inset-0 bg-gradient-to-r from-primary/0 via-primary/5 to-primary/0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                    )}
                </CardContent>
            </Card>

            <Dialog
                open={!!selectedConv}
                onOpenChange={(open) => !open && setSelectedConv(null)}
            >
                <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-6 rounded-2xl gap-0 border-white/10 bg-zinc-950/80 backdrop-blur-xl">
                    <DialogHeader className="pb-4 border-b border-white/5">
                        <DialogTitle className="flex items-center gap-2">
                            Conversation Details
                            <span className="text-sm font-normal text-muted-foreground ml-2">
                                {selectedConv &&
                                    formatDistanceToNow(new Date(selectedConv.timestamp), {
                                        addSuffix: true,
                                    })}
                            </span>
                        </DialogTitle>
                    </DialogHeader>

                    {selectedConv && (
                        <ScrollArea className="flex-1 mt-4 -mr-4 pr-4">
                            <div className="space-y-6 pb-6">
                                {/* User Message */}
                                <div className="flex gap-4">
                                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-1">
                                        <User className="w-5 h-5 text-primary" />
                                    </div>
                                    <div className="flex-1 space-y-1">
                                        <div className="flex items-center gap-2">
                                            <span className="font-semibold text-sm">User</span>
                                        </div>
                                        <div className="text-sm bg-primary/5 text-foreground/90 p-4 rounded-2xl rounded-tl-none leading-relaxed">
                                            {selectedConv.userMessage}
                                        </div>
                                    </div>
                                </div>

                                {/* Assistant Message */}
                                {selectedConv.assistantMessage && (
                                    <div className="flex gap-4">
                                        <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center shrink-0 mt-1">
                                            <Bot className="w-5 h-5 text-zinc-400" />
                                        </div>
                                        <div className="flex-1 space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span className="font-semibold text-sm">AI Agent</span>
                                            </div>
                                            <div className="text-sm prose prose-sm dark:prose-invert max-w-none bg-white/5 p-4 rounded-2xl rounded-tl-none leading-relaxed">
                                                <ReactMarkdown>
                                                    {selectedConv.assistantMessage}
                                                </ReactMarkdown>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </ScrollArea>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
