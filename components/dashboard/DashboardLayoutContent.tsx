"use client"

import * as React from "react"
import Link from "next/link"
import { useSidebar } from "./SidebarProvider"
import { Sidebar } from "@/components/Sidebar"
import { cn } from "@/lib/utils"
import { ChevronLeft, ChevronRight } from "lucide-react"

interface DashboardLayoutContentProps {
    header: React.ReactNode
    children: React.ReactNode
}

export function DashboardLayoutContent({ header, children }: DashboardLayoutContentProps) {
    const { isCollapsed, isHidden, toggle, setIsHidden } = useSidebar()

    return (
        <div className="flex min-h-screen bg-background">
            {/* Sidebar Wrapper */}
            {!isHidden && (
                <aside
                    className={cn(
                        "hidden md:block fixed inset-y-0 z-50 transition-all duration-300 ease-in-out border-r border-border/50 bg-card",
                        isCollapsed ? "w-20" : "w-72"
                    )}
                >
                    <div className="relative h-full">
                        <Sidebar className="h-full w-full border-r-0" />

                        {/* Toggle Button */}
                        <button
                            onClick={toggle}
                            className="absolute -right-3 top-20 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-background shadow-md transition-all hover:bg-accent"
                        >
                            {isCollapsed ? (
                                <ChevronRight className="h-3 w-3" />
                            ) : (
                                <ChevronLeft className="h-3 w-3" />
                            )}
                        </button>
                    </div>
                </aside>
            )}

            {/* Show Sidebar Toggle (when hidden) */}
            {isHidden && (
                <button
                    onClick={() => setIsHidden(false)}
                    className="fixed left-4 top-24 z-[100] flex h-10 w-10 items-center justify-center rounded-full border border-border/80 bg-background/90 backdrop-blur-md shadow-xl transition-all hover:bg-accent hover:scale-110 active:scale-95 animate-in slide-in-from-left-6 duration-500 group"
                    title="Show Sidebar"
                >
                    <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-colors" />
                </button>
            )}

            {/* Main Content Area */}
            <div
                className={cn(
                    "flex-1 flex flex-col h-screen overflow-hidden bg-background transition-all duration-300 ease-in-out",
                    !isHidden && (isCollapsed ? "md:ml-20" : "md:ml-72")
                )}
            >
                {header}
                <main className="flex-1 overflow-y-auto p-4 md:p-8 flex flex-col">
                    <div className="flex-1">
                        {children}
                    </div>

                    {/* Dashboard Footer */}
                    <footer className="mt-auto pt-12 pb-6 border-t border-border/40">
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-4 md:px-8">
                            <p className="text-xs font-medium text-muted-foreground/60">
                                © {new Date().getFullYear()} Alenta AI. All rights reserved.
                            </p>
                            <div className="flex items-center gap-6">
                                <Link
                                    href="/blog/affiliate-guide"
                                    className="text-xs font-medium text-muted-foreground/60 hover:text-foreground transition-all"
                                >
                                    Affiliate Guide
                                </Link>
                                {/* Potential future links: Terms, Support, etc. */}
                            </div>
                        </div>
                    </footer>
                </main>
            </div>
        </div>
    )
}
