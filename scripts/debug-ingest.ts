
import { ingestWebsiteHandler } from "../jobs/ingest-website";
import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

// Load environment variables
dotenv.config({ path: ".env.local" });

async function run() {
    console.log("🚀 Starting Manual Ingestion Debug...");

    const targetUrl = "https://nagarjun-h.vercel.app";

    try {
        const result = await ingestWebsiteHandler({
            url: targetUrl,
            maxPages: 10, // Start small for debug
            useBrowser: true, // Force browser
            forceRefresh: true
        });

        console.log("✅ Ingestion Result:", JSON.stringify(result, null, 2));

        // Verify DB
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
        const supabase = createClient(supabaseUrl, supabaseKey);

        const { count, error } = await supabase
            .from("website_embeddings")
            .select("*", { count: "exact", head: true })
            .eq("website_url", targetUrl);

        if (error) {
            console.error("❌ DB Check Failed:", error.message);
        } else {
            console.log(`📊 Verified Records in DB: ${count}`);
        }

    } catch (error) {
        console.error("❌ Ingestion Failed:", error);
    }
}

run();
