"use client";

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/Card';
import { Label } from '@/components/ui/Label';
import { Loader2, RefreshCw, Globe, FileText, CheckCircle, ExternalLink } from 'lucide-react';
import { updateAgentSettings } from '@/lib/actions/agents';
import { getAgentKnowledgeBase } from '@/lib/actions/knowledge-base';
import { createClient } from '@/lib/supabase/client';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/Table";
import { Badge } from "@/components/ui/Badge";
import { ScrollArea } from "@/components/ui/ScrollArea";

interface AgentKnowledgeBaseProps {
    agent: {
        id: string;
        name: string;
        settings: any;
    };
}

interface ScrapedPage {
    url: string;
    title: string;
    scrapedAt: string;
}

export function AgentKnowledgeBase({ agent }: AgentKnowledgeBaseProps) {
    const [kbUrl, setKbUrl] = useState(agent.settings?.url || '');
    const [isIngesting, setIsIngesting] = useState(false);
    const [ingestStatus, setIngestStatus] = useState<{ type: 'success' | 'error' | 'info', message: string, jobId?: string } | null>(null);
    const [scrapedPages, setScrapedPages] = useState<ScrapedPage[]>([]);
    const [isLoadingPages, setIsLoadingPages] = useState(true); // Start as true — loading on mount
    const [isLive, setIsLive] = useState(false); // Whether realtime subscription is active

    // Fetch pages on mount
    const fetchPages = useCallback(async () => {
        setIsLoadingPages(true);
        const res = await getAgentKnowledgeBase(agent.id);
        if (res.success && res.data) {
            setScrapedPages(res.data);
        }
        setIsLoadingPages(false);
    }, [agent.id]);

    useEffect(() => {
        fetchPages();
    }, [fetchPages]);

    // Real-time subscription — use agent.settings?.url directly (not kbUrl state)
    // so the subscription starts immediately on mount even before the user edits the URL field
    useEffect(() => {
        const supabase = createClient();
        const channelName = `kb_updates_${agent.id}`;

        // Use the saved agent URL (from DB), not the input state
        const rawUrl = agent.settings?.url;
        if (!rawUrl) return;

        let trackingUrl: string;
        try {
            trackingUrl = new URL(rawUrl).href;
        } catch {
            // If URL is invalid (e.g. user still typing), don't subscribe yet
            return;
        }

        const channel = supabase
            .channel(channelName)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'website_embeddings',
                    filter: `website_url=eq.${trackingUrl}`
                },
                (payload) => {
                    const newRecord = payload.new as any;
                    const url = newRecord.page_url;

                    const ignoredExtensions = [
                        '.js', '.css', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico',
                        '.woff', '.woff2', '.ttf', '.eot', '.json', '.xml', '.map'
                    ];

                    if (url.includes('/_next/static/') ||
                        url.includes('/static/') ||
                        ignoredExtensions.some(ext => url.toLowerCase().endsWith(ext))) {
                        return;
                    }

                    setScrapedPages(prev => {
                        if (prev.some(p => p.url === newRecord.page_url)) return prev;
                        const newPage: ScrapedPage = {
                            url: newRecord.page_url,
                            title: newRecord.metadata?.title || 'Untitled Page',
                            scrapedAt: newRecord.created_at
                        };
                        return [newPage, ...prev];
                    });
                }
            )
            .subscribe((status) => {
                setIsLive(status === 'SUBSCRIBED');
            });

        return () => {
            supabase.removeChannel(channel);
            setIsLive(false);
        };
    }, [agent.id, agent.settings?.url]);

    const handleIngest = async () => {
        if (!kbUrl) return;
        setIsIngesting(true);
        setIngestStatus({ type: 'info', message: 'Starting ingestion...' });

        try {
            // 1. Start Ingestion Job
            const response = await fetch('/api/v2/ingest', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    url: kbUrl,
                    maxPages: 50,
                    forceRefresh: true,
                    agentId: agent.id // Pass agentId for progress tracking context
                })
            });

            const data = await response.json();

            if (response.ok) {
                // 2. Sync Agent Settings with this URL (use the normalized URL from backend)
                const normalizedUrl = data.data?.websiteUrl || kbUrl;

                // Update local state if it changed slightly (e.g. trailing slash)
                if (normalizedUrl !== kbUrl) {
                    setKbUrl(normalizedUrl);
                }

                const syncResult = await updateAgentSettings(agent.id, {
                    url: normalizedUrl
                });

                if (!syncResult.success) {
                    console.warn("Failed to sync agent URL settings", syncResult.error);
                }

                setIngestStatus({
                    type: 'success',
                    message: 'Ingestion started! Pages will appear below as they are scraped.',
                    jobId: data.data?.jobId
                });

                // Keep "ingesting" state true for a while to allow polling to run
                // In a real app we'd poll the job status, but here we just poll the results
                setTimeout(() => setIsIngesting(false), 30000);

            } else {
                setIngestStatus({
                    type: 'error',
                    message: data.error || 'Failed to start ingestion'
                });
                setIsIngesting(false);
            }
        } catch (error) {
            console.error('Ingestion error:', error);
            setIngestStatus({ type: 'error', message: 'An unexpected error occurred' });
            setIsIngesting(false);
        }
    };

    // Skeleton rows for loading state
    const SkeletonRows = () => (
        <>
            {Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i} className="border-white/5">
                    <TableCell>
                        <div className="h-4 bg-muted/40 rounded animate-pulse w-32" />
                    </TableCell>
                    <TableCell>
                        <div className="h-4 bg-muted/40 rounded animate-pulse w-64" />
                    </TableCell>
                    <TableCell className="text-right">
                        <div className="h-4 bg-muted/40 rounded animate-pulse w-24 ml-auto" />
                    </TableCell>
                </TableRow>
            ))}
        </>
    );

    return (
        <div className="space-y-6">
            <Card className="glass-card rounded-2xl border-none shadow-lg overflow-hidden">
                <CardHeader>
                    <CardTitle>Knowledge Base Source</CardTitle>
                    <CardDescription>
                        Train {agent.name} on your website content. The AI will scrape and index pages to answer questions.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="kb-url">Website URL</Label>
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Globe className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    id="kb-url"
                                    placeholder="https://example.com"
                                    value={kbUrl}
                                    onChange={(e) => setKbUrl(e.target.value)}
                                    className="pl-9"
                                />
                            </div>
                            <Button onClick={handleIngest} disabled={isIngesting || !kbUrl}>
                                {isIngesting ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Ingesting...
                                    </>
                                ) : (
                                    "Start Ingestion"
                                )}
                            </Button>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Enter the starting URL. We will recursively scrape up to 50 pages from this domain.
                        </p>
                    </div>

                    {ingestStatus && (
                        <div className={`text-sm p-3 rounded-md flex items-start gap-2 ${ingestStatus.type === 'success' ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-900/20 dark:text-emerald-300' :
                            ingestStatus.type === 'error' ? 'bg-red-50 text-red-900 dark:bg-red-900/20 dark:text-red-300' :
                                'bg-blue-50 text-blue-900 dark:bg-blue-900/20 dark:text-blue-300'
                            }`}>
                            {ingestStatus.type === 'success' && <CheckCircle className="w-4 h-4 mt-0.5 shrink-0" />}
                            <div>
                                <p className="font-medium">{ingestStatus.message}</p>
                                {ingestStatus.jobId && (
                                    <p className="text-xs opacity-80 mt-1">Job ID: {ingestStatus.jobId}</p>
                                )}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card className="glass-card rounded-2xl border-none shadow-lg overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <div className="flex items-center gap-2">
                            <CardTitle>Scraped Pages</CardTitle>
                            {isLive && (
                                <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full border border-emerald-400/20">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
                                    Live
                                </span>
                            )}
                        </div>
                        <CardDescription>
                            Pages currently indexed for this agent.
                        </CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={fetchPages} disabled={isLoadingPages}>
                        <RefreshCw className={`w-4 h-4 mr-2 ${isLoadingPages ? 'animate-spin' : ''}`} />
                        Refresh
                    </Button>
                </CardHeader>
                <CardContent>
                    {isLoadingPages ? (
                        // Show skeleton while loading — never show "no pages" during load
                        <div className="rounded-xl border border-border/40 overflow-hidden bg-background/30 backdrop-blur-sm">
                            <Table>
                                <TableHeader>
                                    <TableRow className="border-white/5 hover:bg-transparent">
                                        <TableHead className="text-muted-foreground/70">Page Title</TableHead>
                                        <TableHead className="text-muted-foreground/70">URL</TableHead>
                                        <TableHead className="text-right text-muted-foreground/70">Scraped At</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    <SkeletonRows />
                                </TableBody>
                            </Table>
                        </div>
                    ) : scrapedPages.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground border-2 border-dashed border-border/40 rounded-2xl bg-muted/5-backdrop-blur-sm">
                            <FileText className="w-12 h-12 mx-auto mb-4 opacity-20 text-blue-500" />
                            <p className="text-base font-medium">No pages scraped yet.</p>
                            <p className="text-sm opacity-70">Start ingestion above to populate your knowledge base.</p>
                        </div>
                    ) : (
                        <div className="rounded-xl border border-border/40 overflow-hidden bg-background/30 backdrop-blur-sm">
                            <ScrollArea className="h-[400px]">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="border-white/5 hover:bg-transparent">
                                            <TableHead className="text-muted-foreground/70">Page Title</TableHead>
                                            <TableHead className="text-muted-foreground/70">URL</TableHead>
                                            <TableHead className="text-right text-muted-foreground/70">Scraped At</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {scrapedPages.map((page, i) => (
                                            <TableRow key={i} className="border-white/5 hover:bg-white/5 transition-colors">
                                                <TableCell className="font-medium max-w-[200px] truncate" title={page.title}>
                                                    {page.title || 'Untitled Page'}
                                                </TableCell>
                                                <TableCell className="max-w-[300px] truncate">
                                                    <a href={page.url} target="_blank" rel="noopener noreferrer" className="flex items-center hover:underline text-blue-500/80 hover:text-blue-400">
                                                        {page.url}
                                                        <ExternalLink className="w-3 h-3 ml-1 opacity-50" />
                                                    </a>
                                                </TableCell>
                                                <TableCell className="text-right text-muted-foreground/60 text-xs">
                                                    {new Date(page.scrapedAt).toLocaleDateString()} {new Date(page.scrapedAt).toLocaleTimeString()}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </ScrollArea>
                        </div>
                    )}
                </CardContent>
                <CardFooter className="bg-muted/30 text-xs text-muted-foreground border-t border-border/20 p-4 flex items-center justify-between">
                    <span>Total Pages Indexed: <span className="font-semibold text-foreground">{isLoadingPages ? '...' : scrapedPages.length}</span></span>
                    {isLoadingPages && (
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Fetching pages...
                        </span>
                    )}
                </CardFooter>
            </Card>
        </div>
    );
}
