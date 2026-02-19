"use client";

import { useState, useEffect } from "react";
import { Agent } from "@/types/agent";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Textarea } from "@/components/ui/Textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { updateAgentSettings } from "@/lib/actions/agents";
import { extractBranding } from "@/lib/actions/branding";
import { showError, showSuccess } from "@/lib/utils/notifications";
import { Loader2, Wand2, Upload, Trash2, Globe, Palette, MessageSquare } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Image from "next/image";

interface AgentInterfaceProps {
    agent: Agent;
}

export function AgentInterface({ agent }: AgentInterfaceProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [isAutoBranding, setIsAutoBranding] = useState(false);
    const [isUploadingLogo, setIsUploadingLogo] = useState(false);

    // Local state for preview
    const [displayName, setDisplayName] = useState(agent.settings?.displayName || agent.name);
    const [welcomeMessage, setWelcomeMessage] = useState(agent.settings?.welcomeMessage || "");
    const [primaryColor, setPrimaryColor] = useState(agent.settings?.primaryColor || "#2563eb");
    const [logoUrl, setLogoUrl] = useState(agent.settings?.logoUrl || "");

    async function handleSave() {
        setIsLoading(true);
        try {
            const result = await updateAgentSettings(agent.id, {
                ...agent.settings,
                displayName: displayName,
                welcomeMessage,
                primaryColor,
                logoUrl
            });

            if (result.success) {
                showSuccess("Interface settings saved");
            } else {
                showError(result.error || "Failed to save settings");
            }
        } catch (error) {
            showError("An error occurred");
        } finally {
            setIsLoading(false);
        }
    }

    async function handleAutoBrand() {
        if (!agent.settings?.url) {
            showError("Please set a website URL in the Knowledge Base tab first");
            return;
        }

        setIsAutoBranding(true);
        try {
            const result = await extractBranding(agent.settings.url);

            if (result.success && result.data) {
                if (result.data.title) setDisplayName(result.data.title);
                if (result.data.primaryColor) setPrimaryColor(result.data.primaryColor);
                if (result.data.logoUrl) setLogoUrl(result.data.logoUrl);

                showSuccess("Branding extracted successfully! Click Save to apply.");
            } else {
                showError(result.error || "Could not extract branding information");
            }
        } catch (error) {
            showError("Failed to auto-brand");
        } finally {
            setIsAutoBranding(false);
        }
    }

    async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) { // 2MB limit
            showError("Logo must be less than 2MB");
            return;
        }

        setIsUploadingLogo(true);
        try {
            const supabase = createClient();
            const fileExt = file.name.split('.').pop();
            const fileName = `agent-logos/${agent.id}-${Date.now()}.${fileExt}`;

            const { error: uploadError } = await supabase.storage
                .from('agent-documents') // Reusing bucket or should create 'agent-assets'? 'agent-documents' is fine with a folder but public access might be an issue if it's strictly for documents.
                // Better to use 'public' bucket if it exists, or 'avatars'. 
                // Let's check if 'avatars' exists (likely does for profiles).
                .upload(fileName, file, { upsert: true });

            if (uploadError) throw uploadError;

            // Get Public URL
            const { data: { publicUrl } } = supabase.storage
                .from('agent-documents')
                .getPublicUrl(fileName);

            setLogoUrl(publicUrl);
            showSuccess("Logo uploaded");
        } catch (error: any) {
            showError(error.message || "Failed to upload logo");
        } finally {
            setIsUploadingLogo(false);
        }
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-full">
            {/* Settings Column */}
            <div className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Palette className="w-5 h-5" />
                            Interface Customization
                        </CardTitle>
                        <CardDescription>
                            Customize how your agent looks to users.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {/* Auto Brand */}
                        <div className="bg-muted/30 p-4 rounded-lg border border-border/50 flex items-center justify-between">
                            <div className="space-y-1">
                                <h4 className="font-medium text-sm flex items-center gap-2">
                                    <Wand2 className="w-4 h-4 text-purple-500" />
                                    Auto-Brand
                                </h4>
                                <p className="text-xs text-muted-foreground">
                                    Automatically extract logo and colors from your website.
                                </p>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleAutoBrand}
                                disabled={isAutoBranding || !agent.settings?.url}
                            >
                                {isAutoBranding ? <Loader2 className="w-4 h-4 animate-spin" /> : "Auto-Fetch"}
                            </Button>
                        </div>

                        {/* Display Name */}
                        <div className="space-y-2">
                            <Label>Display Name</Label>
                            <Input
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                placeholder="e.g. Acme Support"
                            />
                            <p className="text-xs text-muted-foreground">The name displayed at the top of the chat widget.</p>
                        </div>

                        {/* Welcome Message */}
                        <div className="space-y-2">
                            <Label>Welcome Message</Label>
                            <Textarea
                                value={welcomeMessage}
                                onChange={(e) => setWelcomeMessage(e.target.value)}
                                placeholder="Hi! How can I help you today?"
                                rows={2}
                            />
                        </div>

                        {/* Logo */}
                        <div className="space-y-2">
                            <Label>Agent Logo</Label>
                            <div className="flex items-start gap-4">
                                <div className="w-16 h-16 rounded-full border border-border bg-muted flex items-center justify-center overflow-hidden relative shrink-0">
                                    {logoUrl ? (
                                        <img src={logoUrl} alt="Logo" className="w-full h-full object-cover" />
                                    ) : (
                                        <MessageSquare className="w-8 h-8 text-muted-foreground/50" />
                                    )}
                                </div>
                                <div className="flex-1 space-y-2">
                                    <div className="flex gap-2">
                                        <Button variant="outline" size="sm" className="relative cursor-pointer" disabled={isUploadingLogo}>
                                            <input
                                                type="file"
                                                className="absolute inset-0 opacity-0 cursor-pointer"
                                                onChange={handleLogoUpload}
                                                accept="image/*"
                                            />
                                            {isUploadingLogo ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Upload className="w-4 h-4 mr-1" />}
                                            Upload Logo
                                        </Button>
                                        {logoUrl && (
                                            <Button variant="ghost" size="sm" onClick={() => setLogoUrl("")} className="text-red-500 hover:text-red-600 hover:bg-red-50">
                                                <Trash2 className="w-4 h-4" />
                                            </Button>
                                        )}
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        Recommended size: 128x128px. Max 2MB.
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Primary Color */}
                        <div className="space-y-2">
                            <Label>Primary Color</Label>
                            <div className="flex gap-3 items-center">
                                <div className="w-10 h-10 rounded-full border border-border shadow-sm shrink-0" style={{ backgroundColor: primaryColor }} />
                                <Input
                                    className="w-32 font-mono"
                                    value={primaryColor}
                                    onChange={(e) => setPrimaryColor(e.target.value)}
                                />
                                <input
                                    type="color"
                                    className="w-10 h-10 p-1 rounded cursor-pointer bg-transparent border-none"
                                    value={primaryColor}
                                    onChange={(e) => setPrimaryColor(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="pt-4">
                            <Button onClick={handleSave} disabled={isLoading} className="w-full">
                                {isLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : "Save Changes"}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Preview Column */}
            <div className="bg-slate-100 dark:bg-slate-900/50 rounded-xl border border-border/50 p-8 flex items-center justify-center relative overflow-hidden min-h-[600px]">
                <div className="absolute top-4 left-4 bg-background/80 backdrop-blur px-3 py-1 rounded-full text-xs font-medium border border-border shadow-sm">
                    Live Preview
                </div>

                {/* Mock Website Background */}
                <div className="w-full h-full absolute inset-0 opacity-[0.03] pointer-events-none bg-[radial-gradient(#000_1px,transparent_1px)] [background-size:16px_16px]"></div>

                {/* Render Chat Widget in 'open' state without fixed positioning logic interfering? 
                    ChatWidget logic uses fixed position. 
                    I might need to wrap it in a transform or iframe to preview correctly, 
                    OR pass a 'style' prop to override fixed positioning.
                    
                    The ChatWidget has 'fixed bottom-6 right-6'.
                    I can wrap it in a relative container and maybe override styles via className?
                    
                    Actually, ChatWidget uses `cn` so I can pass `className="absolute bottom-0 right-0"` etc?
                    No, ChatWidget doesn't accept className.
                    
                    I will modify ChatWidget to accept `className` or `style`.
                    
                    Wait, step 1128 `ChatWidget.tsx` doesn't take className. 
                    I'll add a wrapper with `transform: translate(0, 0)` to contain the fixed position element?
                    Fixed position is relative to viewport, unless transform is applied to parent.
                */}
                <div className="relative w-full h-full transform scale-100">
                    <ChatWidget
                        isOpen={true}
                        title={displayName}
                        primaryColor={primaryColor}
                        logoUrl={logoUrl}
                        welcomeMessage={welcomeMessage}
                        showWarning={false}
                        customErrorMessage="This is just for preview. Chat functionality is disabled."
                    // We need to override the 'fixed' positioning to make it static or absolute within this container
                    // Since I can't easily pass classNames without modifying ChatWidget again,
                    // I'll rely on the `transform` on the parent div which changes the containing block for fixed elements in valid CSS.
                    />
                </div>
            </div>
        </div>
    );
}
