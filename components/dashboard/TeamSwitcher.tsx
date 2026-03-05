"use client"

import * as React from "react"
import { createClient } from "@/lib/supabase/client"
import {
    ChevronsUpDown,
    Users,
    Building2,
    Check,
    Loader2
} from "lucide-react"

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu"
import { Button } from "@/components/ui/Button"
import { cn } from "@/lib/utils"
import { Organization } from "@/types/organization"
import { useRouter } from "next/navigation"

import { CreateOrgModal } from "@/components/team/CreateOrgModal"
import { switchOrganization, getUserOrganizations } from "@/lib/actions/organization"

interface TeamSwitcherProps {
    initialOrganization: Organization | null;
    userOrganizations: Organization[];
    userName?: string;
}

export function TeamSwitcher({ initialOrganization, userOrganizations: initialUserOrgs, userName }: TeamSwitcherProps) {
    const [organization, setOrganization] = React.useState<Organization | null>(initialOrganization)
    const [userOrgs, setUserOrgs] = React.useState<Organization[]>(initialUserOrgs)
    const [showCreateModal, setShowCreateModal] = React.useState(false)
    const [isPending, startTransition] = React.useTransition()

    const supabase = createClient()
    const router = useRouter()

    // Manual refresh for real-time feel
    const refreshOrgs = React.useCallback(async () => {
        try {
            const freshOrgs = await getUserOrganizations();
            setUserOrgs(freshOrgs);

            // If we didn't have an active org, try to pick one
            if (!organization && freshOrgs.length > 0) {
                setOrganization(freshOrgs[0]);
            }
        } catch (error) {
            console.error("Failed to refresh orgs", error);
        }
    }, [organization]);

    // 1. Listen for updates to the CURRENT organization (name changes)
    React.useEffect(() => {
        if (!organization) return

        const channel = supabase
            .channel(`org_header_${organization.id}`)
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'organizations', filter: `id=eq.${organization.id}` },
                (payload) => {
                    console.log('Org change detected:', payload);
                    setOrganization(payload.new as Organization)
                    setUserOrgs(prev => prev.map(o => o.id === payload.new.id ? (payload.new as Organization) : o))
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [organization?.id, supabase])

    // 2. Sync active organization across tabs
    React.useEffect(() => {
        const handleStorageChange = (e: StorageEvent) => {
            if (e.key === 'active_org_id' && e.newValue && e.newValue !== organization?.id) {
                const newOrg = userOrgs.find(o => o.id === e.newValue);
                if (newOrg) {
                    setOrganization(newOrg);
                    window.location.reload();
                }
            }
        };

        window.addEventListener('storage', handleStorageChange);
        return () => window.removeEventListener('storage', handleStorageChange);
    }, [organization?.id, userOrgs, router]);


    // 2. Listen for NEW memberships (Joining/Creating orgs) - TEMPORARILY DISABLED
    // CRITICAL: This subscription is causing an infinite loop, creating hundreds of org memberships
    // The subscription triggers on every change, which causes refreshOrgs(), which somehow creates
    // more membership records, which triggers more events, etc.
    // TODO: Fix the root cause - why does refreshOrgs() create new membership records?
    /*
    React.useEffect(() => {
        let debounceTimer: NodeJS.Timeout;

        const channel = supabase
            .channel('org_list_changes')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'organization_members' },
                async (payload) => {
                    // Only log in development to avoid console spam
                    if (process.env.NODE_ENV === 'development') {
                        console.log('[TeamSwitcher] Membership change detected:', payload.eventType);
                    }

                    // Get current user ID to filter events
                    const { data: { user } } = await supabase.auth.getUser();
                    if (!user) return;

                    // Only refresh if this event affects the current user
                    const affectsCurrentUser =
                        payload.new?.user_id === user.id ||
                        payload.old?.user_id === user.id;

                    if (!affectsCurrentUser) {
                        return; // Ignore events for other users
                    }

                    // Debounce to prevent rapid-fire refreshes
                    clearTimeout(debounceTimer);
                    debounceTimer = setTimeout(() => {
                        refreshOrgs();
                        router.refresh();
                    }, 500); // Wait 500ms before refreshing
                }
            )
            .subscribe()

        return () => {
            clearTimeout(debounceTimer);
            supabase.removeChannel(channel);
        }
    }, [supabase, router, refreshOrgs])
    */


    // Update local state when server props change (from router.refresh)
    React.useEffect(() => {
        setOrganization(initialOrganization)
        setUserOrgs(initialUserOrgs)
    }, [initialOrganization, initialUserOrgs])


    const displayName = organization?.name || "Personal Workspace"

    // Switch active org
    const handleSwitch = async (org: Organization) => {
        // 1. Optimistic UI update for immediate feedback
        setOrganization(org);

        // 2. Set localStorage for cross-tab sync
        localStorage.setItem('active_org_id', org.id);

        // 3. Perform the actual switch in a transition to keep UI responsive
        startTransition(async () => {
            try {
                const res = await switchOrganization(org.id);
                if (res.success) {
                    // 4. Force a full reload to the dashboard to ensure all server state is fresh
                    // This is the most reliable way to switch workspace context in Next.js
                    window.location.href = "/dashboard";
                }
            } catch (error) {
                console.error("Failed to switch org", error);
                // Optional: Revert on error if needed
            }
        });
    }

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
                        className="w-9 md:w-[200px] justify-center md:justify-between bg-card border-border/50 text-sm font-medium text-foreground hover:bg-secondary hover:text-foreground transition-all h-9 px-2 md:px-3"
                    >
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground overflow-hidden">
                                {isPending ? (
                                    <Loader2 className="h-3 w-3 animate-spin text-white" />
                                ) : organization?.logo_url ? (
                                    <img src={organization.logo_url} alt={organization.name} className="w-full h-full object-cover" />
                                ) : (
                                    <Building2 className="h-3 w-3 text-white" />
                                )}
                            </div>
                            <span className={cn("truncate hidden md:inline", isPending && "opacity-50")}>
                                {displayName}
                            </span>
                        </div>
                        <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50 hidden md:block" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-[200px]">
                    <DropdownMenuLabel>Current Team</DropdownMenuLabel>

                    <div className="max-h-[300px] overflow-y-auto scrollbar-hide">
                        {userOrgs.map((org) => (
                            <DropdownMenuItem key={org.id} className="gap-2 cursor-pointer" onClick={() => handleSwitch(org)}>
                                <div className="flex h-5 w-5 items-center justify-center rounded-md border bg-background shrink-0 overflow-hidden">
                                    {org.logo_url ? (
                                        <img src={org.logo_url} alt={org.name} className="w-full h-full object-cover" />
                                    ) : (
                                        <Building2 className="h-3 w-3 text-muted-foreground" />
                                    )}
                                </div>
                                <div className="flex flex-col flex-1 min-w-0 gap-0.5">
                                    <span className="truncate text-sm font-medium text-foreground">{org.name}</span>
                                    <span className="text-[10px] text-muted-foreground">
                                        {org.agent_count || 0} {(org.agent_count === 1) ? 'Agent' : 'Agents'}
                                    </span>
                                </div>
                                {organization?.id === org.id && <Check className="h-4 w-4 shrink-0 opacity-50" />}
                            </DropdownMenuItem>
                        ))}
                    </div>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem onClick={() => router.push("/dashboard/settings")} className="cursor-pointer text-sm font-medium">
                        Team Settings
                    </DropdownMenuItem>

                    <DropdownMenuItem onClick={() => setShowCreateModal(true)} className="cursor-pointer text-sm font-medium">
                        Create New Team
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <CreateOrgModal
                isOpen={showCreateModal}
                onClose={() => setShowCreateModal(false)}
            />
        </>
    )
}
