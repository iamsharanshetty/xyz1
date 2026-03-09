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

import { validateAndSanitizeUrl } from "@/lib/utils/validation";
import { hexToHsl } from "@/lib/utils/colors";

/** Supported Google Font names we offer in the editor */
export const KNOWN_GOOGLE_FONTS = [
    // Sans Serif (Clean, Modern)
    'Inter', 'Roboto', 'Poppins', 'Outfit', 'Lato', 'Montserrat', 'Open Sans',
    'Nunito', 'Raleway', 'DM Sans', 'Plus Jakarta Sans', 'Figtree', 'Manrope',
    'Lexend', 'Urbanist', 'Josefin Sans', 'Quicksand', 'Libre Franklin', 'Work Sans',

    // Serif (Premium, Elegant)
    'Playfair Display', 'Merriweather', 'Lora', 'Cormorant Garamond', 'Cinzel',
    'Libre Baskerville', 'EB Garamond', 'Cardo', 'Crimson Text', 'Spectral',
    'Old Standard TT', 'Baskervville',

    // Display & Decorative
    'Space Grotesk', 'Syncopate', 'Bebas Neue', 'Oswald',

    // Script (Calligraphy, Handwritten)
    'Pacifico', 'Dancing Script', 'Great Vibes', 'Allura', 'Alex Brush',
    'Sacramento', 'Satisfy', 'Yellowtail', 'Marck Script', 'Damion', 'Cookie',
    'Parisienne', 'Pinyon Script', 'Rochester', 'Petit Formal Script'
];

export const SCRIPT_FONTS = [
    'Pacifico', 'Dancing Script', 'Great Vibes', 'Allura', 'Alex Brush',
    'Sacramento', 'Satisfy', 'Yellowtail', 'Marck Script', 'Damion', 'Cookie',
    'Parisienne', 'Pinyon Script', 'Rochester', 'Petit Formal Script',
    'Bebas Neue', 'Syncopate' // Display fonts that are hard to read as body text
];

// ── Regex helpers ─────────────────────────────────────────────────────────────

/** Grab the content="…" attribute from a matched tag */
// function getContent(html: string, pattern: RegExp): string | undefined {
//     const matchA = html.match(new RegExp(pattern.source.replace('ATTR', 'content=["\']([^"\']+)["\'][^>]*'), 'i'));
//     const matchB = html.match(new RegExp(pattern.source.replace('ATTR', '[^>]*content=["\']([^"\']+)["\']'), 'i'));
//     return (matchA?.[1] ?? matchB?.[1])?.trim();
// }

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

