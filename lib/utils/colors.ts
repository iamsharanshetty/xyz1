/**
 * Color utility functions for agent interface theming.
 * Powers the "derive a full brand theme from one hex color" feature.
 */

export function hexToRgb(hex: string): [number, number, number] {
    if (!hex || typeof hex !== 'string') return [99, 102, 241];

    // Quick length check to prevent long string processing
    if (hex.length > 10) return [99, 102, 241];

    const cleaned = hex.replace('#', '');
    if (!/^[0-9A-Fa-f]{3}$|^[0-9A-Fa-f]{6}$/.test(cleaned)) return [99, 102, 241];

    const full = cleaned.length === 3
        ? cleaned.split('').map(c => c + c).join('')
        : cleaned;
    const num = parseInt(full, 16);
    if (isNaN(num)) return [99, 102, 241];

    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function hexToRgbString(hex: string): string {
    if (!hex || typeof hex !== 'string') return "99, 102, 241";
    try {
        const [r, g, b] = hexToRgb(hex);
        return `${r}, ${g}, ${b}`;
    } catch {
        return "99, 102, 241"; // Safe fallback
    }
}

export function rgbToHex(r: number, g: number, b: number): string {
    // Ensure inputs are valid numbers before math
    if (typeof r !== 'number' || isNaN(r) || typeof g !== 'number' || isNaN(g) || typeof b !== 'number' || isNaN(b)) {
        return '#6366f1'; // Default safe color
    }
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function hexToHsl(hex: string): [number, number, number] {
    try {
        const [r, g, b] = hexToRgb(hex).map(v => v / 255) as [number, number, number];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        let h = 0, s = 0;
        const l = (max + min) / 2;
        if (max !== min) {
            const d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            switch (max) {
                case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
                case g: h = ((b - r) / d + 2) / 6; break;
                case b: h = ((r - g) / d + 4) / 6; break;
            }
        }
        return [h * 360, s * 100, l * 100];
    } catch {
        return [231, 48, 48]; // Default HSL for #6366f1 roughly
    }
}

function hslToHex(h: number, s: number, l: number): string {
    const hNorm = h / 360, sNorm = s / 100, lNorm = l / 100;
    let r: number, g: number, b: number;
    if (s === 0) {
        r = g = b = lNorm;
    } else {
        const hue2rgb = (p: number, q: number, t: number) => {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1 / 6) return p + (q - p) * 6 * t;
            if (t < 1 / 2) return q;
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
            return p;
        };
        const q = lNorm < 0.5 ? lNorm * (1 + sNorm) : lNorm + sNorm - lNorm * sNorm;
        const p = 2 * lNorm - q;
        r = hue2rgb(p, q, hNorm + 1 / 3);
        g = hue2rgb(p, q, hNorm);
        b = hue2rgb(p, q, hNorm - 1 / 3);
    }
    return rgbToHex(r * 255, g * 255, b * 255);
}

/** Darkens a hex color by reducing lightness by `amount` (0–100) */
export function darkenHex(hex: string, amount: number): string {
    try {
        const [h, s, l] = hexToHsl(hex);
        return hslToHex(h, s, Math.max(0, l - amount));
    } catch { return hex; }
}

/** Lightens a hex color by increasing lightness by `amount` (0–100) */
export function lightenHex(hex: string, amount: number): string {
    try {
        const [h, s, l] = hexToHsl(hex);
        return hslToHex(h, s, Math.min(100, l + amount));
    } catch { return hex; }
}

/** Returns '#fff' or '#000' depending on which gives better contrast against the given color */
export function getContrastColor(hex: string): '#fff' | '#000' {
    try {
        const [r, g, b] = hexToRgb(hex);
        if (r === undefined || isNaN(r)) return '#fff';
        // WCAG luminance formula
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luminance > 0.55 ? '#000' : '#fff';
    } catch { return '#fff'; }
}

/** Adds alpha to a hex color */
export function hexWithAlpha(hex: string, alpha: number): string {
    try {
        const [r, g, b] = hexToRgb(hex);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    } catch { return hex; }
}

export interface BrandTheme {
    primaryColor: string;
    secondaryColor: string;
    backgroundColor: string;
    surfaceColor: string;      // Chat bubble backgrounds
    textColor: string;
    mutedTextColor: string;
    borderColor: string;
    glowColor: string;         // For background glow effects
    headerGradient: string;
    chatBgGradient: string;
    userBubbleColor: string;
    userBubbleText: string;
    glassColor: string;        // For glassmorphism effects
    accentGradient: string;    // Brand gradient
    isDark: boolean;           // Whether the primary color is dark
}

/**
 * Generates a full, harmonious brand theme from a single primary color.
 * Falls back gracefully if the color is invalid.
 */
export function generateTheme(primaryColor: string, overrides?: Partial<BrandTheme>): BrandTheme {
    const color = primaryColor || '#6366f1';
    try {
        const [h, s, l] = hexToHsl(color);

        // Is the primary a dark or light color?
        const isDark = l < 55;

        // Background: Deep, multi-layered dark material
        // We use a slightly higher minimum lightness (9) to ensure brand depth is visible
        const bgL = Math.max(Math.min(l * 0.15, 9), 7);
        const backgroundColor = hslToHex(h, Math.min(s * 0.45, 18), bgL);

        // Surface: Glassy material
        const surfaceColor = hslToHex(h, Math.min(s * 0.3, 12), bgL + 3);

        // Secondary: Warm Deep Red or complimentary that avoids Pink/Magenta territory
        // For Reds (H ~ 0), stay between 0 and 20 (Warm/Golden reds) rather than -20 (Ruby)
        const isRed = (h > 340 || h < 25);
        const hueShift = isRed ? 12 : 30;
        const secondaryColor = hslToHex((h + hueShift + 360) % 360, Math.max(s * 0.9, 60), Math.min(l, isRed ? 40 : 65));

        const textColor = getContrastColor(surfaceColor);
        const mutedTextColor = hexWithAlpha(textColor, 0.5);
        const borderColor = hexWithAlpha(color, 0.15);
        const glowColor = hexWithAlpha(color, isRed ? 0.08 : 0.15); // Less aggressive glow for reds to avoid pinking
        const glassColor = hexWithAlpha(backgroundColor, 0.75);

        // Professional gradients
        const headerGradient = `linear-gradient(to bottom, ${hexWithAlpha(backgroundColor, 0.85)}, ${hexWithAlpha(backgroundColor, 0.45)})`;
        const chatBgGradient = `radial-gradient(at 0% 0%, ${hexWithAlpha(color, 0.1)} 0px, transparent 50%), radial-gradient(at 100% 100%, ${hexWithAlpha(secondaryColor, 0.08)} 0px, transparent 50%)`;
        const accentGradient = `linear-gradient(135deg, ${color} 0%, ${darkenHex(color, 12)} 100%)`;

        const userBubbleColor = color;
        const userBubbleText = getContrastColor(color);

        const theme: BrandTheme = {
            primaryColor: color,
            secondaryColor,
            backgroundColor,
            surfaceColor,
            textColor,
            mutedTextColor,
            borderColor,
            glowColor,
            glassColor,
            accentGradient,
            headerGradient,
            chatBgGradient,
            userBubbleColor,
            userBubbleText,
            isDark,
        };

        return { ...theme, ...overrides };
    } catch {
        // Safe fallback — Premium Alenta Dark
        return {
            primaryColor: color,
            secondaryColor: '#8b5cf6',
            backgroundColor: '#030406',
            surfaceColor: '#0a0b0e',
            textColor: '#ffffff',
            mutedTextColor: 'rgba(255,255,255,0.45)',
            borderColor: 'rgba(255,255,255,0.08)',
            glowColor: 'rgba(99,102,241,0.15)',
            glassColor: 'rgba(3,4,6,0.7)',
            accentGradient: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
            headerGradient: 'linear-gradient(to bottom, rgba(3,4,6,0.8), rgba(3,4,6,0.4))',
            chatBgGradient: 'radial-gradient(at 0% 0%, rgba(99,102,241,0.1) 0px, transparent 50%)',
            userBubbleColor: color,
            userBubbleText: '#ffffff',
            isDark: true,
            ...overrides,
        };
    }
}


/** Checks whether a string looks like a valid CSS hex color */
export function isValidHex(hex: string): boolean {
    if (!hex || typeof hex !== 'string' || hex.length > 9) return false;
    return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})([0-9A-Fa-f]{2})?$/.test(hex);
}
