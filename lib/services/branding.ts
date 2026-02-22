/**
 * lib/services/branding.ts
 *
 * Extracts branding data (logo, colors, font) from a website URL.
 * Uses fast regex-based parsing – NO jsdom dependency – for minimal latency.
 */

export interface BrandingData {
    title?: string;
    description?: string;
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    backgroundColor?: string;
    fontFamily?: string;
}

/** Supported Google Font names we offer in the editor */
const KNOWN_GOOGLE_FONTS = [
    'Inter', 'Roboto', 'Poppins', 'Outfit', 'Lato', 'Montserrat', 'Open Sans',
    'Nunito', 'Raleway', 'Playfair Display', 'Merriweather', 'Space Grotesk',
    'DM Sans', 'Plus Jakarta Sans', 'Figtree',
];

// ── Regex helpers ─────────────────────────────────────────────────────────────

/** Grab the content="…" attribute from a matched tag */
function getContent(html: string, pattern: RegExp): string | undefined {
    // Try content=".." before the pattern
    const matchA = html.match(new RegExp(pattern.source.replace('ATTR', 'content=["\']([^"\']+)["\'][^>]*'), 'i'));
    // Try content=".." after the pattern
    const matchB = html.match(new RegExp(pattern.source.replace('ATTR', '[^>]*content=["\']([^"\']+)["\']'), 'i'));
    return (matchA?.[1] ?? matchB?.[1])?.trim();
}

/** Extract a meta tag's content by name */
function metaName(html: string, name: string): string | undefined {
    const re = new RegExp(
        `<meta[^>]+name=["']${name}["'][^>]*content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]*name=["']${name}["']`,
        'i'
    );
    const m = html.match(re);
    return (m?.[1] ?? m?.[2])?.trim();
}

/** Extract a meta tag's content by property */
function metaProp(html: string, property: string): string | undefined {
    const re = new RegExp(
        `<meta[^>]+property=["']${property}["'][^>]*content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]*property=["']${property}["']`,
        'i'
    );
    const m = html.match(re);
    return (m?.[1] ?? m?.[2])?.trim();
}

/** Extract a link tag's href by rel */
function linkHref(html: string, rel: string): string | undefined {
    const re = new RegExp(
        `<link[^>]+rel=["']${rel}["'][^>]*href=["']([^"']+)["']|<link[^>]+href=["']([^"']+)["'][^>]*rel=["']${rel}["']`,
        'i'
    );
    const m = html.match(re);
    return (m?.[1] ?? m?.[2])?.trim();
}

/** Extract CSS custom properties from :root / html {} blocks */
function extractCSSVars(html: string): Record<string, string> {
    const vars: Record<string, string> = {};
    const rootBlock = /(?::root|html)\s*\{([^}]+)\}/gi;
    let block: RegExpExecArray | null;
    while ((block = rootBlock.exec(html)) !== null) {
        const varRe = /(--[\w-]+)\s*:\s*([^;]+);/g;
        let v: RegExpExecArray | null;
        while ((v = varRe.exec(block[1])) !== null) {
            vars[v[1].trim()] = v[2].trim();
        }
    }
    return vars;
}

/** Returns true if value looks like a hex colour */
function isHex(v: string): boolean {
    return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(v.trim());
}

