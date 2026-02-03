"use client"

import * as React from "react"
import { createClient } from "@/lib/supabase/client"
import {
    ChevronsUpDown,
    Plus,
    Rocket,
    Users,
    Building2,
    Check
} from "lucide-react"

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/Button"
import { Organization } from "@/types/organization"
import { useRouter } from "next/navigation"

import { CreateOrgModal } from "@/components/team/CreateOrgModal"

interface TeamSwitcherProps {
    initialOrganization: Organization | null;
    userOrganizations: Organization[];
    userName?: string;
}

export function TeamSwitcher({ initialOrganization, userOrganizations: initialUserOrgs, userName }: TeamSwitcherProps) {
    const [organization, setOrganization] = React.useState<Organization | null>(initialOrganization)
    const [userOrgs, setUserOrgs] = React.useState<Organization[]>(initialUserOrgs)
    const [showCreateModal, setShowCreateModal] = React.useState(false)
    const supabase = createClient()
    const router = useRouter()

    // 1. Listen for updates to the CURRENT organization (name changes)
    React.useEffect(() => {
        if (!organization) return

        const channel = supabase
            .channel('org_header_update')
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'organizations', filter: `id=eq.${organization.id}` },
                (payload) => {
                    setOrganization(payload.new as Organization)
                    // Also update list
                    setUserOrgs(prev => prev.map(o => o.id === payload.new.id ? (payload.new as Organization) : o))
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [organization?.id, supabase])

    // 2. Listen for NEW memberships (Joining/Creating orgs)
    React.useEffect(() => {
        const channel = supabase
            .channel('org_list_changes')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'organization_members' },
                () => {
                    // Ideally we fetch just the new one, but refreshing the page is safer to get full org details
                    // For now, let's just refresh the router to re-run layout server components
                    router.refresh()
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [supabase, router])

    // Update local state when server props change (from router.refresh)
    React.useEffect(() => {
        setOrganization(initialOrganization)
        setUserOrgs(initialUserOrgs)
    }, [initialOrganization, initialUserOrgs])


    const displayName = organization?.name || "Personal Workspace"

    // Switch active org
    const handleSwitch = async (org: Organization) => {
        // Optimistic UI
        setOrganization(org);

        try {
            const { switchOrganization } = await import("@/lib/actions/organization");
            await switchOrganization(org.id);
            // Router refresh happens automatically due to server action revalidatePath
            // but we can ensure it here too
            router.refresh();
        } catch (error) {
            console.error("Failed to switch org", error);
            // Revert on failure (optional but good UX)
        }
    }

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
                        className="w-[200px] justify-between bg-card border-border/50 text-xs font-bold text-foreground hover:bg-secondary hover:text-foreground transition-all h-9"
                    >
                        <div className="flex items-center gap-2 truncate">
                            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                                <Building2 className="h-3 w-3 text-white" />
                            </div>
                            <span className="truncate">{displayName}</span>
                        </div>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-[200px]">
                    <DropdownMenuLabel>Current Team</DropdownMenuLabel>

                    {userOrgs.map((org) => (
                        <DropdownMenuItem key={org.id} className="gap-2" onClick={() => handleSwitch(org)}>
                            <div className="flex h-5 w-5 items-center justify-center rounded-md border bg-background">
                                <Rocket className="h-3 w-3" />
                            </div>
                            <span className="truncate flex-1">{org.name}</span>
                            {organization?.id === org.id && <Check className="h-4 w-4" />}
                        </DropdownMenuItem>
                    ))}

                    <DropdownMenuSeparator />

                    <DropdownMenuItem onClick={() => router.push("/dashboard/settings")} className="cursor-pointer">
                        <div className="flex items-center gap-2 text-muted-foreground">
                            <Rocket className="h-3 w-3" />
                            Team Settings
                        </div>
                    </DropdownMenuItem>

                    <DropdownMenuItem onClick={() => setShowCreateModal(true)} className="cursor-pointer">
                        <div className="flex items-center gap-2 text-muted-foreground">
                            <Plus className="h-3 w-3" />
                            Create New Team
                        </div>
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
