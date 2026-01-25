
/**
 * Test script to diagnose agent search logic
 * Run with: npx tsx scripts/search-test.ts
 */

import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const openaiKey = process.env.OPENAI_API_KEY!;

const supabase = createClient(supabaseUrl, supabaseKey);
const openai = new OpenAI({ apiKey: openaiKey });

async function testSearch() {
    const query = "What are the services you provide";
    const websiteUrl = "https://upsilonai.vercel.app/";
    const threshold = 0.5;
    const count = 5;

    console.log(`\n🔍 Testing search for: "${query}" on ${websiteUrl}\n`);

    // Step 1: Generate Embedding
    console.log("1. Generating embedding for query...");
    const embeddingResponse = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: `${query} [Context: upsilonai website]`,
    });
    const vector = embeddingResponse.data[0].embedding;
    console.log(`   ✓ Generated vector (dim: ${vector.length})`);

    // Step 2: Try RPC call
    console.log("\n2. Trying semantic search (RPC: match_website_content)...");
    const { data: rpcData, error: rpcError } = await supabase.rpc("match_website_content", {
        query_embedding: vector,
        match_threshold: threshold,
        match_count: count,
        website_url_filter: websiteUrl,
    });

    if (rpcError) {
        console.error("   ❌ RPC Error:", rpcError);
    } else {
        console.log(`   ✓ Semantic search returned ${rpcData?.length || 0} results`);
        rpcData?.forEach((d: any, i: number) => {
            console.log(`     ${i + 1}. similarity: ${d.similarity.toFixed(4)}, content: ${d.content.substring(0, 50)}...`);
        });
    }

    // Step 3: Try fallback threshold
    console.log("\n3. Trying fallback threshold (0.3)...");
    const { data: fallbackData, error: fallbackError } = await supabase.rpc("match_website_content", {
        query_embedding: vector,
        match_threshold: 0.3,
        match_count: count,
        website_url_filter: websiteUrl,
    });

    if (fallbackError) {
        console.error("   ❌ Fallback RPC Error:", fallbackError);
    } else {
        console.log(`   ✓ Fallback search returned ${fallbackData?.length || 0} results`);
        fallbackData?.forEach((d: any, i: number) => {
            console.log(`     ${i + 1}. similarity: ${d.similarity.toFixed(4)}, content: ${d.content.substring(0, 50)}...`);
        });
    }

    // Step 4: Try Keyword Search (with corrected syntax)
    console.log("\n4. Trying keyword search (fallback)...");
    const searchTerms = query.split(/\s+/).filter(w => w.length > 3).slice(0, 3);
    // PostgREST or filter syntax: or=(content.ilike.*term1*,content.ilike.*term2*)
    let orFilter = `content.ilike.*${query.substring(0, 20)}*`;
    if (searchTerms.length > 0) {
        orFilter += ',' + searchTerms.map(term => `content.ilike.*${term}*`).join(',');
    }

    console.log(`   Using filter: ${orFilter}`);

    const { data: keywordData, error: keywordError } = await supabase
        .from("website_embeddings")
        .select("id, content, page_url")
        .eq("website_url", websiteUrl)
        .or(orFilter)
        .limit(count);

    if (keywordError) {
        console.error("   ❌ Keyword Search Error:", keywordError);
    } else {
        console.log(`   ✓ Keyword search returned ${keywordData?.length || 0} results`);
        keywordData?.forEach((d: any, i: number) => {
            console.log(`     ${i + 1}. content: ${d.content.substring(0, 80)}...`);
        });
    }
}

testSearch().catch(console.error);
