"use client"

import * as React from "react"
import {
    format,
    startOfMonth,
    endOfMonth,
    startOfWeek,
    endOfWeek,
    addDays,
    addMonths,
    subMonths,
    isSameMonth,
    isSameDay,
    isBefore,
    startOfDay,
} from "date-fns"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface CalendarProps {
    mode: "single"
    selected: Date | undefined
    onSelect: (date: Date | undefined) => void
    disabled?: (date: Date) => boolean
    className?: string
    /** Earliest selectable date */
    fromDate?: Date
    /** Agent primary colour – used for selected day highlight */
    primaryColor?: string
    /** Main text colour */
    textColor?: string
    /** Muted / label colour */
    mutedColor?: string
}

const DAY_NAMES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]

function Calendar({
    mode,
    selected,
    onSelect,
    disabled,
    className,
    fromDate,
    primaryColor = "#6d28d9",
    textColor = "#111827",
    mutedColor = "#6b7280",
}: CalendarProps) {
    const [viewMonth, setViewMonth] = React.useState<Date>(
        selected ? startOfMonth(selected) : startOfMonth(new Date())
    )

    const today = startOfDay(new Date())

    const monthStart = startOfMonth(viewMonth)
    const monthEnd   = endOfMonth(viewMonth)
    const gridStart  = startOfWeek(monthStart, { weekStartsOn: 0 })
    const gridEnd    = endOfWeek(monthEnd,   { weekStartsOn: 0 })

    const days: Date[] = []
    let cursor = gridStart
    while (cursor <= gridEnd) {
        days.push(cursor)
        cursor = addDays(cursor, 1)
    }

    const isDisabled = (date: Date) => {
        if (fromDate && isBefore(date, startOfDay(fromDate))) return true
        return disabled ? disabled(date) : false
    }

    return (
        <div className={cn("p-3 select-none min-w-[230px]", className)}>
            {/* Header */}
            <div className="flex items-center justify-between mb-3">
                <button
                    type="button"
                    onClick={() => setViewMonth(subMonths(viewMonth, 1))}
                    className="w-7 h-7 rounded-lg flex items-center justify-center transition-all hover:bg-black/8"
                    style={{ color: mutedColor }}
                >
                    <ChevronLeftIcon className="w-4 h-4" />
                </button>
                <span className="text-[13px] font-bold" style={{ color: textColor }}>
                    {format(viewMonth, "MMMM yyyy")}
                </span>
                <button
                    type="button"
                    onClick={() => setViewMonth(addMonths(viewMonth, 1))}
                    className="w-7 h-7 rounded-lg flex items-center justify-center transition-all hover:bg-black/8"
                    style={{ color: mutedColor }}
                >
                    <ChevronRightIcon className="w-4 h-4" />
                </button>
            </div>

            {/* Day names */}
            <div className="grid grid-cols-7 mb-1">
                {DAY_NAMES.map((d) => (
                    <div
                        key={d}
                        className="text-center text-[10px] font-bold py-1"
                        style={{ color: mutedColor, opacity: 0.6 }}
                    >
                        {d}
                    </div>
                ))}
            </div>

            {/* Date grid */}
            <div className="grid grid-cols-7 gap-y-0.5">
                {days.map((day, i) => {
                    const isCurrentMonth = isSameMonth(day, viewMonth)
                    const isSelected     = selected ? isSameDay(day, selected) : false
                    const isToday        = isSameDay(day, today)
                    const dis            = isDisabled(day)

                    return (
                        <button
                            key={i}
                            type="button"
                            disabled={dis}
                            onClick={() => { if (!dis) onSelect(isSelected ? undefined : day) }}
                            className={cn(
                                "h-8 w-full rounded-lg text-[12px] font-medium transition-all",
                                !isCurrentMonth && "opacity-25",
                                dis && "cursor-not-allowed opacity-20",
                                !dis && !isSelected && "hover:bg-black/8",
                            )}
                            style={{
                                color: isSelected ? "#ffffff" : textColor,
                                background: isSelected ? primaryColor : "transparent",
                                boxShadow: isSelected ? `0 2px 10px ${primaryColor}55` : "none",
                                outline: isToday && !isSelected ? `1.5px solid ${primaryColor}60` : "none",
                            }}
                        >
                            {format(day, "d")}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

export { Calendar }
