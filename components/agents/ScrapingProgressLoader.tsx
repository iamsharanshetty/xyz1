"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2, CheckCircle2, Globe, Zap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Progress } from "@/components/ui/Progress";
import { getSharedPollingService, removeSharedPollingService } from "@/lib/services/pollingService";

interface ScrapingProgressLoaderProps {
    jobId: string;
    onComplete?: () => void;
    onError?: (error: string) => void;
    minimal?: boolean;
}

interface ProgressData {
    jobId: string;
    websiteUrl: string;
    totalPages: number;
    pagesScraped: number;
    pagesProcessed: number;
    percentage: number;
    status: 'pending' | 'scraping' | 'processing' | 'completed' | 'failed';
    error?: string;
}

export function ScrapingProgressLoader({
    jobId,
    onComplete,
    onError,
    minimal = false,
}: ScrapingProgressLoaderProps) {
    const [progress, setProgress] = useState<ProgressData | null>(null);
    const [isComplete, setIsComplete] = useState(false);
    const [visualStepIndex, setVisualStepIndex] = useState(0);

    // Auto-increment visual step for animation
    useEffect(() => {
        if (isComplete) return;
        const steps = [
            "Scraping website content...",
            "Parsing HTML structure...",
            "Extracting meaningful content...",
            "Generating embeddings...",
            "Storing in database...",
        ];

        const interval = setInterval(() => {
            setVisualStepIndex((prev) => (prev + 1) % steps.length);
        }, 700);

        return () => clearInterval(interval);
    }, [isComplete]);

    // Safety timeout: if still pending at 0% after 15s, the job record is gone — auto-dismiss
    useEffect(() => {
        const timer = setTimeout(() => {
            if (!progress || (progress.status === 'pending' && progress.percentage === 0)) {
                console.warn("[ScrapingProgressLoader] Job appears stale or missing, auto-dismissing banner");
                onComplete?.();
            }
        }, 15000);

        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        let lastStatus: string | null = null;
        let lastPercentage: number = -1;

        const pollingService = getSharedPollingService(
            `scraping-progress-${jobId}`,
            {
                interval: 2000, // Start with 2 seconds
                maxInterval: 10000, // Max 10 seconds
                backoffMultiplier: 1.5, // Exponential backoff
                enabled: true,
                onPoll: async () => {
                    try {
                        const response = await fetch(`/api/v2/scraping/progress/${jobId}`);
                        const result = await response.json();

                        if (!response.ok) {
                            throw new Error(result.error || "Failed to fetch progress");
                        }

                        if (result.success && result.data) {
                            const data = result.data;
                            
                            // Check if data changed
                            const statusChanged = data.status !== lastStatus;
                            const percentageChanged = data.percentage !== lastPercentage;
                            
                            if (statusChanged || percentageChanged) {
                                pollingService.markChange(); // Reset backoff on change
                                lastStatus = data.status;
                                lastPercentage = data.percentage;
                            }

                            setProgress(data);

                            // Check if completed
                            if (data.status === 'completed') {
                                setIsComplete(true);
                                pollingService.stop();

                                // Wait a bit to show completion animation
                                setTimeout(() => {
                                    onComplete?.();
                                }, 2000);
                            } else if (data.status === 'failed') {
                                pollingService.stop();
                                onError?.(data.error || "Scraping failed");
                            }
                        }
                    } catch (error) {
                        console.error("Error fetching progress:", error);
                        const errorMessage = error instanceof Error ? error.message : "Unknown error";
                        onError?.(errorMessage);
                        pollingService.stop();
                    }
                },
                onError: (error) => {
                    console.error("Polling error:", error);
                },
            }
        );

        // Initial fetch
        pollingService.start();

        return () => {
            pollingService.destroy();
            removeSharedPollingService(`scraping-progress-${jobId}`);
        };
    }, [jobId, onComplete, onError]);

    const getStatusMessage = () => {
        const steps = [
            "Scraping website content...",
            "Parsing HTML structure...",
            "Extracting meaningful content...",
            "Generating embeddings...",
            "Storing in database...",
        ];

        if (isComplete) return "All done! Your agent is ready.";
        if (!progress) return "Initializing...";
        if (progress.status === 'failed') return "Scraping failed";

        // Return current visual step for animation
        return steps[visualStepIndex];
    };

    if (minimal) {
        return (
            <div className="bg-primary/10 border border-primary/20 rounded-2xl p-4 mb-6 animate-in fade-in duration-500">
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                            <Loader2 className="w-4 h-4 text-primary animate-spin" />
                        </div>
                        <div>
                            <p className="text-sm font-semibold text-foreground">Agent Indexing in Progress</p>
                            <p className="text-xs text-muted-foreground">{getStatusMessage()}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <span className="text-sm font-bold text-primary">{progress?.percentage || 0}%</span>
                    </div>
                </div>
                <Progress value={progress?.percentage || 0} className="h-1.5" />
                <div className="mt-2 flex justify-between text-[10px] text-muted-foreground uppercase tracking-widest font-medium">
                    <span>{progress?.pagesScraped || 0} pages found</span>
                    <span>{progress?.pagesProcessed || 0} processed</span>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <AnimatePresence mode="wait">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.3 }}
                >
                    <Card className="w-full max-w-lg border-0 shadow-2xl">
                        <CardHeader className="text-center pb-6">
                            <CardTitle className="text-2xl mb-2">
                                {isComplete ? "Scraping Complete!" : "Building Your AI Agent"}
                            </CardTitle>
                            {progress && (
                                <p className="text-sm text-muted-foreground mt-2">
                                    {progress.websiteUrl}
                                </p>
                            )}
                        </CardHeader>

                        <CardContent className="space-y-6">
                            {/* Large Percentage Display */}
                            <div className="text-center">
                                <div className="text-6xl font-bold bg-gradient-to-r from-primary to-violet-600 bg-clip-text text-transparent mb-2">
                                    {progress?.percentage || 0}%
                                </div>
                                <p className="text-base text-muted-foreground">
                                    {getStatusMessage()}
                                </p>
                            </div>

                            {/* Simple Line Progress Bar */}
                            <div className="space-y-2">
                                <Progress
                                    value={progress?.percentage || 0}
                                    className="h-2"
                                />
                            </div>

                            {/* Page Count */}
                            {progress && (
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-slate-50 dark:bg-slate-900 rounded-lg p-4">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Loader2 className="w-4 h-4 text-primary animate-spin" />
                                            <span className="text-xs text-muted-foreground">Pages Scraped</span>
                                        </div>
                                        <p className="text-2xl font-bold">
                                            {progress.pagesScraped}
                                            <span className="text-sm text-muted-foreground ml-1">
                                                / {progress.totalPages}
                                            </span>
                                        </p>
                                    </div>

                                    <div className="bg-slate-50 dark:bg-slate-900 rounded-lg p-4">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Zap className="w-4 h-4 text-purple-600" />
                                            <span className="text-xs text-muted-foreground">Processed</span>
                                        </div>
                                        <p className="text-2xl font-bold">
                                            {progress.pagesProcessed}
                                            <span className="text-sm text-muted-foreground ml-1">
                                                pages
                                            </span>
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Status Messages */}
                            <div className="bg-primary/10 dark:bg-primary/20 rounded-lg p-4">
                                <p className="text-sm text-primary dark:text-primary">
                                    {isComplete ? (
                                        "✨ Your AI agent has been successfully trained and is ready to use!"
                                    ) : progress?.status === 'scraping' ? (
                                        "🔍 We're crawling your website to gather content..."
                                    ) : progress?.status === 'processing' ? (
                                        "🧠 Processing content and creating knowledge base..."
                                    ) : (
                                        "⚡ Getting everything ready..."
                                    )}
                                </p>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            </AnimatePresence>
        </div>
    );
}
