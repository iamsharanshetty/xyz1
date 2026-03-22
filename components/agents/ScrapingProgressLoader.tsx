"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2, CheckCircle2, Globe, Zap, Code, Sparkles, ShieldCheck, ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Progress } from "@/components/ui/Progress";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { getSharedPollingService, removeSharedPollingService } from "@/lib/services/pollingService";

interface ScrapingProgressLoaderProps {
    jobId: string;
    onComplete?: () => void;
    onError?: (error: string) => void;
    onSkip?: () => void;
    onCancel?: () => void;
    minimal?: boolean;
    showSkip?: boolean;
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
    onSkip,
    onCancel,
    minimal = false,
    showSkip = false,
}: ScrapingProgressLoaderProps) {
    const [progress, setProgress] = useState<ProgressData | null>(null);
    const [isComplete, setIsComplete] = useState(false);
    const [visualStepIndex, setVisualStepIndex] = useState(0);

    const radius = 70;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - ((progress?.percentage || 0) / 100) * circumference;

    const getStatusMessage = () => {
        if (isComplete) return "Indexing complete";
        if (!progress) return "Connecting to server...";

        const messages: Record<string, string> = {
            'pending': 'Initializing agent...',
            'scraping': 'Extracting website content...',
            'processing': 'Extracting data & generating embeddings...',
            'failed': 'Data extraction failed',
            'completed': 'Ready!'
        };

        return messages[progress.status] || 'Processing...';
    };

    // Auto-increment visual step for animation
    useEffect(() => {
        if (isComplete) return;
        const steps = [
            "Accessing website content...",
            "Parsing HTML structure...",
            "Learning meaningful content...",
            "Generating embeddings...",
            "Storing in knowledge base...",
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

                            setProgress((prev) => {
                                // Ensure percentage never goes backwards visually (fixes jiggling)
                                if (prev && data.percentage < prev.percentage && data.status !== "failed" && data.status !== "completed") {
                                    return { ...data, percentage: prev.percentage };
                                }
                                return data;
                            });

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
                                onError?.(data.error || "Data extraction failed");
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

    const getStepStatus = (index: number) => {
        if (isComplete) return 'completed';
        if (!progress) return index === 0 ? 'active' : 'pending';

        // Map status to step index
        const statusMap: Record<string, number> = {
            'pending': 0,
            'scraping': 1,
            'processing': 3, // processing covers parsing, extracting, and embedding
            'completed': 5
        };

        const currentActiveStep = statusMap[progress.status] || 0;

        if (index < currentActiveStep) return 'completed';
        if (index === currentActiveStep) return 'active';
        return 'pending';
    };

    const steps = [
        { label: "Learning website content", icon: Globe },
        { label: "Parsing HTML structure", icon: Code },
        { label: "Extracting meaningful content", icon: Zap },
        { label: "Generating embeddings", icon: Sparkles },
        { label: "Storing in knowledge base", icon: ShieldCheck },
    ];

    if (minimal) {
        return (
            <div className="bg-primary/10 border border-primary/20 rounded-2xl p-4 mb-6 animate-in fade-in duration-500 overflow-hidden relative">
                {/* Shimmer Effect */}
                <div className="absolute inset-0 w-full h-full pointer-events-none">
                    <div className="w-[200%] h-full bg-gradient-to-r from-transparent via-white/5 to-transparent animate-shimmer"
                        style={{ transform: 'skewX(-20deg)' }} />
                </div>

                <div className="flex items-center justify-between mb-2 relative z-10">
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
                <div className="relative h-1.5 w-full bg-primary/10 rounded-full overflow-hidden">
                    <motion.div
                        className="absolute inset-y-0 left-0 bg-primary"
                        initial={{ width: 0 }}
                        animate={{ width: `${progress?.percentage || 0}%` }}
                        transition={{ duration: 0.5 }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer" />
                </div>
                <div className="mt-2 flex justify-between text-[10px] text-muted-foreground uppercase tracking-widest font-medium">
                    <span>{progress?.pagesScraped || 0} pages learned</span>
                    <span>{progress?.pagesProcessed || 0} processed</span>
                </div>
            </div>
        );
    }


    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-full max-w-md"
            >
                <Card className="bg-[#09090b] border-zinc-800 shadow-2xl overflow-hidden">
                    <CardHeader className="text-center pt-8 pb-4">
                        <CardTitle className="text-2xl font-bold text-white mb-1">
                            Building Your AI Agent
                        </CardTitle>
                        {progress && (
                            <p className="text-zinc-500 text-sm font-medium truncate px-4">
                                {progress.websiteUrl}
                            </p>
                        )}
                    </CardHeader>
                    <CardContent className="px-8 pb-8 space-y-8">
                        {/* Percentage Section */}
                        <div className="text-center">
                            <motion.h1
                                key={progress?.percentage}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="text-6xl font-extrabold text-[#9333ea]"
                            >
                                {progress?.percentage || 0}%
                            </motion.h1>
                            <p className="text-zinc-400 text-sm mt-2 font-medium">
                                {getStatusMessage()}
                            </p>
                        </div>

                        {/* Progress Bar Section */}
                        <div className="space-y-3">
                            <div className="relative h-2 w-full bg-zinc-800/50 rounded-full overflow-hidden">
                                <motion.div
                                    className="absolute inset-y-0 left-0 bg-[#9333ea]"
                                    initial={{ width: 0 }}
                                    animate={{ width: `${progress?.percentage || 0}%` }}
                                    transition={{ duration: 0.5 }}
                                />
                            </div>
                            <div className="flex justify-between text-xs font-medium text-zinc-500">
                                <span>Learned: {progress?.pagesScraped || 0} pages</span>
                                <span>Processed: {progress?.pagesProcessed || 0} pages</span>
                            </div>
                        </div>

                        {/* Steps Section */}
                        <div className="space-y-4 pt-2">
                            {steps.map((step, idx) => {
                                const status = getStepStatus(idx);
                                const isCompleted = status === 'completed';
                                const isActive = status === 'active';

                                return (
                                    <div key={idx} className={cn(
                                        "flex items-center gap-4 transition-all duration-300",
                                        !isActive && !isCompleted ? "opacity-30" : "opacity-100"
                                    )}>
                                        <div className="flex-shrink-0">
                                            {isCompleted ? (
                                                <div className="w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center">
                                                    <CheckCircle2 className="w-4 h-4 text-white" />
                                                </div>
                                            ) : (
                                                <div className={cn(
                                                    "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border",
                                                    isActive
                                                        ? "bg-[#9333ea] border-[#9333ea] text-white"
                                                        : "bg-transparent border-zinc-700 text-zinc-600"
                                                )}>
                                                    {idx + 1}
                                                </div>
                                            )}
                                        </div>
                                        <span className={cn(
                                            "text-sm font-medium",
                                            isActive ? "text-white" : isCompleted ? "text-zinc-300" : "text-zinc-600"
                                        )}>
                                            {step.label}...
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Actions Section */}
                        <div className="pt-4 flex flex-col gap-4">
                            {showSkip && onSkip && (
                                <Button
                                    onClick={onSkip}
                                    variant="outline"
                                    className="w-full bg-white/5 border-zinc-700 hover:bg-white/10 text-white rounded-full py-6 text-sm font-semibold group"
                                >
                                    Config is ready? Skip Waiting
                                    <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                                </Button>
                            )}
                            <button
                                onClick={() => onCancel?.()}
                                className="text-sm font-semibold text-zinc-500 hover:text-white transition-colors text-center"
                            >
                                Cancel Process
                            </button>
                        </div>
                    </CardContent>
                </Card>
            </motion.div>
        </div>
    );
}
