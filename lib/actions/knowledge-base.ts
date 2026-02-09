'use server';

import { createClient } from "@/lib/supabase/server";

export async function getAgentKnowledgeBase(agentId: string) {
    const supabase = await createClient();

    // 1. Get the agent to find its source URL
    const { data: agent, error: agentError } = await supabase
        .from('agents')
        .select('settings')
        .eq('id', agentId)
        .single();

    if (agentError || !agent) {
        return { success: false, error: "Agent not found" };
    }

    const sourceUrl = (agent.settings as any)?.url;

    if (!sourceUrl) {
        return { success: true, data: [] };
    }

    // 2. Fetch distinct pages scraped for this URL
    // We use the 'website_embeddings' table. 
    // Since it stores chunks, we select distinct page_url.

    // Note: Supabase JS doesn't support .distinct() directly on select easily without a workaround
    // or using .rpc(). For now, we'll fetch metadata and deduplicate in JS if the dataset isn't huge.
    // A better approach is a Postgres View or RPC, but let's try a direct query with a limit first.

    // We try to match variations of the URL since the scraper might authorize different paths.
    // But 'website_url' column should be the exact base URL passed to ingestion.

    const { data: embeddings, error: embeddingsError } = await supabase
        .from('website_embeddings')
        .select('page_url, created_at, metadata')
        .eq('website_url', sourceUrl)
        .order('created_at', { ascending: false });

    if (embeddingsError) {
        console.error("Error fetching embeddings:", embeddingsError);
        return { success: false, error: embeddingsError.message };
    }

    // Deduplicate by page_url and filter out junk
    const uniquePages = new Map();

    // Extensions to ignore
    const ignoredExtensions = [
        '.js', '.css', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico',
        '.woff', '.woff2', '.ttf', '.eot', '.json', '.xml', '.map'
    ];

    embeddings?.forEach(item => {
        const url = item.page_url.toLowerCase();

        // Skip static assets
        if (url.includes('/_next/static/') ||
            url.includes('/static/') ||
            ignoredExtensions.some(ext => url.endsWith(ext))) {
            return;
        }

        if (!uniquePages.has(item.page_url)) {
            uniquePages.set(item.page_url, {
                url: item.page_url,
                scrapedAt: item.created_at,
                title: (item.metadata as any)?.title || 'No title'
            });
        }
    });

    return {
        success: true,
        data: Array.from(uniquePages.values())
    };
}
