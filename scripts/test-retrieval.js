
const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: '.env.local' });

async function run() {
    console.log("🚀 Starting Retrieval Debug (JS Mode)...");

    const targetUrl = "https://nagarjun-h.vercel.app";
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
        console.error("❌ Missing Supabase credentials in .env.local");
        return;
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    try {
        console.log("🔍 Testing match_website_content RPC...");

        // Create a mock embedding that matches the one we inserted (all 0.1s)
        const mockQueryEmbedding = new Array(1536).fill(0.1);

        const { data, error } = await supabase.rpc('match_website_content', {
            query_embedding: mockQueryEmbedding,
            match_threshold: 0.01, // Very low threshold to ensure match
            match_count: 5,
            website_url_filter: targetUrl
        });

        if (error) {
            console.error("❌ RPC Failed:", error);
            console.error("Details:", error.message, error.details, error.hint);
        } else {
            console.log(`✅ RPC Success! Found ${data.length} records.`);
            if (data.length > 0) {
                console.log("--------------------------------------------------");
                console.log(`📄 Page URL: ${data[0].page_url}`);
                console.log(`📝 Content Preview: ${data[0].content ? data[0].content.substring(0, 100) : 'NULL'}...`);
                console.log(`🎯 Similarity: ${data[0].similarity}`);
                console.log("--------------------------------------------------");

                if (data[0].content) {
                    console.log("✅ Column 'content' is accessible and populated!");
                } else {
                    console.error("❌ Column 'content' is NULL or missing in response!");
                    console.log("Raw Record:", JSON.stringify(data[0]));
                }
            } else {
                console.warn("⚠️ No records found. Did debug-ingest.js run successfully?");
            }
        }

    } catch (error) {
        console.error("❌ Script Failed:", error);
    }
}

run();