/** Normalise 3-char hex → 6-char */
function normaliseHex(v: string): string {
    v = v.trim();
    if (/^#[0-9a-fA-F]{3}$/.test(v)) {
        return '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    }
    return v;
}

/** Resolve a possibly-relative URL against the base */
function resolve(href: string | undefined, base: string): string | undefined {
    if (!href) return undefined;
    try { return new URL(href, base).href; } catch { return undefined; }
}

/** Calculate lightness 0-255 */
function getLightness(hex: string): number {
    const h = normaliseHex(hex).replace('#', '');
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return (r * 0.299 + g * 0.587 + b * 0.114);
}

/** Calculate Saturation (0-1) */
function getSaturation(hex: string): number {
    const h = normaliseHex(hex).replace('#', '');
    const r = parseInt(h.substring(0, 2), 16) / 255;
    const g = parseInt(h.substring(2, 4), 16) / 255;
    const b = parseInt(h.substring(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    return max === 0 ? 0 : (max - min) / max;
}

/** Convert RGB to Hex */
function rgbToHex(match: string): string | null {
    const parts = match.match(/\d+/g);
    if (!parts || parts.length < 3) return null;
    const r = parseInt(parts[0]), g = parseInt(parts[1]), b = parseInt(parts[2]);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
}

// ── Main export ───────────────────────────────────────────────────────────────

export async function fetchWebsiteBranding(url: string): Promise<BrandingData> {
    if (!url.startsWith('http')) url = `https://${url}`;

    try {
        const res = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            },
            signal: AbortSignal.timeout(10000),
            next: { revalidate: 3600 },
        });

        if (!res.ok) return {};

        let html = await res.text();
        const data: BrandingData = {};

        // 1. Meta Discovery
        data.title = metaProp(html, 'og:title') ?? metaName(html, 'title') ?? html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
        data.description = metaProp(html, 'og:description') ?? metaName(html, 'description');

        // 2. DNA Color Extraction (Multi-Vector)
        const cssVars = extractCSSVars(html);
        let primaryColor =
            metaName(html, 'theme-color') ??
            cssVars['--primary'] ??
            cssVars['--brand'] ??
            cssVars['--accent'] ??
            cssVars['--main-color'];

        if (!primaryColor || !isHex(primaryColor)) {
            // Find ALL hex and rgb colors
            const hexMatches = html.match(/#[0-9a-fA-F]{3,6}(?=[;'"\s!\}])/g) || [];
            const rgbMatches = html.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g) || [];

            const allPossibleColors = [
                ...hexMatches.map(h => normaliseHex(h).toUpperCase()),
                ...rgbMatches.map(r => rgbToHex(r)).filter(Boolean) as string[]
            ];

            const scores: Record<string, number> = {};

            allPossibleColors.forEach(h => {
                const l = getLightness(h);
                const s = getSaturation(h);

                // 1. Primary Candidates: Vibrant Brand Range
                if (l > 15 && l < 235 && s > 0.1) {
                    // Huge weight on saturation for Primary
                    const saliency = (s * s * s * 30) + 1;
                    scores[h] = (scores[h] || 0) + saliency;
                }

                // 2. Secondary Candidates: Can be neutral (White/Light Gray)
                // If it's very light (L > 230), we track it as a secondary potential
                if (l > 230) {
                    scores[h] = (scores[h] || 0) + 0.5; // Lower base score for neutrals
                }
            });

            // Contextual Boost: Look for colors in typical brand locations
            const brandPatterns = [
                /class=[^>]+primary[^>]+style=[^>]+#([0-9a-fA-F]{3,6})/gi,
                /class=[^>]+brand[^>]+style=[^>]+#([0-9a-fA-F]{3,6})/gi,
                /id=[^>]+logo[^>]+style=[^>]+#([0-9a-fA-F]{3,6})/gi,
                /background-color:\s*#([0-9a-fA-F]{3,6})/gi,
                /fill=["']#([0-9a-fA-F]{3,6})["']/gi, // SVG logos
                /color:\s*#([0-9a-fA-F]{3,6})/gi // Text colors can be brand colors too
            ];

            brandPatterns.forEach(re => {
                let m: RegExpExecArray | null;
                while ((m = re.exec(html)) !== null) {
                    const h = normaliseHex("#" + m[1]).toUpperCase();
                    if (scores[h]) scores[h] *= 12; // Even bigger boost
                }
            });

            const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);

            if (sorted.length > 0) {
                // Pick the most "Brand-like" color as primary (highest score)
                // BUT if the top score is a neutral, pick the next vibrant one for primary
                const firstVibrant = sorted.find(([color]) => getSaturation(color) > 0.15 && getLightness(color) < 220);
                primaryColor = firstVibrant ? firstVibrant[0] : sorted[0][0];

                // Pick a secondary that has high contrast from primary
                const second = sorted.find(([color]) =>
                    color !== primaryColor &&
                    Math.abs(getLightness(color) - getLightness(primaryColor as string)) > 50
                );
                if (second) data.secondaryColor = second[0];
            }
        }

        if (primaryColor && isHex(primaryColor)) {
            data.primaryColor = normaliseHex(primaryColor);
        }

        // 3. Logo Discovery
        const appleIcon = linkHref(html, 'apple-touch-icon');
        const icon = linkHref(html, 'icon') ?? linkHref(html, 'shortcut icon');
        const ogImage = metaProp(html, 'og:image');

        data.logoUrl =
            resolve(appleIcon, url) ??
            resolve(icon, url) ??
            resolve(ogImage, url);

        // 4. Font Discovery
        const gfMatch = html.match(/fonts\.googleapis\.com\/css[^"']+family=([^&"'|]+)/i);
        if (gfMatch) {
            const raw = decodeURIComponent(gfMatch[1]).split(':')[0].replace(/\+/g, ' ').trim();
            if (KNOWN_GOOGLE_FONTS.some(f => f.toLowerCase() === raw.toLowerCase())) {
                data.fontFamily = raw;
            }
        }

        return data;
    } catch (err) {
        return {};
    }
}
