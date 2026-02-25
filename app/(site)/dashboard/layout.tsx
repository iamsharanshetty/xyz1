import { Sidebar } from "@/components/Sidebar"
import { MobileNav } from "@/components/MobileNav"
import { ChevronDown } from "lucide-react"
import { ThemeToggle } from "@/components/ThemeToggle"
import { DynamicPageTitle } from "@/components/DynamicPageTitle"
import { UserNav } from "@/components/dashboard/UserNav"
import { createClient } from "@/lib/supabase/server"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { TeamSwitcher } from "@/components/dashboard/TeamSwitcher"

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
        email: 'arjun@gmail.com',
        user_metadata: {
            full_name: 'Arjun',
            avatar_url: null
        }
    } : null)

    // Check onboarding status for real users
    // Check onboarding status for real users (DISABLED to fix loop)
    /*
    if (supabaseUser) {
        const { data: profile } = await supabase
            .from('profiles')
            .select('domain_occupation')
            .eq('id', supabaseUser.id)
            .single() as { data: { domain_occupation: string | null } | null, error: any }

        console.log(`[Dashboard Layout] User: ${supabaseUser.id}`)
        console.log(`[Dashboard Layout] Profile Domain/Occupation:`, profile?.domain_occupation)

        if (!profile || !profile.domain_occupation) {
            console.log(`[Dashboard Layout] Profile incomplete, redirecting to /onboarding`)
            redirect('/onboarding')
        }
    }
    */

    // Fetch Organization Details for TeamSwitcher
    const { getOrganizationDetails, getUserOrganizations } = await import("@/lib/actions/organization")

    // Parallelize detailed fetches, passing the user object to avoid re-fetching auth
    // This removes the "Waterfall" effect where it waited for orgDetails before userOrgs
    const [orgDetails, userOrganizations] = await Promise.all([
        getOrganizationDetails(supabaseUser),
        getUserOrganizations(supabaseUser)
    ]);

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
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border/50 px-4 md:px-8 py-3 md:py-4 flex items-center justify-between transition-colors">
                    <div className="md:hidden flex items-center gap-2">
                        <MobileNav />
                        <span className="font-bold text-base dark:text-white truncate max-w-[100px]">Alenta AI</span>
                    </div>

                    {/* Left side of header (Page Title) */}
                    <div className="hidden md:block">
                        {/* Removed DynamicPageTitle to avoid duplicate headers */}
                    </div>

                    {/* Right side: User & Company */}
                    <div className="flex items-center gap-2 md:gap-4 ml-auto">
                        <div className="hidden sm:block">
                            <ThemeToggle />
                        </div>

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

                <main className="flex-1 p-4 md:p-8">
                    {children}
                </main>
            </div>
        </div>
    )
}
