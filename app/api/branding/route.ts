// app/api/branding/route.ts
// Lightweight API route to fetch website branding on demand.
// Called client-side from AgentChatPage when branding is missing.
import { NextRequest, NextResponse } from "next/server";
import { fetchWebsiteBranding } from "@/lib/services/branding";

export const maxDuration = 15; // Vercel edge: allow up to 15 seconds

export async function GET(req: NextRequest) {
    const { searchParams } = req.nextUrl;
    const url = searchParams.get("url");

    if (!url) {
        return NextResponse.json({ error: "url param required" }, { status: 400 });
    }

    try {
        const branding = await fetchWebsiteBranding(url);
        return NextResponse.json(branding, {
            headers: {
                // Cache for 1 hour — same site won't be refetched on every page load
                "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
            },
        });
    } catch (error) {
        console.warn("[branding API] Failed to fetch branding:", error);
        return NextResponse.json({}, { status: 200 }); // Return empty = use defaults
    }
}
