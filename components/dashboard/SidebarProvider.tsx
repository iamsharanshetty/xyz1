"use client"

import * as React from "react"

interface SidebarContextType {
    isCollapsed: boolean
    isHidden: boolean
    planTier: string | null
    agentId: string | null
    toggle: () => void
    setIsCollapsed: (value: boolean) => void
    setIsHidden: (value: boolean) => void
    setPlanTier: (value: string | null) => void
    setAgentId: (value: string | null) => void
}

const SidebarContext = React.createContext<SidebarContextType | undefined>(undefined)

export function SidebarProvider({ 
    children, 
    initialPlanTier = null,
    initialAgentId = null
}: { 
    children: React.ReactNode,
    initialPlanTier?: string | null,
    initialAgentId?: string | null
}) {
    const [isCollapsed, setIsCollapsed] = React.useState(false)
    const [isHidden, setIsHidden] = React.useState(false)
    const [planTier, setPlanTier] = React.useState<string | null>(initialPlanTier)
    const [agentId, setAgentId] = React.useState<string | null>(initialAgentId)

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
        isHidden,
        planTier,
        agentId,
        toggle,
        setIsCollapsed,
        setIsHidden,
        setPlanTier,
        setAgentId
    }), [isCollapsed, isHidden, planTier, agentId, toggle])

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
