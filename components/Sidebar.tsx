"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import {
    LayoutDashboard,
    MessageSquare,
    BarChart2,
    Bot,
    Users,
    CreditCard,
    Building,
    Headphones,
    Zap,
    LifeBuoy,
    Plus,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { CreateOrgModal } from "./team/CreateOrgModal"

interface SidebarProps extends React.HTMLAttributes<HTMLDivElement> {
    onLinkClick?: () => void
}

export function Sidebar({ className, onLinkClick }: SidebarProps) {
    const pathname = usePathname()
    const [isCreateOrgOpen, setIsCreateOrgOpen] = React.useState(false)


    const navItems = [
        { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
        { name: "My Agents", href: "/dashboard/previous-agents", icon: Bot },
        { name: "Analytics", href: "/dashboard/analytics", icon: BarChart2 },
    ]

    const settingsItems = [
        { name: "Team Members", href: "/dashboard/team", icon: Users },
        { name: "Billing & Plans", href: "/dashboard/billing", icon: CreditCard },
        { name: "Settings", href: "/dashboard/settings", icon: Building },
    ]

    const NavLink = ({ item }: { item: any }) => {
        const isActive = pathname === item.href
        return (
            <Link
                href={item.href}
                onClick={onLinkClick}
                className={cn(
                    "group flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md transition-all duration-200",
                    isActive
                        ? "bg-blue-600 text-white shadow-lg shadow-blue-500/20"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
            >
                <item.icon className={cn("h-4 w-4 transition-colors", isActive ? "text-white" : "text-muted-foreground group-hover:text-foreground")} />
                {item.name}
            </Link>
        )
    }

    return (
        <div className={cn("flex flex-col h-full bg-card border-r border-border/50", className)}>
            {/* Logo Area */}
            <div className="p-6 pb-8">
                <div className="flex items-center gap-3 group cursor-pointer">
                    <div className="relative h-8 w-32 transition-all duration-300">
                        <Image
                            src="/logo-black.png"
                            alt="Alenta AI"
                            fill
                            className="object-contain dark:hidden"
                            priority
                        />
                        <Image
                            src="/logo-white.png"
                            alt="Alenta AI"
                            fill
                            className="object-contain hidden dark:block"
                            priority
                        />
                    </div>
                </div>
            </div>

            {/* Navigation */}
            <div className="flex-1 px-4 py-2 space-y-2 overflow-y-auto custom-scrollbar">
                <div>
                    <h3 className="px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Platform</h3>
                    <div className="space-y-1">
                        {navItems.map((item) => (
                            <NavLink key={item.href} item={item} />
                        ))}
                    </div>
                </div>

                {/* Team & Settings - seamlessly following Platform */}
                <div className="space-y-1">
                    {settingsItems.map((item) => (
                        <div key={item.href} className="relative group">
                            <NavLink item={item} />
                            {item.name === "Team Members" && (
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

            {/* Footer */}
            <div className="p-4 m-4 rounded-xl bg-secondary/30 border border-border/50">
                <div className="text-xs text-muted-foreground">
                    Alenta AI v1.0.0
                </div>
            </div>

            <CreateOrgModal isOpen={isCreateOrgOpen} onClose={() => setIsCreateOrgOpen(false)} />
        </div>
    )
}

