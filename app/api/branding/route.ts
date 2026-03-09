// app/api/branding/route.ts
// Lightweight API route to fetch website branding on demand.
// Called client-side from AgentChatPage when branding is missing.
// Uses fetchWebsiteBrandingWithFallback so even sites that block scraping
// (403) still return a logo via Clearbit and a brand colour via domain hash.
import { NextRequest, NextResponse } from "next/server";
import { fetchWebsiteBrandingWithFallback } from "@/lib/services/branding";

export const maxDuration = 60; // Vercel edge/lambda maximum: allow up to 60 seconds

export async function GET(req: NextRequest) {
    const { searchParams } = req.nextUrl;
    const url = searchParams.get("url");

    if (!url) {
        return NextResponse.json({ error: "url param required" }, { status: 400 });
    }

    try {
        const branding = await fetchWebsiteBrandingWithFallback(url);
        return NextResponse.json(branding, {
            headers: {
                // Short cache so it can respond to updates quickly, or no-cache in dev
                "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
            },
        });
    } catch (error) {
        console.warn("[branding API] Failed to fetch branding:", error);
        return NextResponse.json({}, { status: 200 }); // Return empty = use defaults
    }
}
