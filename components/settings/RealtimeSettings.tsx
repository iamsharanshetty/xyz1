"use client";

import { useEffect, useState } from "react";
import { OrgInfoCard } from "@/components/settings/OrgInfoCard";
import { AllowedDomainsCard } from "@/components/settings/AllowedDomainsCard";
import { DefaultAgentSettingsCard } from "@/components/settings/DefaultAgentSettingsCard";
import { SecurityAccessCard } from "@/components/settings/SecurityAccessCard";

import { Organization } from "@/types/organization";

interface Profile {
    id: string;
    full_name: string | null;
    email: string | null;
    website_url?: string | null;
    onboarding_answers?: any;
}

export default function RealtimeSettings({
    initialProfile,
    initialOrganization
}: {
    initialProfile: Profile | null,
    initialOrganization?: Organization | null
}) {
    const [profile, setProfile] = useState<Profile | null>(initialProfile);
    const [organization, setOrganization] = useState<Organization | null>(initialOrganization || null);

    useEffect(() => {
        if (initialProfile) setProfile(initialProfile);
        if (initialOrganization) setOrganization(initialOrganization);
    }, [initialProfile, initialOrganization]);

    if (!profile) return null;

    const onboarding = profile.onboarding_answers || {};

    return (
        <div className="space-y-6">
            <OrgInfoCard
                initialName={organization?.name || onboarding.org_name || profile.full_name || ""}
                initialWebsite={onboarding.org_website || profile.website_url || ""}
                initialLogo={onboarding.org_logo || ""}
            />

            <AllowedDomainsCard
                initialDomains={onboarding.allowed_domains || []}
            />

            <DefaultAgentSettingsCard
                initialSettings={onboarding.default_agent_settings || {}}
            />

            <SecurityAccessCard email={profile.email || ""} />
        </div>
    );
}
