"use client"

import * as React from "react"

interface SidebarContextType {
    isCollapsed: boolean
    toggle: () => void
    setIsCollapsed: (value: boolean) => void
}

const SidebarContext = React.createContext<SidebarContextType | undefined>(undefined)

export function SidebarProvider({ children }: { children: React.ReactNode }) {
    const [isCollapsed, setIsCollapsed] = React.useState(false)

    // Load state from localStorage on mount
    React.useEffect(() => {
        const saved = localStorage.getItem("sidebar-collapsed")
        if (saved !== null) {
            setIsCollapsed(saved === "true")
        }
    }, [])

    const toggle = React.useCallback(() => {
        setIsCollapsed((prev) => {
            const newValue = !prev
            localStorage.setItem("sidebar-collapsed", String(newValue))
            return newValue
        })
    }, [])

    const value = React.useMemo(() => ({
        isCollapsed,
        toggle,
        setIsCollapsed
    }), [isCollapsed, toggle])

    return (
        <SidebarContext.Provider value={value}>
            {children}
        </SidebarContext.Provider>
    )
}

export function useSidebar() {
    const context = React.useContext(SidebarContext)
    if (context === undefined) {
        throw new Error("useSidebar must be used within a SidebarProvider")
    }
    return context
}
