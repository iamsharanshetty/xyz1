"use client";

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/Card';
import { Label } from '@/components/ui/Label';
import { Loader2, RefreshCw, Globe, FileText, CheckCircle, ExternalLink, Upload, Trash2, File as FileIcon } from 'lucide-react';
import { updateAgentSettings } from '@/lib/actions/agents';
import { getAgentKnowledgeBase } from '@/lib/actions/knowledge-base';
import { uploadFile, deleteFile } from '@/lib/actions/files';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { showError, showSuccess } from "@/lib/utils/notifications";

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
    sourceType?: 'web' | 'file';
    originalName?: string;
}

export function AgentKnowledgeBase({ agent }: AgentKnowledgeBaseProps) {
    const [kbUrl, setKbUrl] = useState(agent.settings?.url || '');
    const [isIngesting, setIsIngesting] = useState(false);
    const [ingestStatus, setIngestStatus] = useState<{ type: 'success' | 'error' | 'info', message: string, jobId?: string } | null>(null);

    // Unified state for all items
    const [knowledgeItems, setKnowledgeItems] = useState<ScrapedPage[]>([]);
    const [isLoadingItems, setIsLoadingItems] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [isLive, setIsLive] = useState(false);

    // Fetch pages on mount
    const fetchPages = useCallback(async () => {
        setIsLoadingItems(true);
        const res = await getAgentKnowledgeBase(agent.id);
        if (res.success && res.data) {
            setKnowledgeItems(res.data);
        }
        setIsLoadingItems(false);
    }, [agent.id]);

    useEffect(() => {
        fetchPages();
    }, [fetchPages]);

    // Real-time subscription
    useEffect(() => {
        const supabase = createClient();
        const channelName = `kb_updates_${agent.id}`;

        // Use the saved agent URL (from DB), not the input state
        const rawUrl = agent.settings?.url;

        // Only valid check if we have a URL to track
        let trackingUrl: string | undefined;
        if (rawUrl) {
            try {
                trackingUrl = new URL(rawUrl).href;
            } catch {
                // Invalid URL
            }
        }

        const channel = supabase
            .channel(channelName)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'website_embeddings',
                    // Filter by agent URL if available, otherwise catch all inserts (less efficient but works for now)
                    filter: rawUrl ? `website_url=eq.${rawUrl}` : undefined
                },
                (payload) => {
                    const newRecord = payload.new as any;
                    const url = newRecord.page_url;

                    const ignoredExtensions = [
                        '.js', '.css', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico',
                        '.woff', '.woff2', '.ttf', '.eot', '.json', '.xml', '.map'
                    ];

                    if (url && (url.includes('/_next/static/') ||
                        url.includes('/static/') ||
                        ignoredExtensions.some(ext => url.toLowerCase().endsWith(ext)))) {
                        return;
                    }

                    // Update knowledge items with new page
                    setKnowledgeItems(prev => {
                        // Avoid duplicates
                        if (prev.some(p => p.url === newRecord.page_url)) return prev;

                        const newPage: ScrapedPage = {
                            url: newRecord.page_url,
                            title: newRecord.metadata?.title || 'Untitled Page',
                            scrapedAt: newRecord.created_at,
                            sourceType: 'web' // Realtime updates are typically web scrapes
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

                setTimeout(() => setIsIngesting(false), 5000);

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

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        const formData = new FormData();
        formData.append('file', file);
        formData.append('agentId', agent.id);

        try {
            const result = await uploadFile(formData);
            if (result.success) {
                showSuccess('File uploaded and processed successfully');
                fetchPages(); // Refresh list
            } else {
                showError(result.error || 'Failed to upload file');
            }
        } catch (error) {
            console.error('Upload error:', error);
            showError('An unexpected error occurred during upload');
        } finally {
            setIsUploading(false);
            // Reset input
            e.target.value = '';
        }
    };

    const handleDeleteFile = async (url: string) => {
        if (!confirm('Are you sure you want to delete this file? This will remove all knowledge derived from it.')) return;

        try {
            const result = await deleteFile(url, agent.id);
            if (result.success) {
                showSuccess('File deleted');
                fetchPages();
            } else {
                showError(result.error || "Unknown error");
            }
        } catch (error) {
            showError('Failed to delete file');
        }
    };

    const webPages = knowledgeItems.filter(item => !item.sourceType || item.sourceType === 'web');
    const documents = knowledgeItems.filter(item => item.sourceType === 'file');

    return (
        <div className="space-y-6">
            <Tabs defaultValue="website" className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-6">
                    <TabsTrigger value="website">Website Source</TabsTrigger>
                    <TabsTrigger value="documents">Documents (PDF)</TabsTrigger>
                </TabsList>

                <TabsContent value="website" className="space-y-6">
                    <Card className="glass-card rounded-2xl border-none shadow-lg overflow-hidden">
                        <CardHeader>
                            <CardTitle>Website URL</CardTitle>
                            <CardDescription>
                                Train {agent.name} on your website content. The AI will scrape and index pages to answer questions.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="kb-url">Website URL</Label>
                                <div className="flex flex-col sm:flex-row gap-2">
                                    <div className="relative flex-1">
                                        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            id="kb-url"
                                            placeholder="https://example.com"
                                            value={kbUrl}
                                            onChange={(e) => setKbUrl(e.target.value)}
                                            className="pl-9"
                                        />
                                    </div>
                                    <Button onClick={handleIngest} disabled={isIngesting || !kbUrl} className="shrink-0">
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

                    <ScrapedPagesCard
                        title="Scraped Pages"
                        description="Pages currently indexed from your website."
                        items={webPages}
                        isLoading={isLoadingItems}
                        onRefresh={fetchPages}
                        isLive={isLive}
                    />
                </TabsContent>

                <TabsContent value="documents" className="space-y-6">
                    <Card className="glass-card rounded-2xl border-none shadow-lg overflow-hidden">
                        <CardHeader>
                            <CardTitle>Upload Documents</CardTitle>
                            <CardDescription>
                                Upload PDF or text files to add offline knowledge to your agent.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="border-2 border-dashed border-border/60 rounded-xl p-8 text-center hover:bg-muted/50 transition-colors relative">
                                <Input
                                    type="file"
                                    accept=".pdf,.txt,.md"
                                    onChange={handleFileUpload}
                                    disabled={isUploading}
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                />
                                <div className="flex flex-col items-center gap-2">
                                    {isUploading ? (
                                        <Loader2 className="w-10 h-10 text-primary animate-spin" />
                                    ) : (
                                        <Upload className="w-10 h-10 text-muted-foreground" />
                                    )}
                                    <div className="text-base font-medium">
                                        {isUploading ? "Uploading & Processing..." : "Click or Drag to Upload PDF"}
                                    </div>
                                    <p className="text-sm text-muted-foreground">
                                        Supports PDF, TXT, Markdown. Max 10MB.
                                    </p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <ScrapedPagesCard
                        title="Uploaded Documents"
                        description="Files processed and added to the knowledge base."
                        items={documents}
                        isLoading={isLoadingItems}
                        onRefresh={fetchPages}
                        onDelete={handleDeleteFile}
                        isDocuments
                    />
                </TabsContent>
            </Tabs>
        </div>
    );
}

function ScrapedPagesCard({
    title,
    description,
    items,
    isLoading,
    onRefresh,
    onDelete,
    isDocuments = false,
    isLive = false
}: {
    title: string,
    description: string,
    items: ScrapedPage[],
    isLoading: boolean,
    onRefresh: () => void,
    onDelete?: (url: string) => void,
    isDocuments?: boolean,
    isLive?: boolean
}) {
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
        <Card className="glass-card rounded-2xl border-none shadow-lg overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <CardTitle>{title}</CardTitle>
                        {isLive && !isDocuments && (
                            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full border border-emerald-400/20">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
                                Live
                            </span>
                        )}
                    </div>
                    <CardDescription>{description}</CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={onRefresh} disabled={isLoading} className="self-start sm:self-center shrink-0">
                    <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
                    Refresh
                </Button>
            </CardHeader>
            <CardContent>
                {isLoading ? (
                    // Show skeleton while loading — never show "no pages" during load
                    <div className="rounded-xl border border-border/40 overflow-hidden bg-background/30 backdrop-blur-sm">
                        <Table>
                            <TableHeader>
                                <TableRow className="border-white/5 hover:bg-transparent">
                                    <TableHead className="text-muted-foreground/70">Name</TableHead>
                                    {!isDocuments && <TableHead className="text-muted-foreground/70">URL</TableHead>}
                                    <TableHead className="text-right text-muted-foreground/70">{isDocuments ? 'Processed At' : 'Scraped At'}</TableHead>
                                    {isDocuments && <TableHead className="w-[50px]"></TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <SkeletonRows />
                            </TableBody>
                        </Table>
                    </div>
                ) : items.length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground border-2 border-dashed border-border/40 rounded-2xl bg-muted/5-backdrop-blur-sm">
                        {isDocuments ? (
                            <FileIcon className="w-12 h-12 mx-auto mb-4 opacity-20 text-blue-500" />
                        ) : (
                            <FileText className="w-12 h-12 mx-auto mb-4 opacity-20 text-blue-500" />
                        )}
                        <p className="text-base font-medium">No {isDocuments ? 'documents' : 'pages'} found.</p>
                        <p className="text-sm opacity-70">
                            {isDocuments ? 'Upload a file above to get started.' : 'Start ingestion to populate knowledge base.'}
                        </p>
                    </div>
                ) : (
                    <div className="rounded-xl border border-border/40 overflow-hidden overflow-x-auto bg-background/30 backdrop-blur-sm">
                        <ScrollArea className="h-[400px]">
                            <Table>
                                <TableHeader>
                                    <TableRow className="border-white/5 hover:bg-transparent">
                                        <TableHead className="text-muted-foreground/70">Name</TableHead>
                                        {!isDocuments && <TableHead className="text-muted-foreground/70">URL</TableHead>}
                                        <TableHead className="text-right text-muted-foreground/70">{isDocuments ? 'Processed At' : 'Scraped At'}</TableHead>
                                        {isDocuments && <TableHead className="w-[50px]"></TableHead>}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {items.map((item, i) => (
                                        <TableRow key={i} className="border-white/5 hover:bg-white/5 transition-colors">
                                            <TableCell className="font-medium max-w-[200px] truncate" title={item.title}>
                                                <div className="flex items-center gap-2">
                                                    {isDocuments ? <FileIcon className="w-4 h-4 text-orange-400" /> : <Globe className="w-4 h-4 text-blue-400" />}
                                                    {item.title || (isDocuments ? item.originalName : 'Untitled')}
                                                </div>
                                            </TableCell>
                                            {!isDocuments && (
                                                <TableCell className="max-w-[300px] truncate">
                                                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="flex items-center hover:underline text-blue-500/80 hover:text-blue-400">
                                                        {item.url}
                                                        <ExternalLink className="w-3 h-3 ml-1 opacity-50" />
                                                    </a>
                                                </TableCell>
                                            )}
                                            <TableCell className="text-right text-muted-foreground/60 text-xs">
                                                {new Date(item.scrapedAt).toLocaleDateString()} {new Date(item.scrapedAt).toLocaleTimeString()}
                                            </TableCell>
                                            {isDocuments && onDelete && (
                                                <TableCell>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-red-500" onClick={() => onDelete(item.url)}>
                                                        <Trash2 className="w-4 h-4" />
                                                    </Button>
                                                </TableCell>
                                            )}
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </ScrollArea>
                    </div>
                )}
            </CardContent>
            <CardFooter className="bg-muted/30 text-xs text-muted-foreground border-t border-border/20 p-4 flex items-center justify-between">
                <span>Total Items: <span className="font-semibold text-foreground">{isLoading ? '...' : items.length}</span></span>
                {isLoading && (
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Fetching...
                    </span>
                )}
            </CardFooter>
        </Card>
    );
}
