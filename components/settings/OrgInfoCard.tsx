"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { updateSettings } from "@/lib/actions/settings";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Upload } from "lucide-react";
import { showError, showSuccess } from "@/lib/utils/notifications";
import Image from "next/image";

import { Organization } from "@/types/organization";

interface OrgInfoCardProps {
    initialName: string;
    initialWebsite: string;
    initialLogo?: string;
    organization?: Organization | null;
}

export function OrgInfoCard({ initialName, initialWebsite, initialLogo, organization }: OrgInfoCardProps) {
    const [orgName, setOrgName] = useState(initialName);
    const [website, setWebsite] = useState(initialWebsite);
    const [logoUrl, setLogoUrl] = useState(initialLogo);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Sync state with props on re-validation
    useEffect(() => {
        setOrgName(initialName);
        setWebsite(initialWebsite);
        if (initialLogo) setLogoUrl(initialLogo);
    }, [initialName, initialWebsite, initialLogo]);

    const handleSave = async () => {
        setSaving(true);

        if (!organization?.id) {
            showError("Organization ID missing");
            setSaving(false);
            return;
        }

        // Update Org Name
        if (orgName !== initialName) {
            const { updateOrganizationName } = await import("@/lib/actions/organization");
            const res = await updateOrganizationName(organization.id, orgName);
            if (!res.success) {
                showError("Failed to update organization name: " + (res.error || "Unknown error"));
                setSaving(false);
                return;
            }
        }

        // Update Logo properly on the organization record
        if (logoUrl !== initialLogo) {
            const { updateOrganizationLogo } = await import("@/lib/actions/organization");
            // @ts-expect-error -- updateOrganizationLogo types may not align exactly with String|undefined
            const res = await updateOrganizationLogo(organization.id, logoUrl!);
            if (!res.success) {
                showError("Failed to update organization logo: " + (res.error || "Unknown error"));
            }
        }

        // Update other settings via profile/onboarding for now (legacy)
        // or we could move website/logo to organizations table too if those columns exist.
        // For now, let's keep website/logo in profile/onboarding if that's where they are,
        // or just update name since that's what the user asked for (Realtime Header Update).

        const res = await updateSettings({
            org_name: orgName, // Keep syncing to profile for fallback
            org_website: website,
            // org_logo: logoUrl // No longer needed here as we save to org table
        });

        if (res.success) {
            showSuccess("Organization settings updated");
        } else {
            showError("Failed to update settings");
        }
        setSaving(false);
    };

    const handleUploadClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) {
            showError("File size must be less than 2MB");
            return;
        }

        setUploading(true);
        try {
            const supabase = createClient();
            const fileExt = file.name.split('.').pop();
            const fileName = `org-logo-${Date.now()}.${fileExt}`;
            const filePath = `${fileName}`;

            const { error: uploadError } = await supabase.storage
                .from('avatars')
                .upload(filePath, file);

            if (uploadError) {
                throw uploadError;
            }

            const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
            setLogoUrl(data.publicUrl);
            showSuccess("Logo uploaded successfully. Don't forget to save!");
        } catch (error: any) {
            console.error("Upload error:", error);
            showError("Failed to upload logo: " + error.message);
        } finally {
            setUploading(false);
        }
    };

    return (
        <Card className="bg-card rounded-2xl border border-border/50 shadow-sm transition-all duration-300">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-6">
                <CardTitle className="text-lg font-bold">Organization Info</CardTitle>
                <Button onClick={handleSave} disabled={saving} size="sm">
                    {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Save Changes
                </Button>
            </CardHeader>
            <CardContent>

                <div className="flex flex-col lg:flex-row gap-8">
                    {/* Left Side: Inputs */}
                    <div className="flex-1 space-y-6">
                        <div className="space-y-2">
                            <label className="text-sm font-medium leading-none text-foreground">Organization Name</label>
                            <Input
                                value={orgName}
                                onChange={(e) => setOrgName(e.target.value)}
                                className="bg-background border-input focus:ring-offset-0 focus:border-primary/50 transition-colors h-10 text-sm font-medium"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium leading-none text-foreground">Organization ID (Read Only)</label>
                            <div className="flex items-center gap-2">
                                <Input
                                    value={organization?.id || "N/A"}
                                    readOnly
                                    className="bg-muted/50 border-input text-muted-foreground font-mono text-xs"
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium leading-none text-foreground">Member Since</label>
                            <div className="text-sm text-muted-foreground p-2 bg-muted/50 border border-input rounded mb-2">
                                {organization?.created_at ? new Date(organization.created_at).toLocaleDateString('en-US') : "Unknown"}
                            </div>
                        </div>
                    </div>

                    {/* Right Side: Upload */}
                    <div className="w-full lg:w-[320px] flex-shrink-0">
                        <div className="bg-background border border-input rounded-lg overflow-hidden flex flex-col items-center relative group">
                            <div className="h-[120px] w-full flex items-center justify-center bg-muted/20 overflow-hidden relative">
                                {logoUrl ? (
                                    <img
                                        src={logoUrl}
                                        alt="Org Logo"
                                        className="w-full h-full object-contain p-2"
                                    />
                                ) : (
                                    <span className="text-muted-foreground text-sm font-medium">320 × 120</span>
                                )}
                            </div>

                            <input
                                type="file"
                                ref={fileInputRef}
                                className="hidden"
                                accept="image/*"
                                onChange={handleFileChange}
                            />

                            <Button
                                variant="ghost"
                                onClick={handleUploadClick}
                                disabled={uploading}
                                className="w-full bg-background hover:bg-muted text-muted-foreground hover:text-foreground font-medium h-10 rounded-none transition-colors border-t border-input"
                            >
                                {uploading ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <>
                                        <Upload className="w-4 h-4 mr-2" />
                                        Upload Logo
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
