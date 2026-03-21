import { NextRequest, NextResponse } from "next/server"
import { createServiceClient } from "@/lib/supabase/service"
import { logger } from "@/lib/utils/logger"

function generateBookingRef(): string {
    const random = Math.random().toString(36).substring(2, 7).toUpperCase()
    const ts = Date.now().toString(36).toUpperCase().slice(-4)
    return `APT-${random}${ts}`.slice(0, 13)
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const {
            agentId,
            conversationId,
            name,
            email,
            phone,
            appointmentDate,
            appointmentTime,
            notes,
            serviceName,
        } = body

        // Basic validation
        if (!agentId) {
            return NextResponse.json({ success: false, error: "agentId is required" }, { status: 400 })
        }
        if (!name && !email) {
            return NextResponse.json(
                { success: false, error: "At least a name or email is required" },
                { status: 400 }
            )
        }

        const serviceClient = createServiceClient()

        // Verify agent exists and appointments are enabled
        const { data: agent, error: agentError } = await serviceClient
            .from("agents")
            .select("id, status, settings")
            .eq("id", agentId)
            .single()

        if (agentError || !agent) {
            logger.warn("Appointment booking: agent not found", { agentId })
            return NextResponse.json({ success: false, error: "Agent not found" }, { status: 404 })
        }

        const settings = agent.settings as Record<string, any>
        if (settings?.appointmentEnabled === false) {
            return NextResponse.json(
                { success: false, error: "Appointment booking is not enabled for this agent" },
                { status: 403 }
            )
        }

        const bookingRef = generateBookingRef()

        // Save to the existing leads table
        // status = 'appointment' distinguishes these from regular leads
        // metadata holds the appointment-specific structured data
        const { data: lead, error: insertError } = await serviceClient
            .from("leads")
            .insert({
                agent_id: agentId,
                conversation_id: conversationId || null,
                name: name || null,
                email: email || null,
                phone: phone || null,
                interest: serviceName || "Appointment",
                status: "appointment",
                metadata: {
                    appointment_date: appointmentDate || null,
                    appointment_time: appointmentTime || null,
                    notes: notes || null,
                    service_name: serviceName || null,
                    booking_ref: bookingRef,
                    source: "chat_inline_form",
                    booked_at: new Date().toISOString(),
                },
            })
            .select("id")
            .single()

        if (insertError) {
            logger.error("Failed to save appointment to leads table", {
                error: insertError.message,
                agentId,
                code: insertError.code,
            })
            return NextResponse.json(
                { success: false, error: "Failed to save appointment" },
                { status: 500 }
            )
        }

        logger.info("✅ Appointment booked successfully", {
            leadId: lead.id,
            agentId,
            conversationId,
            bookingRef,
            service: serviceName,
        })

        return NextResponse.json({
            success: true,
            bookingRef,
            leadId: lead.id,
        })
    } catch (err: any) {
        logger.error("Appointment API unexpected error", { error: err?.message || err })
        return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 })
    }
}
