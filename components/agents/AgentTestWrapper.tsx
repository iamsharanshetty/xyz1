"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { MessageSquare, Code, Check, Copy } from "lucide-react";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { Modal } from "@/components/ui/Modal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

interface AgentTestWrapperProps {
    agent: any;
}

export function AgentTestWrapper({ agent }: AgentTestWrapperProps) {
    const [isInternalChatOpen, setIsInternalChatOpen] = useState(false);
    const [isIntegrationOpen, setIsIntegrationOpen] = useState(false);

    // Embed Code Generation - safe for SSR
    const [origin, setOrigin] = useState("https://alenta.ai");

    // Set origin on mount
    useState(() => {
        if (typeof window !== 'undefined') {
            setOrigin(window.location.origin);
        }
    });

    const embedCode = `<!-- Alenta AI AI Agent Embed -->
<script 
  src="${origin}/widget.js"
  data-agent-id="${agent.id}"
  data-primary-color="#2563eb"
  defer
></script>`;

    const [copied, setCopied] = useState(false);
    const copyToClipboard = () => {
        navigator.clipboard.writeText(embedCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const searchParams = useSearchParams();
    const showWarning = !!searchParams.get('jobId');

    return (
        <>
            <div className="flex gap-2">
                {/* Integration Modal Trigger */}
                <Button variant="outline" size="sm" onClick={() => setIsIntegrationOpen(true)}>
                    <Code className="w-4 h-4 mr-2" /> Integration
                </Button>

                <Modal
                    isOpen={isIntegrationOpen}
                    onClose={() => setIsIntegrationOpen(false)}
                    title="Integrate Agent"
                    className="sm:max-w-2xl glass-card border-none shadow-2xl rounded-3xl"
                >
                    <div className="space-y-6 py-4">
                        <div className="space-y-2">
                            <h3 className="text-sm font-medium">Embed Code</h3>
                            <div className="relative group">
                                <pre className="p-5 rounded-2xl bg-zinc-950/80 backdrop-blur-sm text-zinc-50 overflow-x-auto text-sm font-mono border border-white/5 shadow-inner">
                                    <code>{embedCode}</code>
                                </pre>
                                <Button
                                    size="icon"
                                    variant="secondary"
                                    className="absolute top-3 right-3 h-9 w-9 bg-white/10 hover:bg-white/20 text-white/70 border-white/10 ring-0 focus-visible:ring-1 focus-visible:ring-white/20 transition-all"
                                    onClick={copyToClipboard}
                                >
                                    {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                                </Button>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Paste this code just before the closing <code>&lt;/body&gt;</code> tag of your website.
                            </p>
                        </div>

                        <Card className="bg-blue-500/5 border-blue-500/10 rounded-2xl overflow-hidden">
                            <CardHeader className="pb-3 px-5 pt-5">
                                <CardTitle className="text-base font-semibold text-foreground/90 flex items-center gap-2">
                                    <MessageSquare className="w-4 h-4 text-blue-500" /> Testing Instructions
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="text-sm space-y-3 px-5 pb-5 text-muted-foreground leading-relaxed">
                                <div className="flex items-start gap-3">
                                    <div className="w-5 h-5 rounded-full bg-blue-500/10 text-blue-600 flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">1</div>
                                    <p>Copy the code snippet above.</p>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-5 h-5 rounded-full bg-blue-500/10 text-blue-600 flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">2</div>
                                    <p>Paste it into your website's HTML, ideally just before the <code>&lt;/body&gt;</code> tag.</p>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-5 h-5 rounded-full bg-blue-500/10 text-blue-600 flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">3</div>
                                    <p>Reload your website - the AI chat widget will appear instantly.</p>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </Modal>

                {/* Test Agent Button */}
                <Button
                    size="sm"
                    className="bg-blue-600 text-white hover:bg-blue-700 shadow-sm"
                    onClick={() => setIsInternalChatOpen(!isInternalChatOpen)}
                >
                    <MessageSquare className="w-4 h-4 mr-2" />
                    {isInternalChatOpen ? 'Close Test' : 'Test Agent'}
                </Button>
            </div>

            {/* The Actual Widget (Controlled) */}
            <div className={cn(
                "fixed inset-0 z-50 pointer-events-none transition-all duration-500 ease-in-out",
                isInternalChatOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-10"
            )}>
                <ChatWidget
                    agentId={agent.id}
                    title={agent.name}
                    primaryColor="#2563eb"
                    isOpen={isInternalChatOpen}
                    showWarning={showWarning}
                />
            </div>
        </>
    );
}
