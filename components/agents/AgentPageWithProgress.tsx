"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ScrapingProgressLoader } from "./ScrapingProgressLoader";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { logger } from "@/lib/utils/logger";
import { showError } from "@/lib/utils/notifications";

interface AgentPageWithProgressProps {
    agentId: string;
    children: React.ReactNode;
}

export function AgentPageWithProgress({ agentId: _agentId, children }: AgentPageWithProgressProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const jobId = searchParams.get("jobId");
    const [showProgress, setShowProgress] = useState(!!jobId);

    useEffect(() => {
        // If jobId is present, show progress
        if (jobId) {
            setShowProgress(true);
        }
    }, [jobId]);

    const handleProgressComplete = () => {
        logger.info("Scraping completed, hiding progress overlay");
        setShowProgress(false);

        // Remove jobId from URL
        const url = new URL(window.location.href);
        url.searchParams.delete("jobId");
        router.replace(url.pathname + url.search);
    };

    const handleProgressError = (error: string) => {
        logger.error("Data extraction failed", { error });
        setShowProgress(false);

        // This uses the global showError which natively catches restriction keywords
        showError(error || "Data Extraction Failed. We encountered an issue while learning from this website.");

        // Remove jobId from URL
        const url = new URL(window.location.href);
        url.searchParams.delete("jobId");
        router.replace(url.pathname + url.search);
    };

    return (
        <ErrorBoundary label="Scraping Progress">
            {showProgress && jobId && (
                <ScrapingProgressLoader
                    jobId={jobId}
                    onComplete={handleProgressComplete}
                    onError={handleProgressError}
                    minimal={true}
                />
            )}
            {children}
        </ErrorBoundary>
    );
}
