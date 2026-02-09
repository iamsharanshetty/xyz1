"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";

interface Message {
    id: string;
    role: "user" | "assistant";
    content: string;
    timestamp: string;
}

interface AgentRecentConversationsProps {
    agentId: string;
    initialConversations: Message[];
}

export function AgentRecentConversations({ agentId, initialConversations }: AgentRecentConversationsProps) {
    const [conversations, setConversations] = useState<Message[]>(initialConversations);
    const supabase = createClient();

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
                    // New conversation row inserted
                    const newRow = payload.new;

                    // Create two message objects (assuming the table stores pairs or the UI shows it this way)
                    const newMessages: Message[] = [];

                    if (newRow.assistant_response) {
                        newMessages.push({
                            id: `${newRow.id}_assistant`,
                            role: "assistant",
                            content: newRow.assistant_response,
                            timestamp: newRow.created_at
                        });
                    }

                    if (newRow.user_message) {
                        newMessages.push({
                            id: `${newRow.id}_user`,
                            role: "user",
                            content: newRow.user_message,
                            timestamp: newRow.created_at
                        });
                    }

                    // Prepend to list
                    setConversations(prev => [...newMessages, ...prev]);
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [agentId, supabase]);

    return (
        <Card className="glass-card rounded-2xl overflow-hidden border-none">
            <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                    <MessageCircle className="w-5 h-5 text-green-500" /> Recent Conversations
                </CardTitle>
            </CardHeader>
            <CardContent>
                {conversations.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-sm">
                        No messages yet. Try testing your agent!
                    </div>
                ) : (
                    <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2">
                        {conversations.map((msg) => (
                            <div key={msg.id} className="flex flex-col gap-1 p-4 rounded-xl border border-border/40 bg-card/30 backdrop-blur-sm transition-all hover:bg-card/50">
                                <div className="flex justify-between items-center">
                                    <Badge
                                        variant="secondary"
                                        className={cn(
                                            "text-xs capitalize",
                                            msg.role === 'user' ? "bg-blue-500/10 text-blue-600" : "bg-green-500/10 text-green-600"
                                        )}
                                    >
                                        {msg.role}
                                    </Badge>
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                        {formatDistanceToNow(new Date(msg.timestamp), { addSuffix: true })}
                                    </span>
                                </div>
                                <div className="text-sm mt-1">
                                    {msg.role === 'assistant' || msg.role === 'assistant' ? (
                                        <ReactMarkdown
                                            components={{
                                                p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
                                                strong: ({ children }) => <strong className="font-bold text-foreground">{children}</strong>,
                                                ul: ({ children }) => <ul className="list-disc ml-4 mb-2">{children}</ul>,
                                                ol: ({ children }) => <ol className="list-decimal ml-4 mb-2">{children}</ol>,
                                                li: ({ children }) => <li className="mb-1">{children}</li>,
                                            }}
                                        >
                                            {msg.content}
                                        </ReactMarkdown>
                                    ) : (
                                        <p className="whitespace-pre-wrap">{msg.content}</p>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
