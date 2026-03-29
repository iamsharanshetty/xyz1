"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import {
    LayoutDashboard,
    BarChart2,
    Bot,
    Users,
    CreditCard,
    Building,
    Plus,
    ClipboardList,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { CreateOrgModal } from "./team/CreateOrgModal"
import { useSidebar } from "@/components/dashboard/SidebarProvider"

interface SidebarProps extends React.HTMLAttributes<HTMLDivElement> {
    onLinkClick?: () => void
}

function NavLink({ item, pathname, onLinkClick, isCollapsed }: { item: any, pathname: string, onLinkClick?: () => void, isCollapsed?: boolean }) {
    const isActive = pathname === item.href
    return (
        <Link
            href={item.href}
            onClick={onLinkClick}
            className={cn(
                "group flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md transition-all duration-200",
                isActive
                    ? "bg-primary text-white shadow-lg shadow-primary/20"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                isCollapsed && "justify-center px-2"
            )}
            title={isCollapsed ? item.name : undefined}
        >
            <item.icon className={cn("h-4 w-4 shrink-0 transition-colors", isActive ? "text-white" : "text-muted-foreground group-hover:text-foreground")} />
            {!isCollapsed && <span className="truncate">{item.name}</span>}
        </Link>
    )
}

export function Sidebar({ className, onLinkClick }: SidebarProps) {
    const pathname = usePathname()
    const { isCollapsed, planTier, agentId } = useSidebar()
    const [isCreateOrgOpen, setIsCreateOrgOpen] = React.useState(false)

    const isReseller = planTier?.toLowerCase() === 'reseller' || planTier?.toLowerCase() === 'existing'

    const navItems = []
    
    // Overview is reseller only
    if (isReseller) {
        navItems.push({ name: "Overview", href: "/dashboard", icon: LayoutDashboard })
    }

    // "My Agent" vs "My Agents"
    // For non-resellers, link directly to the agent if they have one, otherwise to create
    let myAgentHref = "/dashboard/previous-agents"
    if (!isReseller) {
        if (agentId) {
            myAgentHref = `/dashboard/agent/${agentId}`
        } else {
            myAgentHref = "/dashboard/create"
        }
    }

    navItems.push({ 
        name: isReseller ? "My Agents" : "My Agent", 
        href: myAgentHref, 
        icon: Bot 
    })

    navItems.push({ name: "Leads", href: "/dashboard/leads", icon: ClipboardList })
    navItems.push({ name: "Analytics", href: "/dashboard/analytics", icon: BarChart2 })

    const settingsItems = [
        { name: "Team Members", href: "/dashboard/team", icon: Users },
        { name: "Billing & Plans", href: "/dashboard/billing", icon: CreditCard },
        { name: "Settings", href: "/dashboard/settings", icon: Building },
    ]

    return (
        <div className={cn("flex flex-col h-full bg-card border-r border-border/50", className)}>
            <div className={cn("p-6 pb-8 transition-all duration-300", isCollapsed && "p-4")}>
                <Link
                    href="https://alenta.ai"
                    className="flex items-center gap-3 group cursor-pointer"
                    onClick={onLinkClick}
                >
                    <div className={cn("relative h-8 transition-all duration-300", isCollapsed ? "w-8" : "w-32")}>
                        {isCollapsed ? (
                            <>
                                <Image
                                    src="/alenta-icon.png"
                                    alt="Alenta"
                                    fill
                                    className="object-contain mix-blend-multiply"
                                    priority
                                />
                            </>
                        ) : (
                            <>
                                <Image
                                    src="/logo-black.png"
                                    alt="Alenta AI"
                                    fill
                                    className="object-contain dark:hidden mix-blend-multiply"
                                    priority
                                />
                                <Image
                                    src="/logo-white.png"
                                    alt="Alenta AI"
                                    fill
                                    className="object-contain hidden dark:block"
                                    priority
                                />
                            </>
                        )}
                    </div>
                </Link>
            </div>

            {/* Navigation */}
            <div className="flex-1 px-4 py-2 space-y-2 overflow-y-auto custom-scrollbar">
                <div>
                    {!isCollapsed && <h3 className="px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Platform</h3>}
                    <div className="space-y-1">
                        {navItems.map((item) => (
                            <NavLink key={item.href} item={item} pathname={pathname} onLinkClick={onLinkClick} isCollapsed={isCollapsed} />
                        ))}
                    </div>
                </div>

                {/* Team & Settings - seamlessly following Platform */}
                <div className="space-y-1">
                    {settingsItems.map((item) => (
                        <div key={item.href} className="relative group">
                            <NavLink item={item} pathname={pathname} onLinkClick={onLinkClick} isCollapsed={isCollapsed} />
                            {item.name === "Team Members" && !isCollapsed && (
                                <button
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setIsCreateOrgOpen(true);
                                    }}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:bg-background hover:text-foreground opacity-0 group-hover:opacity-100 transition-all shadow-sm border border-transparent hover:border-border"
                                    title="Create New Team"
                                >
                                    <Plus className="h-3 w-3" />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            </div>



            <CreateOrgModal isOpen={isCreateOrgOpen} onClose={() => setIsCreateOrgOpen(false)} />
        </div>
    )
}
