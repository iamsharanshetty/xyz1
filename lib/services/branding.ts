
import { JSDOM } from "jsdom";

export interface BrandingData {
    title?: string;
    description?: string;
    logoUrl?: string; // Favicon or OG Image
    primaryColor?: string; // Theme color
}

/**
 * Extracts branding information (logo, color, title) from a website URL.
 */
export async function fetchWebsiteBranding(url: string): Promise<BrandingData> {
    try {
        // Ensure URL has protocol
        if (!url.startsWith("http")) {
            url = `https://${url}`;
        }

        const response = await fetch(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (compatible; AlentaBot/1.0; +https://alenta.ai)",
            },
            next: { revalidate: 3600 }, // Cache for 1 hour
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch website: ${response.statusText}`);
        }

        const html = await response.text();
        const dom = new JSDOM(html);
        const doc = dom.window.document;

        const data: BrandingData = {};

        // 1. Title
        const ogTitle = doc.querySelector('meta[property="og:title"]')?.getAttribute("content");
        data.title = ogTitle || doc.title || "";

        // 2. Description
        const ogDesc = doc.querySelector('meta[property="og:description"]')?.getAttribute("content");
        const metaDesc = doc.querySelector('meta[name="description"]')?.getAttribute("content");
        data.description = ogDesc || metaDesc || "";

        // 3. Primary Color (Theme Color)
        const themeColor = doc.querySelector('meta[name="theme-color"]')?.getAttribute("content");
        if (themeColor) {
            data.primaryColor = themeColor;
        }

        // 4. Logo / Icon
        // Priority: OG Image -> Apple Touch Icon -> Favicon

        // a. OG Image (often best for a logo representation if specific logo meta is missing, but can be a banner)
        // Actually, for a "logo", OG Image is usually a banner. 
        // Better to look for specific logo schemas or favicons.

        // Try to find a logo in LD+JSON
        // (Complex parsing skipped for MVP, sticking to icons/meta)

        // b. Apple Touch Icon (high res icon)
        const appleIcon = doc.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href");

        // c. Shortcut Icon / Icon
        const icon = doc.querySelector('link[rel="icon"]')?.getAttribute("href") ||
            doc.querySelector('link[rel="shortcut icon"]')?.getAttribute("href");

        // d. OG Image as fallback (user might want this)
        const ogImage = doc.querySelector('meta[property="og:image"]')?.getAttribute("content");

        // Resolve relative URLs
        const resolveUrl = (path?: string) => {
            if (!path) return undefined;
            try {
                return new URL(path, url).href;
            } catch (e) {
                return undefined;
            }
        };

        // Prefer icon for "logo" slot in chat, but ogImage might be useful for other things.
        // For the chat avatar, a square icon is best.
        data.logoUrl = resolveUrl(appleIcon) || resolveUrl(icon) || resolveUrl(ogImage);

        return data;
    } catch (error) {
        console.warn("Error fetching website branding:", error);
        return {};
    }
}
