"use client"

import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
    CalendarCheck,
    User,
    Mail,
    Phone,
    FileText,
    CheckCircle2,
    Loader2,
    X,
    ChevronDownIcon,
} from "lucide-react"
import { format } from "date-fns"
import { Calendar } from "@/components/ui/Calendar"
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/Popover"

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AppointmentTheme {
    primaryColor: string
    secondaryColor: string
    surfaceColor: string
    textColor: string
    mutedTextColor: string
    accentGradient: string
    glassColor: string
}

export type AppointmentField = "name" | "email" | "phone" | "date" | "time" | "notes"

export interface FieldConfig {
    id: AppointmentField
    enabled: boolean
    required: boolean
    label: string
    placeholder: string
}

interface AppointmentFormCardProps {
    agentId: string
    conversationId: string
    agentName: string
    theme: AppointmentTheme
    onDismiss?: () => void
    enabledFields?: AppointmentField[]
    serviceName?: string
    /** Per-field configuration from agent settings (labels, placeholders, required) */
    fieldConfig?: FieldConfig[]
}

// Default labels/placeholders used when no fieldConfig is provided
const FIELD_DEFAULTS: Record<AppointmentField, { label: string; placeholder: string; required: boolean }> = {
    name:  { label: 'Full Name',       placeholder: 'Your full name',              required: true  },
    email: { label: 'Email Address',   placeholder: 'your@email.com',              required: false },
    phone: { label: 'Phone Number',    placeholder: '+1 (555) 000-0000',           required: false },
    date:  { label: 'Preferred Date',  placeholder: 'Select a date',              required: true  },
    time:  { label: 'Preferred Time',  placeholder: 'Select a time',              required: true  },
    notes: { label: 'Additional Notes',placeholder: 'Anything else we should know?', required: false },
};

type FormState = "idle" | "loading" | "success" | "error"

// ─── Helpers ──────────────────────────────────────────────────────────────────

function generateLocalRef(): string {
    return `APT-${Math.random().toString(36).substring(2, 6).toUpperCase()}${Date.now().toString(36).toUpperCase().slice(-4)}`
}

// 30-min slots 8 AM → 7 PM
const TIME_SLOTS: string[] = []
for (let h = 8; h <= 19; h++) {
    TIME_SLOTS.push(`${h.toString().padStart(2, "0")}:00`)
    if (h < 19) TIME_SLOTS.push(`${h.toString().padStart(2, "0")}:30`)
}

function formatTimeDisplay(val: string): string {
    const [hStr, mStr] = val.split(":")
    const h = parseInt(hStr, 10)
    const ampm = h >= 12 ? "PM" : "AM"
    const hour = h % 12 || 12
    return `${hour}:${mStr} ${ampm}`
}

// ─── Component ────────────────────────────────────────────────────────────────

