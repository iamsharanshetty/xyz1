'use server';

import * as cheerio from 'cheerio';
import { AgentSettings } from "@/types/agent";

export interface BrandingResult {
    success: boolean;
    data?: {
        logoUrl?: string;
        primaryColor?: string;
        title?: string;
        description?: string;
    };
    error?: string;
}

export async function extractBranding(url: string): Promise<BrandingResult> {
    try {
        if (!url) return { success: false, error: "URL is required" };

        // Normalize URL
        let targetUrl = url;
        if (!targetUrl.startsWith('http')) {
            targetUrl = `https://${targetUrl}`;
        }

        const response = await fetch(targetUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            },
            next: { revalidate: 3600 } // Cache for 1 hour
        });

        if (!response.ok) {
            return { success: false, error: `Failed to fetch website: ${response.statusText}` };
        }

        const html = await response.text();
        const $ = cheerio.load(html);

        // Extract Title
        const title = $('title').text() || $('meta[property="og:title"]').attr('content') || '';

        // Extract Description
        const description = $('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '';

        // Extract Logo
        // Priority: OG Image -> Icon -> Shortcut Icon
        let logoUrl = $('meta[property="og:image"]').attr('content');

        if (!logoUrl) {
            logoUrl = $('link[rel="icon"]').attr('href') || $('link[rel="shortcut icon"]').attr('href');
        }

        // Resolve relative URLs for logo
        if (logoUrl && !logoUrl.startsWith('http')) {
            try {
                const baseUrl = new URL(targetUrl);
                logoUrl = new URL(logoUrl, baseUrl.origin).href;
            } catch (e) {
                // Invalid URL found
                logoUrl = undefined;
            }
        }

        // Extract Primary Color
        // Try meta theme-color first
        let primaryColor = $('meta[name="theme-color"]').attr('content');

        // Heuristic: If no theme color, we can't easily guess without rendering.
        // We could look for specific CSS variables if we knew the framework, but that's brittle.
        // For now, return what we found.

        return {
            success: true,
            data: {
                logoUrl,
                primaryColor,
                title: title.trim(),
                description: description.trim()
            }
        };

    } catch (error: any) {
        console.error("Branding extraction error:", error);
        return { success: false, error: error.message };
    }
}
