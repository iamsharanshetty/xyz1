"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/utils"

// ─── Context ─────────────────────────────────────────────────────────────────
interface PopoverCtx {
    open: boolean
    setOpen: (v: boolean) => void
    triggerRef: React.RefObject<HTMLElement | null>
}
const PopoverContext = React.createContext<PopoverCtx>({
    open: false,
    setOpen: () => {},
    triggerRef: { current: null },
})

// ─── Root ────────────────────────────────────────────────────────────────────
interface PopoverProps {
    open?: boolean
    onOpenChange?: (open: boolean) => void
    children: React.ReactNode
}
function Popover({ open: controlledOpen, onOpenChange, children }: PopoverProps) {
    const [internalOpen, setInternalOpen] = React.useState(false)
    const triggerRef = React.useRef<HTMLElement | null>(null)
    const isControlled = controlledOpen !== undefined
    const open = isControlled ? controlledOpen! : internalOpen

    const setOpen = React.useCallback((v: boolean) => {
        if (!isControlled) setInternalOpen(v)
        onOpenChange?.(v)
    }, [isControlled, onOpenChange])

    return (
        <PopoverContext.Provider value={{ open, setOpen, triggerRef }}>
            <div className="relative inline-block">{children}</div>
        </PopoverContext.Provider>
    )
}

// ─── Trigger ─────────────────────────────────────────────────────────────────
interface PopoverTriggerProps {
    children: React.ReactElement
    asChild?: boolean
}
function PopoverTrigger({ children }: PopoverTriggerProps) {
    const { open, setOpen, triggerRef } = React.useContext(PopoverContext)

    const child = React.Children.only(children) as React.ReactElement<any>
    return React.cloneElement(child, {
        ref: (el: HTMLElement | null) => {
            triggerRef.current = el
            const childRef = (child as any).ref
            if (typeof childRef === "function") childRef(el)
            else if (childRef) (childRef as React.MutableRefObject<HTMLElement | null>).current = el
        },
        onClick: (e: React.MouseEvent) => {
            setOpen(!open)
            child.props.onClick?.(e)
        },
        "aria-expanded": open,
    })
}

// ─── Content ─────────────────────────────────────────────────────────────────
interface PopoverContentProps {
    children: React.ReactNode
    className?: string
    style?: React.CSSProperties
    align?: "start" | "center" | "end"
    /** 'auto' flips above the trigger when there's not enough space below */
    side?: "top" | "bottom" | "auto"
}
function PopoverContent({
    children,
    className,
    style: styleProp,
    align = "start",
    side = "auto",
}: PopoverContentProps) {
    const { open, setOpen, triggerRef } = React.useContext(PopoverContext)
    const contentRef = React.useRef<HTMLDivElement>(null)
    const [posStyle, setPosStyle] = React.useState<React.CSSProperties>({ visibility: "hidden" })
    const [mounted, setMounted] = React.useState(false)

    React.useEffect(() => { setMounted(true) }, [])

    // Recalculate position — called on open, scroll, and resize
    const updatePosition = React.useCallback(() => {
        if (!triggerRef.current) return

        const tRect  = triggerRef.current.getBoundingClientRect()
        const cEl    = contentRef.current
        const cH     = cEl?.offsetHeight ?? 280
        const cW     = cEl?.offsetWidth  ?? 260
        const vpW    = window.innerWidth
        const vpH    = window.innerHeight
        const GAP    = 6

        const spaceBelow = vpH - tRect.bottom - GAP
        const spaceAbove = tRect.top - GAP
        const goAbove =
            side === "top" ||
            (side === "auto" && spaceBelow < cH && spaceAbove >= cH)

        const top = goAbove ? tRect.top - cH - GAP : tRect.bottom + GAP

        let left =
            align === "end"
                ? tRect.right - cW
                : align === "center"
                ? tRect.left + tRect.width / 2 - cW / 2
                : tRect.left
        left = Math.max(8, Math.min(left, vpW - cW - 8))

        setPosStyle({ top, left, visibility: "visible" })
    }, [align, side, triggerRef])

    // Run on open + listen for scroll/resize while open
    React.useLayoutEffect(() => {
        if (!open) return

        updatePosition()

        // capture:true catches scroll events from ANY scrollable ancestor
        window.addEventListener("scroll",  updatePosition, { passive: true, capture: true })
        window.addEventListener("resize",  updatePosition, { passive: true })

        return () => {
            window.removeEventListener("scroll",  updatePosition, { capture: true })
            window.removeEventListener("resize",  updatePosition)
        }
    }, [open, updatePosition])

    // Close on outside click
    React.useEffect(() => {
        if (!open) return
        const handler = (e: MouseEvent) => {
            if (
                contentRef.current &&
                !contentRef.current.contains(e.target as Node) &&
                triggerRef.current &&
                !triggerRef.current.contains(e.target as Node)
            ) {
                setOpen(false)
            }
        }
        document.addEventListener("mousedown", handler)
        return () => document.removeEventListener("mousedown", handler)
    }, [open, setOpen, triggerRef])

    // Escape key
    React.useEffect(() => {
        if (!open) return
        const handler = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
        document.addEventListener("keydown", handler)
        return () => document.removeEventListener("keydown", handler)
    }, [open, setOpen])

    if (!open || !mounted) return null

    return createPortal(
        <div
            ref={contentRef}
            role="dialog"
            style={{ position: "fixed", zIndex: 99999, ...posStyle, ...styleProp }}
            className={cn(
                "w-auto rounded-xl border shadow-2xl",
                "animate-in fade-in zoom-in-95 duration-150",
                className
            )}
        >
            {children}
        </div>,
        document.body
    )
}

export { Popover, PopoverTrigger, PopoverContent }
