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

    // 2. Fetch distinct pages for Website URL
    let webEmbeddings: any[] = [];
    if (sourceUrl) {
        const { data, error } = await supabase
            .from('website_embeddings')
            .select('page_url, created_at, metadata')
            .eq('website_url', sourceUrl)
            .order('created_at', { ascending: false });

        if (!error && data) {
            webEmbeddings = data;
        }
    }

    // 3. Fetch distinct files for this Agent (uploaded docs)
    // Files have metadata->>agentId = agentId and metadata->>sourceType = 'file'
    const { data: fileEmbeddings, error: fileError } = await supabase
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
        const url = item.page_url.toLowerCase();

        // Skip static assets (only for web, files might have these extensions but handled by sourceType)
        const isFile = (item.metadata as any)?.sourceType === 'file';

        if (!isFile && (
            url.includes('/_next/static/') ||
            url.includes('/static/') ||
            ignoredExtensions.some(ext => url.endsWith(ext))
        )) {
            return;
        }

        if (!uniquePages.has(item.page_url)) {
            const metadata = item.metadata as any;
            uniquePages.set(item.page_url, {
                url: item.page_url,
                scrapedAt: item.created_at,
                title: metadata?.title || 'No title',
                sourceType: metadata?.sourceType || 'web',
                originalName: metadata?.originalName
            });
        }
    });

    return {
        success: true,
        data: Array.from(uniquePages.values())
    };
}
