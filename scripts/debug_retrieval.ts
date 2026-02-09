
import dotenv from 'dotenv';
import { createClient } from "@supabase/supabase-js";
// import { EmbeddingService } from '../lib/services/embeddings';

dotenv.config({ path: '.env.local' });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

const WEBSITE_URL = 'https://alenta.ai';
const QUERY = 'What services do you offer?';

async function testRetrieval() {
    console.log(`🔎 Testing retrieval for: "${QUERY}"`);
    console.log(`🌐 Website URL: ${WEBSITE_URL}`);

    const { EmbeddingService } = await import('../lib/services/embeddings');
    const embeddingService = new EmbeddingService();

    // 1. Generate Embedding
    console.log("1️⃣ Generating embedding...");
    const embedding = await embeddingService.generateEmbedding(QUERY);
    console.log("   Embedding generated. Length:", embedding.length);

    // 2. Direct RPC Call (to debug RPC issues)
    console.log("2️⃣ Testing RPC 'match_website_embeddings' directly...");
    const { data: rpcData, error: rpcError } = await supabase.rpc('match_website_embeddings', {
        query_embedding: embedding,
        match_threshold: 0.1, // Low threshold
        match_count: 5,
        p_website_url: WEBSITE_URL
    });

    if (rpcError) {
        console.error("❌ RPC Error (p_website_url signature):", rpcError);

        // Try alternate signature just in case
        console.log("   Retrying with 'website_url_filter' signature...");
        const { data: rpcData2, error: rpcError2 } = await supabase.rpc('match_website_embeddings', {
            query_embedding: embedding,
            match_threshold: 0.1,
            match_count: 5,
            website_url_filter: WEBSITE_URL
        });

        if (rpcError2) {
            console.error("❌ RPC Error (website_url_filter signature):", rpcError2);
        } else {
            console.log("✅ RPC Success with 'website_url_filter':", rpcData2?.length, "matches");
            if (rpcData2?.length > 0) console.log("   Preview:", rpcData2[0].content.substring(0, 100));
        }

    } else {
        console.log("✅ RPC 'match_website_embeddings' Success:", rpcData?.length, "matches");
        if (rpcData?.length > 0) console.log("   Preview:", rpcData[0].content.substring(0, 100));
    }

    // 2b. Test 'match_website_content' RPC (used by AIAgentService)
    console.log("2️⃣b Testing RPC 'match_website_content' directly...");
    const { data: rpcDataContent, error: rpcErrorContent } = await supabase.rpc('match_website_content', {
        query_embedding: embedding,
        match_threshold: 0.1,
        match_count: 5,
        website_url_filter: WEBSITE_URL
    });

    if (rpcErrorContent) {
        console.error("❌ RPC 'match_website_content' Error:", rpcErrorContent);
    } else {
        console.log("✅ RPC 'match_website_content' Success:", rpcDataContent?.length, "matches");
        if (rpcDataContent?.length > 0) {
            // Note: AIAgentService expects 'content' property
            console.log("   Preview:", JSON.stringify(rpcDataContent[0]).substring(0, 100));
        }
    }

    // 3. Service Method
    console.log("3️⃣ Testing EmbeddingService.searchSimilarContent...");
    try {
        const results = await embeddingService.findRelevantContent(QUERY, WEBSITE_URL);
        console.log("✅ Service returned:", results.length, "results");
        results.forEach(r => console.log(`   - [${r.similarity.toFixed(4)}] ${r.content.substring(0, 50)}...`));
    } catch (e) {
        console.error("❌ Service Error:", e);
    }
}

testRetrieval();
