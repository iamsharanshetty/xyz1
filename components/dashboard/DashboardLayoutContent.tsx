"use client"

import * as React from "react"
import { useSidebar } from "./SidebarProvider"
import { Sidebar } from "@/components/Sidebar"
import { cn } from "@/lib/utils"
import { ChevronLeft, ChevronRight } from "lucide-react"

interface DashboardLayoutContentProps {
    header: React.ReactNode
    children: React.ReactNode
}

export function DashboardLayoutContent({ header, children }: DashboardLayoutContentProps) {
    const { isCollapsed, toggle } = useSidebar()

    return (
        <div className="flex min-h-screen bg-background">
            {/* Sidebar Wrapper */}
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

            {/* Main Content Area */}
            <div
                className={cn(
                    "flex-1 flex flex-col min-h-screen bg-background transition-all duration-300 ease-in-out",
                    isCollapsed ? "md:ml-20" : "md:ml-72"
                )}
            >
                {header}
                <main className="flex-1 p-4 md:p-8">
                    {children}
                </main>
            </div>
        </div>
    )
}
