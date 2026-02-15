import { ChevronDown } from "lucide-react"
import { ThemeToggle } from "@/components/ThemeToggle"
import { DynamicPageTitle } from "@/components/DynamicPageTitle"
import { createClient } from "@/lib/supabase/server"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { Skeleton } from "@/components/ui/Skeleton"
import dynamic from "next/dynamic"

const Sidebar = dynamic(() => import("@/components/Sidebar").then(mod => mod.Sidebar), {
    loading: () => <div className="h-full w-full bg-muted/20 animate-pulse" />
})

const TeamSwitcher = dynamic(() => import("@/components/dashboard/TeamSwitcher").then(mod => mod.TeamSwitcher), {
    loading: () => <div className="h-9 w-[200px] bg-muted rounded animate-pulse" />
})

const UserNav = dynamic(() => import("@/components/dashboard/UserNav").then(mod => mod.UserNav), {
    loading: () => <div className="h-9 w-9 rounded-full bg-muted animate-pulse" />
})

const MobileNav = dynamic(() => import("@/components/MobileNav").then(mod => mod.MobileNav))

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const supabase = await createClient()
    const { data: { user: supabaseUser } } = await supabase.auth.getUser()

    const cookieStore = await cookies()
    const isDev = cookieStore.get('dev-auth')?.value === 'true'

    const user = supabaseUser || (isDev ? {
        id: 'dev-user-id',
        email: 'arjun@gmail.com',
        user_metadata: {
            full_name: 'Arjun',
            avatar_url: null
        }
    } as any : null)

    // Fetch Organization data in parallel
    const { getOrganizationDetails, getUserOrganizations } = await import("@/lib/actions/organization")

    // Move logic to parallel if user exists
    let orgDetails: any = { error: "Unauthorized" };
    let userOrganizations: any[] = [];

    if (user) {
        const [details, orgs] = await Promise.all([
            getOrganizationDetails(user),
            getUserOrganizations(user.id)
        ]);
        orgDetails = details;
        userOrganizations = orgs;
    }

    const initialOrganization = 'error' in orgDetails ? null : orgDetails.organization

    return (
        <div className="flex min-h-screen bg-background">
            {/* Sidebar */}
            <aside className="hidden md:block w-72 fixed inset-y-0 z-50">
                <Sidebar className="h-full w-full" />
            </aside>

            {/* Main Content */}
            <div className="flex-1 md:ml-72 flex flex-col min-h-screen bg-background transition-colors">
                {/* Header */}
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border/50 px-8 py-4 flex items-center justify-between transition-colors">
                    <div className="md:hidden flex items-center gap-4">
                        <MobileNav />
                        <span className="font-bold text-lg dark:text-white">Alenta AI</span>
                    </div>

                    {/* Left side of header (Page Title) */}
                    <div className="hidden md:block">
                        <DynamicPageTitle />
                    </div>

                    {/* Right side: User & Company */}
                    <div className="flex items-center gap-4 ml-auto">
                        <ThemeToggle />

                        <TeamSwitcher
                            initialOrganization={initialOrganization}
                            userOrganizations={userOrganizations}
                            userName={user?.user_metadata?.full_name}
                        />

                        {/* Profile Dropdown */}
                        <UserNav user={{
                            email: user?.email,
                            full_name: user?.user_metadata?.full_name,
                            avatar_url: user?.user_metadata?.avatar_url
                        }} />
                    </div>
                </header>

                <main className="flex-1 p-8">
                    <Suspense fallback={
                        <div className="space-y-8 animate-pulse">
                            <div className="space-y-2">
                                <div className="h-8 w-64 bg-muted rounded"></div>
                                <div className="h-4 w-96 bg-muted rounded"></div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="h-32 bg-muted rounded-xl"></div>
                                <div className="h-32 bg-muted rounded-xl"></div>
                                <div className="h-32 bg-muted rounded-xl"></div>
                            </div>
                            <div className="h-96 bg-muted rounded-xl"></div>
                        </div>
                    }>
                        {children}
                    </Suspense>
                </main>
            </div>
        </div>
    )
}
