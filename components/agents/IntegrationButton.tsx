"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Code, Check, Copy, MessageSquare } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";

interface IntegrationButtonProps {
    agent: any;
}

export function IntegrationButton({ agent }: IntegrationButtonProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [copied, setCopied] = useState(false);

    const origin = typeof window !== "undefined" ? window.location.origin : "https://alenta.ai";

    const embedCode = `<!-- Alenta AI Agent Embed -->
<script 
  src="${origin}/widget.js"
  data-agent-id="${agent.id}"
  data-primary-color="#8C36D1"
  defer
></script>`;

    const copyToClipboard = () => {
        navigator.clipboard.writeText(embedCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <>
            <Button variant="outline" size="sm" onClick={() => setIsOpen(true)}>
                <Code className="w-4 h-4 mr-2" /> Integration
            </Button>

            <Modal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                title="Integrate Agent"
                className="sm:max-w-2xl glass-card border-none shadow-2xl"
            >
                <div className="space-y-8 px-6 pb-8 pt-2">
                    <div className="space-y-3">
                        <h3 className="text-sm font-medium text-foreground/80 ml-1">Embed Code</h3>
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
                        <p className="text-[11px] text-muted-foreground/60 ml-1 mt-2.5">
                            Paste this code just before the closing <code>&lt;/body&gt;</code> tag of your website.
                        </p>
                    </div>

                    <Card className="bg-primary/5 border-primary/10 rounded-2xl overflow-hidden shadow-sm mt-2">
                        <CardHeader className="pb-3 px-5 pt-5">
                            <CardTitle className="text-base font-semibold text-foreground/90 flex items-center gap-2">
                                <MessageSquare className="w-4 h-4 text-primary" /> Installation Steps
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="text-sm space-y-4 px-5 pb-6 text-muted-foreground/80 leading-relaxed">
                            {[
                                "Copy the code snippet above.",
                                "Paste it into your website's HTML, just before the </body> tag.",
                                "Reload your website — the AI chat widget will appear instantly.",
                            ].map((step, i) => (
                                <div key={i} className="flex items-start gap-3">
                                    <div className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                                        {i + 1}
                                    </div>
                                    <p>{step}</p>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                </div>
            </Modal>
        </>
    );
}
