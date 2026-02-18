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

    // Normalize the URL — ensure consistent trailing slash (matches how the scraper stores it)
    let normalizedUrl = sourceUrl;
    let urlWithoutSlash = sourceUrl;
    let urlWithSlash = sourceUrl;
    try {
        normalizedUrl = new URL(sourceUrl).href; // e.g. "https://example.com/"
        urlWithSlash = normalizedUrl;
        urlWithoutSlash = normalizedUrl.endsWith('/') ? normalizedUrl.slice(0, -1) : normalizedUrl;
    } catch {
        // If URL is malformed, use as-is
    }

    // 2. Fetch distinct pages scraped for this URL
    // Query with both variants (with and without trailing slash) to handle any stored mismatches
    const { data: embeddings, error: embeddingsError } = await supabase
        .from('website_embeddings')
        .select('page_url, created_at, metadata')
        .in('website_url', [urlWithSlash, urlWithoutSlash])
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
