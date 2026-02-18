"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { UserPlus } from "lucide-react";
import RealtimeTeamTable from "@/components/team/RealtimeTeamTable";
import { InviteMemberModal } from "@/components/team/InviteMemberModal";

import { OrganizationMember, Invitation, Organization, OrgRole } from "@/types/organization";

interface TeamPageClientProps {
    initialMembers: OrganizationMember[];
    initialInvitations: Invitation[];
    organization?: Organization;
    userRole?: OrgRole | null;
}

export default function TeamPageClient({ initialMembers, initialInvitations, organization, userRole }: TeamPageClientProps) {
    const [isInviteOpen, setIsInviteOpen] = useState(false);

    const orgName = organization?.name || "Your Organization";

    // Permission check
    const canManage = userRole === 'owner' || userRole === 'admin';

    return (
        <div className="space-y-8 pt-2 pb-10 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">{orgName}</h1>
                    <p className="text-muted-foreground">Manage members for <span className="font-semibold text-foreground">{orgName}</span>.</p>
                </div>
                {canManage && (
                    <Button
                        onClick={() => setIsInviteOpen(true)}
                        className="bg-primary hover:bg-primary/90 text-white font-semibold h-10 px-6 rounded-lg shadow-lg shadow-primary/20 transition-all hover:scale-[1.02]"
                    >
                        <UserPlus className="w-4 h-4 mr-2" />
                        Invite Member
                    </Button>
                )}
            </div>

            {/* Main Content Card */}
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden dark:bg-black dark:border-zinc-800">
                <RealtimeTeamTable
                    key={organization?.id}
                    initialMembers={initialMembers}
                    initialInvitations={initialInvitations}
                    userRole={userRole}
                />
            </div>

            <InviteMemberModal
                isOpen={isInviteOpen}
                onClose={() => setIsInviteOpen(false)}
                orgId={organization?.id}
            />
        </div>
    );
}


