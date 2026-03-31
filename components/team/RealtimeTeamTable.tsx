"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Trash2, Mail } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { cn } from "@/lib/utils";
import { OrganizationMember, Invitation, OrgRole } from "@/types/organization";
import { removeMember, cancelInvitation } from "@/lib/actions/organization";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface RealtimeTeamTableProps {
    initialMembers: OrganizationMember[];
    initialInvitations: Invitation[];
    userRole?: OrgRole | null;
}

export default function RealtimeTeamTable({ initialMembers, initialInvitations, userRole }: RealtimeTeamTableProps) {
    const [members, setMembers] = useState<OrganizationMember[]>(initialMembers);
    const [invitations, setInvitations] = useState<Invitation[]>(initialInvitations);
    const [confirmState, setConfirmState] = useState<{
        isOpen: boolean;
        type: 'remove_member' | 'cancel_invite' | null;
        id: string | null;
        title: string;
        description: string;
    }>({
        isOpen: false,
        type: null,
        id: null,
        title: '',
        description: '',
    });
    const [isActionLoading, setIsActionLoading] = useState(false);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const supabase = createClient();
    const router = useRouter();

    const canManage = userRole === 'owner' || userRole === 'admin';

    useEffect(() => {
        setMembers(initialMembers);
        setInvitations(initialInvitations);
    }, [initialMembers, initialInvitations]);

    // Get current user on load
    useEffect(() => {
        supabase.auth.getUser().then(({ data }) => {
            if (data.user) setCurrentUserId(data.user.id);
        });
    }, [supabase]);

    // Basic realtime subscription to refresh data on changes
    useEffect(() => {
        const channel = supabase
            .channel('org_team_updates')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'organization_members' },
                () => {
                    console.log("Real-time: organization_members changed");
                    router.refresh();
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'invitations' },
                () => {
                    console.log("Real-time: invitations changed");
                    router.refresh();
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [supabase, router]);

    const handleRemoveMember = (member: OrganizationMember) => {
        const isSelf = member.user_id === currentUserId;
        const ownerCount = members.filter(m => m.role === 'owner').length;

        let description = `Are you sure you want to remove ${member.profile?.full_name || member.profile?.email || 'this member'}? They will lose all access to this organization.`;
        let title = 'Remove Team Member';

        if (isSelf) {
            title = 'Leave Organization';
            description = `Are you sure you want to leave this organization? You will lose access to all its resources immediately.`;
        }

        if (member.role === 'owner' && ownerCount <= 1) {
            toast.error("The last owner cannot be removed. Please promote another member to owner first.");
            return;
        }

        setConfirmState({
            isOpen: true,
            type: 'remove_member',
            id: member.id,
            title,
            description,
        });
    };

    const handleCancelInvite = (invite: Invitation) => {
        setConfirmState({
            isOpen: true,
            type: 'cancel_invite',
            id: invite.id,
            title: 'Cancel Invitation',
            description: `Are you sure you want to cancel the invitation for ${invite.email}? The link will become invalid immediately.`,
        });
    };

    const handleConfirmAction = async () => {
        if (!confirmState.id || !confirmState.type) return;

        setIsActionLoading(true);
        const actionType = confirmState.type;
        try {
            if (actionType === 'remove_member') {
                const result = await removeMember(confirmState.id);
                if (result.success) {
                    toast.success("Member removed successfully");
                } else {
                    toast.error(result.error || "Failed to remove member");
                }
            } else if (actionType === 'cancel_invite') {
                const result = await cancelInvitation(confirmState.id);
                if (result.success) {
                    toast.success("Invitation cancelled");
                } else {
                    toast.error(result.error || "Failed to cancel invitation");
                }
            }
            router.refresh();
            setConfirmState(prev => ({ ...prev, isOpen: false }));
        } catch (error) {
            console.error("Action failed:", error);
            toast.error("An unexpected error occurred");
        } finally {
            setIsActionLoading(false);
        }
    };

    return (
        <div className="w-full overflow-hidden">
            {/* Invitations Section (if any) - Only visible to admins */}
            {canManage && invitations.length > 0 && (
                <div className="mb-6 p-4 bg-blue-50/50 dark:bg-blue-900/10 border-b border-blue-100 dark:border-blue-900/50">
                    <h3 className="text-sm font-semibold text-blue-900 dark:text-blue-100 mb-3 flex items-center gap-2">
                        <Mail className="w-4 h-4" /> Pending Invitations
                    </h3>
                    <div className="space-y-2">
                        {invitations.map((invite) => (
                            <div key={invite.id} className="flex items-center justify-between text-sm bg-white dark:bg-slate-900 p-2 rounded border border-blue-100 dark:border-blue-900/30">
                                <div className="flex flex-col">
                                    <span className="font-medium text-slate-700 dark:text-slate-200">{invite.email}</span>
                                    <span className="text-xs text-slate-500">Role: {invite.role} • Status: {invite.status}</span>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-xs h-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                                    onClick={() => handleCancelInvite(invite)}
                                >
                                    Cancel
                                </Button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <table className="w-full border-collapse">
                <thead className="bg-gray-50/50 border-b border-gray-200 dark:bg-zinc-900/50 dark:border-zinc-800">
                    <tr>
                        <th className="text-left py-4 px-6 text-xs font-bold text-gray-500 uppercase tracking-wider w-[40%] dark:text-zinc-400">Member</th>
                        <th className="text-left py-4 px-6 text-xs font-bold text-gray-500 uppercase tracking-wider w-[20%] dark:text-zinc-400">Role</th>
                        <th className="text-left py-4 px-6 text-xs font-bold text-gray-500 uppercase tracking-wider w-[20%] dark:text-zinc-400">Joined</th>
                        {canManage && <th className="text-right py-4 px-6 text-xs font-bold text-gray-500 uppercase tracking-wider w-[20%] dark:text-zinc-400">Actions</th>}
                    </tr>
                </thead>
                <tbody>
                    {members.map((member) => (
                        <tr key={member.id} className="border-b border-gray-100 last:border-none hover:bg-gray-50/50 transition-colors dark:border-zinc-800 dark:hover:bg-zinc-900/50">
                            <td className="py-4 px-6">
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-full bg-gray-100 overflow-hidden border border-gray-200 flex items-center justify-center text-gray-500 font-bold shrink-0 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-400">
                                        {member.profile?.avatar_url ? (
                                            <img src={member.profile.avatar_url} alt={member.profile.full_name || ""} className="h-full w-full object-cover" />
                                        ) : (
                                            (member.profile?.full_name?.[0] || member.profile?.email?.[0] || "?").toUpperCase()
                                        )}
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-sm font-semibold text-gray-900 dark:text-zinc-100">
                                            {member.profile?.full_name || "Unknown User"}
                                        </span>
                                        <span className="text-xs text-gray-500 dark:text-zinc-500">{member.profile?.email}</span>
                                    </div>
                                </div>
                            </td>
                            <td className="py-4 px-6">
                                <span className={cn(
                                    "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border",
                                    (member.role === 'owner' || member.role === 'admin') ? "bg-primary/10 text-primary border-primary/20 dark:bg-primary/20 dark:text-primary dark:border-primary/30" :
                                        "bg-gray-100 text-gray-700 border-gray-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700"
                                )}>
                                    {member.role === 'owner' ? 'Owner' : member.role}
                                </span>
                            </td>
                            <td className="py-4 px-6 text-sm text-gray-500 dark:text-zinc-400">
                                {new Date(member.created_at).toLocaleDateString('en-GB')}
                            </td>
                            {canManage && (
                                <td className="py-4 px-6 text-right">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-8 w-8 p-0 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:text-zinc-500 dark:hover:text-red-400 dark:hover:bg-red-900/20"
                                        onClick={() => handleRemoveMember(member)}
                                        disabled={
                                            (member.role === 'owner' && (members.filter(m => m.role === 'owner').length <= 1 || userRole !== 'owner'))
                                        }
                                        title={
                                            member.user_id === currentUserId ? "Leave Organization" :
                                                (member.role === 'owner' && members.filter(m => m.role === 'owner').length <= 1) ?
                                                    "The last owner cannot be removed" :
                                                    (member.role === 'owner' && userRole !== 'owner') ?
                                                        "Only an Owner can remove another Owner" : "Remove member"
                                        }
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </Button>
                                </td>
                            )}
                        </tr>
                    ))}
                    {members.length === 0 && (
                        <tr>
                            <td colSpan={4} className="py-8 text-center text-slate-500 text-sm">
                                No members found. Invite someone to get started!
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>

            <ConfirmDialog
                isOpen={confirmState.isOpen}
                onClose={() => setConfirmState(prev => ({ ...prev, isOpen: false }))}
                onConfirm={handleConfirmAction}
                title={confirmState.title}
                description={confirmState.description}
                variant="danger"
                confirmText={confirmState.type === 'remove_member' ? "Remove Member" : "Cancel Invitation"}
                isLoading={isActionLoading}
            />
        </div>
    );
}
