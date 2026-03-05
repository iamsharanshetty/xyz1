// app/api/health/route.ts
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/utils/logger";

/**
 * GET /api/health
 *
 * Used by uptime monitoring services (Vercel, Fly.io, etc.).
 * Returns 200 when the app and DB are healthy, 503 otherwise.
 *
 * No authentication required — this endpoint is intentionally public.
 */
export async function GET() {
    const startedAt = Date.now();

    // Probe the database with the lightest possible query
    let dbStatus: "connected" | "error" = "connected";
    try {
        const supabase = await createClient();
        // getSession() is a local JWT decode — no network involved.
        // Use a lightweight RPC / select instead to actually hit the DB.
        const { error } = await supabase.from("profiles").select("id").limit(1);
        if (error) {
            dbStatus = "error";
            logger.warn("[health] DB probe failed", { error: error.message });
        }
    } catch (err) {
        dbStatus = "error";
        logger.warn("[health] DB probe threw", { err });
    }

    const latencyMs = Date.now() - startedAt;
    const status = dbStatus === "connected" ? "ok" : "degraded";
    const httpStatus = dbStatus === "connected" ? 200 : 503;

    return NextResponse.json(
        {
            status,
            db: dbStatus,
            latencyMs,
            timestamp: new Date().toISOString(),
            version: process.env.npm_package_version ?? "unknown",
        },
        {
            status: httpStatus,
            headers: {
                // Prevent caching — monitoring tools must always get a live result
                "Cache-Control": "no-store, no-cache, must-revalidate",
            },
        }
    );
}
