import { Sidebar } from "@/components/Sidebar"
import { MobileNav } from "@/components/MobileNav"

import { ThemeToggle } from "@/components/ThemeToggle"

import { UserNav } from "@/components/dashboard/UserNav"
import { createClient } from "@/lib/supabase/server"
import { cookies } from "next/headers"

import { TeamSwitcher } from "@/components/dashboard/TeamSwitcher"
import { Suspense } from "react"

// ─── Async sub-component: header data streams in without blocking the shell ───
async function DashboardHeader() {
    const supabase = await createClient()
    const { data: { user: supabaseUser } } = await supabase.auth.getUser()

    const cookieStore = await cookies()
    const isDev = cookieStore.get('dev-auth')?.value === 'true'

    const user = supabaseUser || (isDev ? {
        email: 'arjun@gmail.com',
        user_metadata: {
            full_name: 'Arjun',
            avatar_url: null
        }
    } : null)

    // Fetch org data — parallelised to avoid waterfall
    const { getOrganizationDetails, getUserOrganizations } = await import("@/lib/actions/organization")
    const [orgDetails, userOrganizations] = await Promise.all([
        getOrganizationDetails(supabaseUser),
        getUserOrganizations(supabaseUser)
    ])

    const initialOrganization = 'error' in orgDetails ? null : orgDetails.organization

    return (
        <>
            <div className="hidden sm:block">
                <ThemeToggle />
            </div>

            <TeamSwitcher
                initialOrganization={initialOrganization}
                userOrganizations={userOrganizations}
                userName={user?.user_metadata?.full_name}
            />

            <UserNav user={{
                email: user?.email,
                full_name: user?.user_metadata?.full_name,
                avatar_url: user?.user_metadata?.avatar_url
            }} />
        </>
    )
}

// ─── Lightweight skeleton shown while header data loads ───────────────────────
function HeaderSkeleton() {
    return (
        <div className="flex items-center gap-3 ml-auto animate-pulse">
            <div className="h-8 w-8 rounded-full bg-muted" />
            <div className="h-8 w-24 rounded-lg bg-muted hidden sm:block" />
            <div className="h-8 w-8 rounded-full bg-muted" />
        </div>
    )
}

import { SidebarProvider } from "@/components/dashboard/SidebarProvider"
import { DashboardLayoutContent } from "@/components/dashboard/DashboardLayoutContent"

// ─── Layout ───────────────────────────────────────────────────────────────────
export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    
    let planTier = null
    let firstAgentId = null
    if (user) {
        const { getUserProfile } = await import("@/lib/actions/user")
        const profile = await getUserProfile(user.id)
        planTier = profile?.plan_tier || null

        // Fetch first agent
        const { data: agents } = await supabase
            .from("agents")
            .select("id")
            .eq("user_id", user.id)
            .order("created_at", { ascending: true })
            .limit(1)
        
        if (agents && agents.length > 0) {
            firstAgentId = agents[0].id
        }
    }

    return (
        <SidebarProvider initialPlanTier={planTier} initialAgentId={firstAgentId}>
            <DashboardLayoutContent
                header={
                    <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border/50 px-4 md:px-8 py-3 md:py-4 flex items-center justify-between transition-colors">
                        <div className="md:hidden flex items-center gap-2">
                            <MobileNav />
                            <span className="font-bold text-base dark:text-white truncate max-w-[100px]">Alenta AI</span>
                        </div>

                        {/* Left side of header */}
                        <div className="hidden md:block" />

                        {/* Right side: streams in without blocking page render */}
                        <div className="flex items-center gap-2 md:gap-4 ml-auto">
                            <Suspense fallback={<HeaderSkeleton />}>
                                <DashboardHeader />
                            </Suspense>
                        </div>
                    </header>
                }
            >
                {children}
            </DashboardLayoutContent>
        </SidebarProvider>
    )
}
