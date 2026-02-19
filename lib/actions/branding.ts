"use server";

import { fetchWebsiteBranding } from "@/lib/services/branding";

export async function extractBranding(url: string) {
    try {
        const data = await fetchWebsiteBranding(url);
        return { success: true, data };
    } catch (error) {
        console.error("Error extracting branding:", error);
        return { success: false, error: "Failed to extract branding information" };
    }
}
