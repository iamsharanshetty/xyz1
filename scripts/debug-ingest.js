
const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const puppeteer = require('puppeteer');

// Load environment variables
dotenv.config({ path: '.env.local' });

async function run() {
    console.log("🚀 Starting Manual Ingestion Debug (JS Mode)...");

    const targetUrl = "https://nagarjun-h.vercel.app";
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
        console.error("❌ Missing Supabase credentials in .env.local");
        return;
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    try {
        console.log(`🔍 Scraping ${targetUrl} using Puppeteer...`);
        const browser = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });

        const page = await browser.newPage();
        await page.goto(targetUrl, { waitUntil: 'networkidle0' });

        // Extract content
        const content = await page.evaluate(() => document.body.innerText);
        const title = await page.title();
        const url = page.url();

        console.log(`✅ Scraped Page: ${title}`);
        console.log(`📄 Content Length: ${content.length}`);

        await browser.close();

        if (content.length < 100) {
            console.warn("⚠️ Content too short, stopping.");
            return;
        }

        // Mock Embedding Generation (since we can't easily import TS service)
        console.log("🧠 Generating mock embedding (for testing DB write)...");
        const mockEmbedding = new Array(1536).fill(0.1);

        // Delete old
        await supabase.from('website_embeddings').delete().eq('website_url', targetUrl);

        // Insert new
        const { error } = await supabase.from('website_embeddings').insert({
            website_url: targetUrl,
            page_url: url,
            content: content.slice(0, 1000), // ✅ Updated column name
            embedding: mockEmbedding,
            metadata: { title, type: 'debug_manual' }
        });

        if (error) {
            console.error("❌ DB Insert Failed:", error.message);
        } else {
            console.log("✅ Successfully inserted test record into DB!");
        }

        // Verify
        const { count } = await supabase
            .from("website_embeddings")
            .select("*", { count: "exact", head: true })
            .eq("website_url", targetUrl);

        console.log(`📊 Verified Records in DB: ${count}`);

    } catch (error) {
        console.error("❌ Debug Script Failed:", error);
    }
}

run();
