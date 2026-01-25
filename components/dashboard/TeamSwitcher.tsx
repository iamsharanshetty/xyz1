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

interface TeamSwitcherProps {
    initialOrganization: Organization | null;
}

export function TeamSwitcher({ initialOrganization }: TeamSwitcherProps) {
    const [organization, setOrganization] = React.useState<Organization | null>(initialOrganization)
    const supabase = createClient()
    const router = useRouter()

    React.useEffect(() => {
        if (!initialOrganization) return

        const channel = supabase
            .channel('org_header_update')
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'organizations', filter: `id=eq.${initialOrganization.id}` },
                (payload) => {
                    setOrganization(payload.new as Organization)
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [initialOrganization, supabase])

    const displayName = organization?.name || "Personal Workspace"

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="outline"
                    role="combobox"
                    className="w-[200px] justify-between border-dashed bg-card/50"
                >
                    <div className="flex items-center gap-2 truncate">
                        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                            {organization ? <Building2 className="h-3 w-3 text-white" /> : <Users className="h-3 w-3 text-white" />}
                        </div>
                        <span className="truncate">{displayName}</span>
                    </div>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-[200px]">
                <DropdownMenuLabel>Current Team</DropdownMenuLabel>
                <DropdownMenuItem className="gap-2" onClick={() => router.push("/dashboard/team")}>
                    <div className="flex h-5 w-5 items-center justify-center rounded-md border bg-background">
                        <Rocket className="h-3 w-3" />
                    </div>
                    <span className="truncate flex-1">{displayName}</span>
                    <Check className="h-4 w-4" />
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem onClick={() => router.push("/dashboard/team")} className="cursor-pointer">
                    <div className="flex items-center gap-2 text-muted-foreground">
                        <Plus className="h-3 w-3" />
                        Manage / Create Team
                    </div>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
