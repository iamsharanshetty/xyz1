
import fs from 'fs';
import path from 'path';

// 1. Setup Env BEFORE importing app code
console.log("Setting up environment...");
try {
    const envPath = path.resolve(process.cwd(), '.env.local');
    if (fs.existsSync(envPath)) {
        const envFile = fs.readFileSync(envPath, 'utf8');
        envFile.split('\n').forEach(line => {
            const [key, ...valueParts] = line.split('=');
            if (key && valueParts.length > 0) {
                const value = valueParts.join('=').trim().replace(/^["']|["']$/g, '');
                process.env[key.trim()] = value;
            }
        });
        console.log("✅ Loaded .env.local");
    } else {
        console.warn("⚠️ .env.local not found");
    }
} catch (e) {
    console.warn("⚠️ Could not load .env.local", e);
}

// Mock required values if missing (to pass config validation)
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "dummy_key";

console.log("Environment ready. Importing modules...");

// 2. Dynamic Import to ensure config is validated AFTER env is set
const { BrowserScraper } = await import("@/lib/services/browserScraper");
const { logger } = await import("@/lib/utils/logger");

async function testSitemapDiscovery() {
    const url = "https://www.affinitydentalcenter.com";
    console.log(`Testing sitemap discovery for: ${url}`);

    const scraper = new BrowserScraper(url, 10);

    try {
        console.log("Starting browser discovery...");
        const sitemaps = await scraper.discoverSitemapUrls();
        console.log("Result:", sitemaps);

        if (sitemaps.length > 0) {
            console.log("✅ SUCCESS: Found sitemaps!");
            sitemaps.forEach(s => console.log(` - ${s}`));
        } else {
            console.log("❌ FAILED: No sitemaps found.");
        }
    } catch (error) {
        console.error("❌ ERROR:", error);
    } finally {
        await scraper.closeBrowser();
    }
}

testSitemapDiscovery();
