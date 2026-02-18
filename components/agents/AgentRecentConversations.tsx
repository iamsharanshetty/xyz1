"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { MessageCircle, User, Bot, ExternalLink, Clock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import { ScrollArea } from "@/components/ui/ScrollArea";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/Dialog";

interface Message {
    id: string;
    role: "user" | "assistant";
    content: string;
    timestamp: string;
}

interface Interaction {
    id: string; // The base conversation ID
    userMessage: string;
    assistantMessage: string | null;
    timestamp: string;
}

interface AgentRecentConversationsProps {
    agentId: string;
    initialConversations: Message[];
}

export function AgentRecentConversations({ agentId, initialConversations }: AgentRecentConversationsProps) {
    const [interactions, setInteractions] = useState<Interaction[]>([]);
    const [selectedInteraction, setSelectedInteraction] = useState<Interaction | null>(null);
    const supabase = createClient();

    // Process initial messages into interactions
    useEffect(() => {
        const grouped = groupMessagesToInteractions(initialConversations);
        setInteractions(grouped);
    }, [initialConversations]);

    // Helper to group flat messages into interactions based on ID patterns or timestamps
    const groupMessagesToInteractions = (messages: Message[]): Interaction[] => {
        const interactionMap = new Map<string, Interaction>();

        // Sort by timestamp descending first
        const sorted = [...messages].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

        sorted.forEach(msg => {
            // IDs are formatted as `${conv.id}_user` or `${conv.id}_assistant`
            const baseId = msg.id.split('_').slice(0, -1).join('_') || msg.id;

            if (!interactionMap.has(baseId)) {
                interactionMap.set(baseId, {
                    id: baseId,
                    userMessage: "",
                    assistantMessage: null,
                    timestamp: msg.timestamp
                });
            }

            const interaction = interactionMap.get(baseId)!;

            if (msg.role === 'user') {
                interaction.userMessage = msg.content;
            } else {
                interaction.assistantMessage = msg.content;
            }
        });

        return Array.from(interactionMap.values());
    };

    useEffect(() => {
        const channel = supabase
            .channel(`agent_convos_${agentId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'conversations',
                    filter: `agent_id=eq.${agentId}`
                },
                (payload) => {
                    const newRow = payload.new;

                    // Create new interaction
                    const newInteraction: Interaction = {
                        id: newRow.id,
                        userMessage: newRow.user_message || "",
                        assistantMessage: newRow.assistant_response || null,
                        timestamp: newRow.created_at
                    };

                    setInteractions(prev => [newInteraction, ...prev]);
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [agentId, supabase]);

    return (
        <>
            <Card className="glass-card rounded-2xl overflow-hidden border-none flex flex-col h-[600px]">
                <CardHeader className="pb-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                        <MessageCircle className="w-5 h-5 text-green-500" /> Recent Conversations
                    </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 min-h-0 p-0">
                    {interactions.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-muted-foreground text-sm p-4">
                            <MessageCircle className="w-8 h-8 opacity-20 mb-2" />
                            <p>No conversations yet.</p>
                        </div>
                    ) : (
                        <ScrollArea className="h-full px-4 pb-4">
                            <div className="space-y-3 pr-2">
                                {interactions.map((interaction) => (
                                    <div
                                        key={interaction.id}
                                        onClick={() => setSelectedInteraction(interaction)}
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
                                                    {formatDistanceToNow(new Date(interaction.timestamp), { addSuffix: true })}
                                                </span>
                                            </div>
                                            <ExternalLink className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </div>

                                        <p className="text-sm font-medium text-foreground/90 line-clamp-2 leading-relaxed z-10">
                                            {interaction.userMessage}
                                        </p>

                                        {interaction.assistantMessage && (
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

            <Dialog open={!!selectedInteraction} onOpenChange={(open) => !open && setSelectedInteraction(null)}>
                <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-6 rounded-2xl gap-0 border-white/10 bg-zinc-950/80 backdrop-blur-xl">
                    <DialogHeader className="pb-4 border-b border-white/5">
                        <DialogTitle className="flex items-center gap-2">
                            Conversation Details
                            <span className="text-sm font-normal text-muted-foreground ml-2">
                                {selectedInteraction && formatDistanceToNow(new Date(selectedInteraction.timestamp), { addSuffix: true })}
                            </span>
                        </DialogTitle>
                    </DialogHeader>

                    {selectedInteraction && (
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
                                            {selectedInteraction.userMessage}
                                        </div>
                                    </div>
                                </div>

                                {/* Assistant Message */}
                                {selectedInteraction.assistantMessage && (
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
                                                    {selectedInteraction.assistantMessage}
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