/** Decode common HTML entities */
function decodeHTMLEntities(text: string): string {
    if (!text) return "";
    return text
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&#x27;/g, "'")
        .replace(/&nbsp;/g, ' ');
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

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Returns a deterministic accent color for a domain so that even
 * sites that block scraping get a brand-like color instead of a
 * generic indigo default.
 */
function domainHue(domain: string): string {
    let hash = 0;
    for (let i = 0; i < domain.length; i++) {
        hash = domain.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    // Convert HSL → HEX (saturation 65%, lightness 52% — looks like a brand color)
    const s = 0.65, l = 0.52;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (hue < 60) { r = c; g = x; b = 0; }
    else if (hue < 120) { r = x; g = c; b = 0; }
    else if (hue < 180) { r = 0; g = c; b = x; }
    else if (hue < 240) { r = 0; g = x; b = c; }
    else if (hue < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Extracts just the hostname/domain from a URL string.
 */
function getDomain(url: string): string {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

/**
 * Tries to get a logo URL via Clearbit's free logo API.
 * Returns undefined if not available.
 */
function clearbitLogoUrl(domain: string): string {
    return `https://logo.clearbit.com/${domain}`;
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Fetch branding with intelligent fallbacks.
 * When the primary scrape fails (e.g. 403 from the target site),
 * this falls back to:
 * 1. Clearbit Logo API for the site logo
 * 2. A deterministic brand-like color derived from the domain
 *
 * This ensures the preview page always looks good even for
 * sites that block server-side scraping.
 */
export async function fetchWebsiteBrandingWithFallback(url: string): Promise<BrandingData> {
    if (!url) return {};
    if (!url.startsWith('http')) url = `https://${url}`;
    const domain = getDomain(url);

    // 1. Try the full scrape first
    let data: BrandingData = {};
    try {
        data = await fetchWebsiteBranding(url);
    } catch {
        // fetchWebsiteBranding swallows errors internally and returns {},
        // so this catch is just extra safety.
    }

    // 2. If scrape failed to get essential branding (likely due to 403 / Cloudflare),
    // try Microlink API to fetch dynamic metadata and color palette.
    if (!data.logoUrl || !data.primaryColor) {
        try {
            // Increased timeout to 25s: Microlink uses a headless browser to bypass 
            // the Cloudflare 403 blocks that we were hitting, which can be slow to cold-start.
            const mlRes = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}&palette=true`, {
                signal: AbortSignal.timeout(25000)
            });
            if (mlRes.ok) {
                const mlData = await mlRes.json();
                const d = mlData.data;
                if (!data.logoUrl && d?.logo?.url) data.logoUrl = d.logo.url;
                if (!data.logoUrl && d?.image?.url) data.logoUrl = d.image.url;
                if (!data.primaryColor && d?.logo?.color) data.primaryColor = d.logo.color;
                if (!data.secondaryColor && d?.logo?.alternative_color) data.secondaryColor = d.logo.alternative_color;

                // Prioritize website OG Image background color as it better represents the site's theme 
                // than a potentially transparent logo (which often misparses correctly as black).
                if (!data.backgroundColor && (d?.image?.background_color || d?.logo?.background_color)) {
                    data.backgroundColor = d?.image?.background_color || d?.logo?.background_color;
                }

                // Fallbacks from image if logo is missing palette
                if (!data.primaryColor && d?.image?.color) data.primaryColor = d.image.color;
                // The line `if (!data.backgroundColor && d?.image?.background_color) data.backgroundColor = d.image.background_color;` is removed as its logic is now covered above.

                if (!data.title && d?.title) data.title = d.title;
                if (!data.description && d?.description) data.description = d.description;
            }
        } catch (e) {
            console.warn("Microlink fallback failed:", e);
        }
    }

    // 3. Fill remaining gaps with deterministic fallbacks
    if (!data.logoUrl) {
        // Use Clearbit as a fast, reliable logo source
        data.logoUrl = clearbitLogoUrl(domain);
    }

    if (!data.primaryColor) {
        // Generate a deterministic brand color from the domain as absolute last resort
        data.primaryColor = domainHue(domain);
    }

    return data;
}

export async function fetchWebsiteBranding(url: string): Promise<BrandingData> {
    if (!url.startsWith('http')) url = `https://${url}`;

    const doFetch = async () => {
        return fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
                'Accept-Language': 'en-US,en;q=0.9',
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache',
            },
            signal: AbortSignal.timeout(15000),
            next: { revalidate: 3600 },
        });
    };

    try {
        url = validateAndSanitizeUrl(url);
        let res;
        try {
            res = await doFetch();
        } catch (e: any) {
            const isSSLError =
                e.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
                e.cause?.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
                e.message?.includes('certificate') ||
                e.cause?.message?.includes('certificate');

            if (isSSLError) {
                console.log("SSL verification failed, retrying with unauthorized allowed...");
                const original = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
                process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
                try {
                    res = await doFetch();
                } finally {
                    process.env.NODE_TLS_REJECT_UNAUTHORIZED = original;
                }
            } else {
                throw e;
            }
        }

        if (!res.ok) {
            console.warn(`Branding fetch failed with status: ${res.status} ${res.statusText}`);
            return {};
        }

        const html = await res.text();
        const data: BrandingData = {};

        // 1. CSS Discovery (Linked files)
        const cssLinks = html.match(/<link[^>]+rel=["']stylesheet["'][^>]*href=["']([^"']+)["']/gi) || [];
        const externalStyles: string[] = [];
        for (const link of cssLinks.slice(0, 3)) { // Check top 3 CSS files
            const match = link.match(/href=["']([^"']+)["']/i);
            if (match) {
                const absoluteCssUrl = resolve(match[1], url);
                if (absoluteCssUrl) {
                    try {
                        const cssRes = await fetch(absoluteCssUrl, {
                            headers: { 'User-Agent': 'Mozilla/5.0' },
                            signal: AbortSignal.timeout(5000)
                        });
                        if (cssRes.ok) externalStyles.push(await cssRes.text());
                    } catch { /* ignore css fetch errors */ }
                }
            }
        }
        const combinedStyles = html + "\n" + externalStyles.join("\n");

        // 2. Meta Discovery
        const rawTitle = metaProp(html, 'og:title') ?? metaName(html, 'title') ?? html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
        data.title = rawTitle ? decodeHTMLEntities(rawTitle).substring(0, 200) : undefined;

        const rawDesc = metaProp(html, 'og:description') ?? metaName(html, 'description');
        data.description = rawDesc ? decodeHTMLEntities(rawDesc).substring(0, 1000) : undefined;

        // 3. DNA Color Extraction (Multi-Vector)
        const cssVars = extractCSSVars(combinedStyles);
        let primaryColor =
            metaName(html, 'theme-color') ??
            cssVars['--primary'] ??
            cssVars['--brand'] ??
            cssVars['--accent'] ??
            cssVars['--main-color'] ??
            cssVars['--primary-color'] ??
            cssVars['--brand-primary'];

        if (!primaryColor || !isHex(primaryColor)) {
            // Find ALL hex and rgb colors
            const hexMatches = combinedStyles.match(/#[0-9a-fA-F]{3,6}(?=[;'"\s!\}])/g) || [];
            const rgbMatches = combinedStyles.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g) || [];
            const gradMatches = combinedStyles.match(/linear-gradient\([^)]+\)/gi) || [];

            const allPossibleColors = [
                ...hexMatches.map(h => normaliseHex(h).toUpperCase()),
                ...rgbMatches.map(r => rgbToHex(r)).filter(Boolean) as string[]
            ];

            // Extract colors from gradients
            gradMatches.forEach(g => {
                const innerHex = g.match(/#[0-9a-fA-F]{3,6}/g) || [];
                innerHex.forEach(h => allPossibleColors.push(normaliseHex(h).toUpperCase()));
                const innerRgb = g.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g) || [];
                innerRgb.forEach(r => {
                    const h = rgbToHex(r);
                    if (h) allPossibleColors.push(h.toUpperCase());
                });
            });

            const commonFrameworkColors = new Set([
                '#2563EB', '#3B82F6', '#1D4ED8', '#1E40AF', // Tailwind blues
                '#111827', '#374151', '#4B5563', '#9CA3AF', '#D1D5DB', '#E5E7EB', '#F3F4F6', '#F9FAFB', // Tailwind grays
                '#FFFFFF', '#000000',
                // Webflow/Social Media brand color spam (often in footer/share buttons)
                '#00A4EE', '#1DA1F2', '#1877F2', '#FF0000', '#25D366', '#E1306C', '#0077B5', '#EA4335', '#FBBC04', '#34A853', '#4285F4', '#F05022', '#7DB902', '#FFB700'
            ]);
            const scores: Record<string, number> = {};

            // ── Step 1: Frequency-weighted saturation scoring ──
            // Count how many times each color appears in the full HTML+CSS (frequency is a strong brand signal)
            const frequencyMap: Record<string, number> = {};
            allPossibleColors.forEach(h => { frequencyMap[h] = (frequencyMap[h] || 0) + 1; });

            Object.entries(frequencyMap).forEach(([h, freq]) => {
                const l = getLightness(h);
                const s = getSaturation(h);
                const isCommon = commonFrameworkColors.has(h);

                // Only score colors in a visible, chromatic range
                if (l > 10 && l < 245 && s > 0.08) {
                    // frequency * saturation^2 gives brand colors a natural advantage
                    let weight = freq * (s * s * 20 + 1);
                    if (isCommon) weight *= 0.05; // Heavily penalise social/framework noise
                    scores[h] = (scores[h] || 0) + weight;
                }
            });

            // ── Step 2: Contextual pattern boosting ──
            // CTA/button/link patterns = strongest signal for brand color
            const ctaPatterns = [
                // Button backgrounds, links, CTA elements → very strong brand signal
                { re: /(?:\.btn|\.button|\.cta|button|\[class[^"]*btn)[^{]*\{[^}]*background(?:-color)?:\s*#([0-9a-fA-F]{3,6})/gi, weight: 500 },
                { re: /(?:\.btn|\.button|\.cta|a)[^{]*\{[^}]*(?:^|[\s;])color:\s*#([0-9a-fA-F]{3,6})/gi, weight: 300 },
                // CSS variables: --primary, --accent, --brand are the most reliable signals
                { re: /(?:--primary|--accent|--brand|--color-primary|--color-brand)[^:]*:\s*#([0-9a-fA-F]{3,6})/gi, weight: 800 },
                // SVG fills are very often brand colors (logos, icons)
                { re: /fill=[\"']#([0-9a-fA-F]{3,6})[\"']/gi, weight: 200 },
                // Nav/header backgrounds (often the brand color)
                { re: /(?:\.nav|\.header|nav|header)[^{]*\{[^}]*background(?:-color)?:\s*#([0-9a-fA-F]{3,6})/gi, weight: 400 },
                { re: /#(?:brand|header|logo|nav|primary)[^{]*\{[^}]*(?:background|color)(?:-color)?:\s*#([0-9a-fA-F]{3,6})/gi, weight: 400 },
                // Gradient stops — often brand colors
                { re: /linear-gradient\([^)]+#([0-9a-fA-F]{3,6})/gi, weight: 80 },
                // Generic background (weakest — can be background, not accent)
                { re: /background(?:-color)?:\s*#([0-9a-fA-F]{3,6})/gi, weight: 5 },
            ];

            ctaPatterns.forEach(({ re, weight }) => {
                let m: RegExpExecArray | null;
                re.lastIndex = 0;
                while ((m = re.exec(combinedStyles)) !== null) {
                    const h = normaliseHex('#' + m[1]).toUpperCase();
                    if (!isHex(h)) continue;
                    const isCommon = commonFrameworkColors.has(h);
                    if (isCommon) continue; // skip social/framework colors regardless of context
                    scores[h] = (scores[h] || 0) + weight;
                }
            });

            // ── Step 3: Warm-hue bonus (orange, amber, coral, brand-red are common brand colors) ──
            // These hues are almost never used for backgrounds—they're nearly always brand/CTA colors
            Object.keys(scores).forEach(h => {
                try {
                    const [hue, sat] = hexToHsl(h);
                    // Warm colors: hues 0-55 (reds/oranges/ambers)
                    if ((hue >= 0 && hue <= 55) || hue >= 330) {
                        if (sat > 0.35) scores[h] *= 2.5; // strong warm + saturated = very likely brand
                    }
                } catch { /* skip */ }
            });

            const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);

            if (sorted.length > 0) {
                // Pick the highest-scored non-framework vibrant color
                const firstVibrant = sorted.find(([color]) =>
                    getSaturation(color) > 0.1 &&
                    getLightness(color) < 230 &&
                    getLightness(color) > 15 &&
                    !commonFrameworkColors.has(color)
                );

                if (firstVibrant) {
                    primaryColor = firstVibrant[0];
                }
                // If truly nothing found, leave undefined → Microlink will handle it

                // For secondary, pick a color with strong contrast vs primary
                const second = sorted.find(([color]) =>
                    color !== primaryColor &&
                    !commonFrameworkColors.has(color) &&
                    (!primaryColor || Math.abs(getLightness(color) - getLightness(primaryColor as string)) > 50)
                );
                if (second) data.secondaryColor = second[0];
            }
        }

        if (primaryColor && isHex(primaryColor)) {
            data.primaryColor = normaliseHex(primaryColor);
        }

        // 4. Background Discovery
        const bodyBgMatch = combinedStyles.match(/body\s*\{[^}]*background(?:-color)?:\s*#([0-9a-fA-F]{3,6})/i) ??
            html.match(/<body[^>]+style=[^>]*background(?:-color)?:\s*#([0-9a-fA-F]{3,6})/i);

        if (bodyBgMatch) {
            data.backgroundColor = normaliseHex("#" + bodyBgMatch[1]);
        } else {
            const bgVar = cssVars['--background'] ?? cssVars['--bg-color'] ?? cssVars['--body-bg'] ?? cssVars['--site-bg'];
            if (bgVar && isHex(bgVar)) {
                data.backgroundColor = normaliseHex(bgVar);
            }
        }

        // 5. Logo Discovery
        const appleIcon = linkHref(html, 'apple-touch-icon');
        const icon = linkHref(html, 'icon') ?? linkHref(html, 'shortcut icon');
        const ogImage = metaProp(html, 'og:image');

        const rawLogoUrl =
            resolve(appleIcon, url) ??
            resolve(icon, url) ??
            resolve(ogImage, url);

        if (rawLogoUrl) {
            try {
                data.logoUrl = validateAndSanitizeUrl(rawLogoUrl);
            } catch {
                data.logoUrl = undefined;
            }
        }

        // 6. Font Discovery
        // More robust Google Font detection
        const fontLinks = combinedStyles.match(/family=([^&"'|:]+)/gi) || [];
        for (const link of fontLinks) {
            const raw = decodeURIComponent(link.split('=')[1]).replace(/\+/g, ' ').trim();
            const cleanName = raw.split(',')[0].replace(/['"]/g, '');
            const known = KNOWN_GOOGLE_FONTS.find(f => f.toLowerCase() === cleanName.toLowerCase());
            if (known) {
                data.fontFamily = known;
                break;
            }
        }

        if (!data.fontFamily) {
            // Check body font-family more carefully
            const fontRe = /font-family:\s*['"]?([^,'";}]+)/gi;
            let m;
            while ((m = fontRe.exec(combinedStyles)) !== null) {
                const raw = m[1].trim().replace(/['"]/g, '');
                const known = KNOWN_GOOGLE_FONTS.find(f => f.toLowerCase() === raw.toLowerCase());
                if (known) {
                    data.fontFamily = known;
                    break;
                }
            }
        }

        return data;
    } catch (err) {
        console.error("Branding fetch error:", err);
        // Do NOT return hardcoded purple/dark colours here! 
        // Returning an empty object ensures `fetchWebsiteBrandingWithFallback`
        // will reliably trigger its Microlink / Clearbit fallbacks.
        return {};
    }
}
