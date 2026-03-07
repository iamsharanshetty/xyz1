'use server';

import { createClient } from "@/lib/supabase/server";

export async function getAgentKnowledgeBase(agentId: string) {
    if (!agentId || typeof agentId !== 'string') {
        return { success: false, error: "Invalid agent ID provided." };
    }

    try {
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

        // 2. Fetch distinct pages for Website URL
        let webEmbeddings: any[] = [];

        if (sourceUrl) {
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

            // Fetch distinct pages scraped for this URL
            // Query with both variants (with and without trailing slash) to handle any stored mismatches
            const { data, error } = await supabase
                .from('website_embeddings')
                .select('page_url, created_at, metadata')
                .in('website_url', [urlWithSlash, urlWithoutSlash])
                .order('created_at', { ascending: false });

            if (error) {
                console.error("Error fetching embeddings:", error);
            } else if (data) {
                webEmbeddings = data;
            }
        }

        // 3. Fetch distinct files for this Agent (uploaded docs)
        // Files have metadata->>agentId = agentId and metadata->>sourceType = 'file'
        const { data: fileEmbeddings, error: _fileError } = await supabase
            .from('website_embeddings')
            .select('page_url, created_at, metadata')
            .eq('metadata->>agentId', agentId)
            .eq('metadata->>sourceType', 'file')
            .order('created_at', { ascending: false });

        // Combine
        const allEmbeddings = [...webEmbeddings, ...(fileEmbeddings || [])];

        // Deduplicate by page_url
        const uniquePages = new Map();

        // Extensions to ignore
        const ignoredExtensions = [
            '.js', '.css', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico',
            '.woff', '.woff2', '.ttf', '.eot', '.json', '.xml', '.map'
        ];

        allEmbeddings.forEach(item => {
            const url = (item.page_url || "").toLowerCase();

            // Skip static assets (only for web, files might have these extensions but handled by sourceType)
            const isFile = (item.metadata as any)?.sourceType === 'file';

            if (!isFile && (
                url.includes('/_next/static/') ||
                url.includes('/static/') ||
                ignoredExtensions.some(ext => url.endsWith(ext))
            )) {
                return;
            }

            if (item.page_url && !uniquePages.has(item.page_url)) {
                uniquePages.set(item.page_url, {
                    url: item.page_url,
                    title: item.metadata?.title || 'Untitled',
                    scrapedAt: item.created_at,
                    sourceType: (item.metadata as any)?.sourceType || 'web',
                    originalName: (item.metadata as any)?.originalName
                });
            }
        });

        return { success: true, data: Array.from(uniquePages.values()) };
    } catch (error) {
        console.error("Unexpected error fetching agent knowledge base:", error);
        return { success: false, error: "An unexpected error occurred while fetching the knowledge base." };
    }
}
