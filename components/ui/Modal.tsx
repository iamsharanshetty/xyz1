import * as React from "react"
import { X } from "lucide-react"
import { createPortal } from "react-dom"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/Button"

interface ModalProps {
    isOpen: boolean
    onClose: () => void
    title?: string
    children: React.ReactNode
    footer?: React.ReactNode
    className?: string
}

export function Modal({
    isOpen,
    onClose,
    title,
    children,
    footer,
    className,
}: ModalProps) {
    const overlayRef = React.useRef<HTMLDivElement>(null)
    const [mounted, setMounted] = React.useState(false)

    React.useEffect(() => {
        setMounted(true)
    }, [])

    React.useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                onClose()
            }
        }

        if (isOpen) {
            document.addEventListener("keydown", handleEscape)
            document.body.style.overflow = "hidden"
        }

        return () => {
            document.removeEventListener("keydown", handleEscape)
            document.body.style.overflow = "unset"
        }
    }, [isOpen, onClose])

    if (!isOpen || !mounted) return null

    const handleOverlayClick = (e: React.MouseEvent) => {
        if (e.target === overlayRef.current) {
            onClose()
        }
    }

    return createPortal(
        <div
            ref={overlayRef}
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={handleOverlayClick}
        >
            <div
                className={cn(
                    "relative z-[201] w-full border border-white/5 bg-background/90 backdrop-blur-2xl shadow-2xl duration-200 animate-in fade-in zoom-in-95 rounded-[28px] flex flex-col overflow-hidden",
                    /* default max-width — overridable via className */
                    "max-w-lg",
                    /* height cap + scroll */
                    "max-h-[90vh]",
                    className
                )}
            >
                {/* Close button — always absolutely positioned */}
                <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-3 top-3 z-10 rounded-xl opacity-60 hover:opacity-100 transition-opacity bg-black/20 hover:bg-black/40"
                    onClick={onClose}
                >
                    <X className="h-4 w-4" />
                    <span className="sr-only">Close</span>
                </Button>

                {/* Optional title */}
                {title && (
                    <div className="shrink-0 px-6 pt-6 pb-2">
                        <h2 className="text-lg font-semibold leading-none tracking-tight pr-8">
                            {title}
                        </h2>
                    </div>
                )}

                {/* Scrollable body */}
                <div className="overflow-y-auto flex-1 min-h-0 scrollbar-hide">
                    {children}
                </div>

                {/* Optional footer */}
                {footer && (
                    <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 px-6 pb-6">
                        {footer}
                    </div>
                )}
            </div>
        </div>,
        document.body
    )
}