export function AppointmentFormCard({
    agentId,
    conversationId,
    agentName,
    theme,
    onDismiss,
    enabledFields,
    serviceName = "Appointment",
    fieldConfig,
}: AppointmentFormCardProps) {
    // Build effective field order and config from fieldConfig (agent settings) or defaults
    const effectiveFields: FieldConfig[] = (() => {
        if (fieldConfig && fieldConfig.length > 0) {
            return fieldConfig.filter(f => f.enabled);
        }
        const defaultOrder: AppointmentField[] = ["name", "email", "phone", "date", "time", "notes"];
        const allowed = enabledFields ?? defaultOrder;
        return defaultOrder
            .filter(id => allowed.includes(id))
            .map(id => ({ id, enabled: true, ...FIELD_DEFAULTS[id] }));
    })();

    const show = (f: AppointmentField) => effectiveFields.some(fc => fc.id === f)
    const cfg  = (f: AppointmentField) => effectiveFields.find(fc => fc.id === f) ?? { ...FIELD_DEFAULTS[f], id: f, enabled: false }
    const today = new Date()

    // ── State ────────────────────────────────────────────────────────────────
    const [name, setName] = useState("")
    const [email, setEmail] = useState("")
    const [phone, setPhone] = useState("")
    const [date, setDate] = useState<Date | undefined>(undefined)
    const [datePickerOpen, setDatePickerOpen] = useState(false)
    const [time, setTime] = useState("10:00")
    const [timePickerOpen, setTimePickerOpen] = useState(false)
    const [notes, setNotes] = useState("")
    const [formState, setFormState] = useState<FormState>("idle")
    const [errorMsg, setErrorMsg] = useState("")
    const [bookingRef, setBookingRef] = useState("")

    // ── Submit ──────────────────────────────────────────────────────────────
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setFormState("loading")
        setErrorMsg("")

        // Basic validation
        if (show("email") && email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setErrorMsg("Please enter a valid email address.")
            setFormState("error")
            return
        }

        // Validate date since Popover custom components ignore HTML5 required attributes
        if (show("date") && cfg("date").required && !date) {
            setErrorMsg("Please select an appointment date.")
            setFormState("error")
            return
        }

        try {
            const res = await fetch("/api/v2/chat/appointment", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    agentId,
                    conversationId: conversationId || undefined,
                    name: show("name") ? name : undefined,
                    email: show("email") ? email : undefined,
                    phone: show("phone") ? phone : undefined,
                    appointmentDate: show("date") && date ? format(date, "yyyy-MM-dd") : undefined,
                    appointmentTime: show("time") ? time : undefined,
                    notes: show("notes") ? notes : undefined,
                    serviceName,
                }),
            })

            const data = await res.json()

            if (!res.ok || !data.success) {
                throw new Error(data.error || "Failed to book appointment")
            }

            setBookingRef(data.bookingRef || generateLocalRef())
            setFormState("success")
        } catch (err: any) {
            setErrorMsg(err.message || "Something went wrong. Please try again.")
            setFormState("error")
        }
    }

    // ── Shared input style (inline, theme-aware) ──────────────────────────
    const inputBase: React.CSSProperties = {
        width: "100%",
        padding: "9px 13px",
        borderRadius: "11px",
        border: "1px solid rgba(255,255,255,0.12)",
        background: "rgba(255,255,255,0.06)",
        color: theme.textColor,
        fontSize: "13px",
        outline: "none",
        transition: "border-color 0.2s, background 0.2s",
        fontFamily: "inherit",
        boxSizing: "border-box",
    }

    const labelStyle: React.CSSProperties = {
        color: theme.mutedTextColor,
        fontSize: "10px",
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.09em",
        marginBottom: "5px",
        display: "flex",
        alignItems: "center",
        gap: "4px",
    }

    const focusHandlers = {
        onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            e.target.style.borderColor = theme.primaryColor
            e.target.style.background = "rgba(255,255,255,0.09)"
        },
        onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            e.target.style.borderColor = "rgba(255,255,255,0.12)"
            e.target.style.background = "rgba(255,255,255,0.06)"
        },
    }

    // ── Render ───────────────────────────────────────────────────────────────
    return (
        <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            style={{
                background: theme.glassColor,
                backdropFilter: "blur(30px) saturate(180%)",
                border: "1px solid rgba(255,255,255,0.13)",
                borderRadius: "20px",
                overflow: "hidden",
                boxShadow: `0 20px 60px rgba(0,0,0,0.45), 0 0 0 1px ${theme.primaryColor}18`,
                marginTop: "8px",
                maxWidth: "100%",
                width: "100%",
            }}
        >
            {/* Top accent bar */}
            <div style={{ height: "3px", background: theme.accentGradient, width: "100%" }} />

            <AnimatePresence mode="wait">
                {/* ── SUCCESS STATE ─────────────────────────────────────── */}
                {formState === "success" ? (
                    <motion.div
                        key="success"
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        style={{ padding: "28px 24px", textAlign: "center" }}
                    >
                        <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ type: "spring", stiffness: 300, damping: 20, delay: 0.08 }}
                            style={{
                                width: 52,
                                height: 52,
                                borderRadius: 16,
                                background: "rgba(52,211,153,0.15)",
                                border: "1px solid rgba(52,211,153,0.3)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                margin: "0 auto 14px",
                            }}
                        >
                            <CheckCircle2 style={{ width: 26, height: 26, color: "#34d399" }} />
                        </motion.div>
                        <p style={{ color: theme.textColor, fontWeight: 800, fontSize: 15, marginBottom: 6 }}>
                            Appointment Booked!
                        </p>
                        <p style={{ color: theme.mutedTextColor, fontSize: 12, lineHeight: 1.6 }}>
                            We&apos;ve received your request and will confirm via email shortly.
                        </p>
                        {bookingRef && (
                            <p style={{ color: theme.mutedTextColor, fontSize: 11, marginTop: 10, fontFamily: "monospace" }}>
                                Ref:{" "}
                                <span style={{ color: theme.primaryColor, fontWeight: 700 }}>{bookingRef}</span>
                            </p>
                        )}
                    </motion.div>
                ) : (
                    /* ── FORM STATE ─────────────────────────────────────── */
                    <motion.form
                        key="form"
                        onSubmit={handleSubmit}
                        style={{ padding: "16px" }}
                    >
                        {/* Header */}
                        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 14 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <div
                                    style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: 12,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        flexShrink: 0,
                                        background: `${theme.primaryColor}20`,
                                        border: `1px solid ${theme.primaryColor}40`,
                                    }}
                                >
                                    <CalendarCheck style={{ width: 17, height: 17, color: theme.primaryColor }} />
                                </div>
                                <div>
                                    <p style={{ color: theme.textColor, fontWeight: 800, fontSize: 13, lineHeight: 1.2 }}>
                                        Book {serviceName}
                                    </p>
                                    <p style={{ color: theme.mutedTextColor, fontSize: 10, marginTop: 1 }}>
                                        with {agentName}
                                    </p>
                                </div>
                            </div>
                            {onDismiss && (
                                <button
                                    type="button"
                                    onClick={onDismiss}
                                    style={{
                                        width: 26,
                                        height: 26,
                                        borderRadius: 8,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        background: "none",
                                        border: "none",
                                        cursor: "pointer",
                                        color: theme.mutedTextColor,
                                        transition: "background 0.15s",
                                        flexShrink: 0,
                                    }}
                                    onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.08)")}
                                    onMouseLeave={e => (e.currentTarget.style.background = "none")}
                                >
                                    <X style={{ width: 13, height: 13 }} />
                                </button>
                            )}
                        </div>

                        {/* ── FIELDS ─────────────────────────────────── */}
                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>

                            {/* Name */}
                            {show("name") && (
                                <div>
                                    <label style={labelStyle}>
                                        <User style={{ width: 10, height: 10 }} />
                                        {cfg('name').label}
                                        {!cfg('name').required && <span style={{ opacity: 0.5, fontWeight: 400, textTransform: 'none', fontSize: 9 }}>(optional)</span>}
                                    </label>
                                    <input
                                        type="text"
                                        required={cfg('name').required}
                                        value={name}
                                        onChange={e => setName(e.target.value)}
                                        placeholder={cfg('name').placeholder}
                                        style={inputBase}
                                        {...focusHandlers}
                                    />
                                </div>
                            )}

                            {/* Email */}
                            {show("email") && (
                                <div>
                                    <label style={labelStyle}>
                                        <Mail style={{ width: 10, height: 10 }} />
                                        {cfg('email').label}
                                        {!cfg('email').required && <span style={{ opacity: 0.5, fontWeight: 400, textTransform: 'none', fontSize: 9 }}>(optional)</span>}
                                    </label>
                                    <input
                                        type="email"
                                        required={cfg('email').required}
                                        value={email}
                                        onChange={e => setEmail(e.target.value)}
                                        placeholder={cfg('email').placeholder}
                                        style={inputBase}
                                        {...focusHandlers}
                                    />
                                </div>
                            )}

                            {/* Phone */}
                            {show("phone") && (
                                <div>
                                    <label style={labelStyle}>
                                        <Phone style={{ width: 10, height: 10 }} />
                                        {cfg('phone').label}
                                        {!cfg('phone').required && <span style={{ opacity: 0.5, fontWeight: 400, textTransform: 'none', fontSize: 9 }}>(optional)</span>}
                                    </label>
                                    <input
                                        type="tel"
                                        required={cfg('phone').required}
                                        value={phone}
                                        onChange={e => setPhone(e.target.value)}
                                        placeholder={cfg('phone').placeholder}
                                        style={inputBase}
                                        {...focusHandlers}
                                    />
                                </div>
                            )}

                            {/* Date + Time row */}
                            {(show("date") || show("time")) && (
                                <div style={{ display: "grid", gridTemplateColumns: show("date") && show("time") ? "1fr 1fr" : "1fr", gap: 8 }}>
                                    {/* Date Picker */}
                                    {show("date") && (
                                        <div>
                                            <label style={labelStyle}>
                                                📅 {cfg('date').label}
                                                {!cfg('date').required && <span style={{ opacity: 0.5, fontWeight: 400, textTransform: 'none', fontSize: 9 }}>(optional)</span>}
                                            </label>
                                            <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                                                <PopoverTrigger asChild>
                                                    <button
                                                        type="button"
                                                        style={{
                                                            ...inputBase,
                                                            display: "flex",
                                                            alignItems: "center",
                                                            justifyContent: "space-between",
                                                            cursor: "pointer",
                                                            textAlign: "left",
                                                            borderColor: datePickerOpen ? theme.primaryColor : "rgba(255,255,255,0.12)",
                                                            background: datePickerOpen ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.06)",
                                                        }}
                                                    >
                                                        <span style={{ color: date ? theme.textColor : theme.mutedTextColor, fontSize: 12 }}>
                                                            {date ? format(date, "MMM d, yyyy") : "Pick a date"}
                                                        </span>
                                                        <ChevronDownIcon style={{ width: 13, height: 13, color: theme.mutedTextColor, flexShrink: 0 }} />
                                                    </button>
                                                </PopoverTrigger>
                                                <PopoverContent
                                                    align="start"
                                                    side="auto"
                                                    className="w-auto overflow-hidden p-0"
                                                    style={{
                                                        background: "#ffffff",
                                                        border: `1px solid ${theme.primaryColor}30`,
                                                        borderRadius: 14,
                                                        boxShadow: `0 16px 48px rgba(0,0,0,0.18), 0 0 0 1px ${theme.primaryColor}15`,
                                                    }}
                                                >
                                                    <Calendar
                                                        mode="single"
                                                        selected={date}
                                                        onSelect={(d) => {
                                                            setDate(d)
                                                            setDatePickerOpen(false)
                                                        }}
                                                        fromDate={today}
                                                        primaryColor={theme.primaryColor}
                                                        textColor="#111827"
                                                        mutedColor="#6b7280"
                                                    />
                                                </PopoverContent>
                                            </Popover>
                                        </div>
                                    )}

                                    {/* Time — custom Popover picker */}
                                    {show("time") && (
                                        <div>
                                            <label style={labelStyle}>
                                                🕐 {cfg('time').label}
                                                {!cfg('time').required && <span style={{ opacity: 0.5, fontWeight: 400, textTransform: 'none', fontSize: 9 }}>(optional)</span>}
                                            </label>
                                            <Popover open={timePickerOpen} onOpenChange={setTimePickerOpen}>
                                                <PopoverTrigger asChild>
                                                    <button
                                                        type="button"
                                                        style={{
                                                            ...inputBase,
                                                            display: "flex",
                                                            alignItems: "center",
                                                            justifyContent: "space-between",
                                                            cursor: "pointer",
                                                            textAlign: "left",
                                                            borderColor: timePickerOpen ? theme.primaryColor : "rgba(255,255,255,0.12)",
                                                            background: timePickerOpen ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.06)",
                                                        }}
                                                    >
                                                        <span style={{ color: theme.textColor, fontSize: 12 }}>
                                                            {formatTimeDisplay(time)}
                                                        </span>
                                                        <ChevronDownIcon style={{ width: 13, height: 13, color: theme.mutedTextColor, flexShrink: 0 }} />
                                                    </button>
                                                </PopoverTrigger>
                                                <PopoverContent
                                                    align="start"
                                                    side="auto"
                                                    className="w-auto overflow-hidden p-0"
                                                    style={{
                                                        background: "#ffffff",
                                                        border: `1px solid ${theme.primaryColor}30`,
                                                        borderRadius: 14,
                                                        boxShadow: `0 16px 48px rgba(0,0,0,0.18), 0 0 0 1px ${theme.primaryColor}15`,
                                                        width: 210,
                                                    }}
                                                >
                                                    {/* Scrollable grid of time chips */}
                                                    <div style={{ padding: "10px 10px 8px", maxHeight: 230, overflowY: "auto" }}>
                                                        <p style={{ fontSize: 10, fontWeight: 700, color: "#6b7280", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 8, paddingLeft: 2 }}>
                                                            Select Time
                                                        </p>
                                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
                                                            {TIME_SLOTS.map(slot => {
                                                                const isSelected = slot === time
                                                                return (
                                                                    <button
                                                                        key={slot}
                                                                        type="button"
                                                                        onClick={() => { setTime(slot); setTimePickerOpen(false) }}
                                                                        style={{
                                                                            padding: "6px 4px",
                                                                            borderRadius: 8,
                                                                            fontSize: 11,
                                                                            fontWeight: isSelected ? 700 : 500,
                                                                            border: isSelected ? `1.5px solid ${theme.primaryColor}` : "1.5px solid transparent",
                                                                            background: isSelected ? theme.primaryColor : "#f3f4f6",
                                                                            color: isSelected ? "#ffffff" : "#374151",
                                                                            cursor: "pointer",
                                                                            transition: "all 0.15s",
                                                                            textAlign: "center",
                                                                            boxShadow: isSelected ? `0 2px 8px ${theme.primaryColor}40` : "none",
                                                                        }}
                                                                        onMouseEnter={e => {
                                                                            if (!isSelected) {
                                                                                e.currentTarget.style.background = `${theme.primaryColor}15`
                                                                                e.currentTarget.style.borderColor = `${theme.primaryColor}50`
                                                                                e.currentTarget.style.color = theme.primaryColor
                                                                            }
                                                                        }}
                                                                        onMouseLeave={e => {
                                                                            if (!isSelected) {
                                                                                e.currentTarget.style.background = "#f3f4f6"
                                                                                e.currentTarget.style.borderColor = "transparent"
                                                                                e.currentTarget.style.color = "#374151"
                                                                            }
                                                                        }}
                                                                    >
                                                                        {formatTimeDisplay(slot)}
                                                                    </button>
                                                                )
                                                            })}
                                                        </div>
                                                    </div>
                                                </PopoverContent>
                                            </Popover>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Notes */}
                            {show("notes") && (
                                <div>
                                    <label style={labelStyle}>
                                        <FileText style={{ width: 10, height: 10 }} />
                                        {cfg('notes').label}
                                        {!cfg('notes').required && <span style={{ opacity: 0.5, fontWeight: 400, textTransform: "none", fontSize: 9 }}>(optional)</span>}
                                    </label>
                                    <textarea
                                        value={notes}
                                        required={cfg('notes').required}
                                        onChange={e => setNotes(e.target.value)}
                                        placeholder={cfg('notes').placeholder}
                                        rows={2}
                                        style={{ ...inputBase, resize: "none" }}
                                        onFocus={e => { e.target.style.borderColor = theme.primaryColor; e.target.style.background = "rgba(255,255,255,0.09)" }}
                                        onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.12)"; e.target.style.background = "rgba(255,255,255,0.06)" }}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Error message */}
                        {formState === "error" && errorMsg && (
                            <motion.p
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                style={{ color: "#f87171", fontSize: 11, fontWeight: 600, marginTop: 8, paddingLeft: 2 }}
                            >
                                {errorMsg}
                            </motion.p>
                        )}

                        {/* Submit */}
                        <motion.button
                            type="submit"
                            disabled={formState === "loading"}
                            whileHover={{ scale: formState === "loading" ? 1 : 1.01, filter: "brightness(1.1)" }}
                            whileTap={{ scale: 0.98 }}
                            style={{
                                width: "100%",
                                height: 42,
                                borderRadius: 13,
                                border: "none",
                                cursor: formState === "loading" ? "not-allowed" : "pointer",
                                marginTop: 12,
                                fontWeight: 800,
                                fontSize: 12,
                                letterSpacing: "0.06em",
                                textTransform: "uppercase",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 7,
                                background: formState === "loading" ? "rgba(255,255,255,0.08)" : theme.accentGradient,
                                color: "#ffffff",
                                boxShadow: formState === "loading" ? "none" : `0 8px 24px ${theme.primaryColor}45`,
                                opacity: formState === "loading" ? 0.7 : 1,
                                transition: "box-shadow 0.2s, background 0.2s",
                            }}
                        >
                            {formState === "loading" ? (
                                <>
                                    <Loader2 style={{ width: 15, height: 15, animation: "spin 1s linear infinite" }} />
                                    Booking...
                                </>
                            ) : (
                                <>
                                    <CalendarCheck style={{ width: 15, height: 15 }} />
                                    Confirm Appointment
                                </>
                            )}
                        </motion.button>
                    </motion.form>
                )}
            </AnimatePresence>
        </motion.div>
    )
}
