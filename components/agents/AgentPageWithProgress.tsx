"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ScrapingProgressLoader } from "./ScrapingProgressLoader";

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
        console.log("✅ Scraping completed, hiding progress overlay");
        setShowProgress(false);

        // Remove jobId from URL
        const url = new URL(window.location.href);
        url.searchParams.delete("jobId");
        router.replace(url.pathname + url.search);
    };

    const handleProgressError = (error: string) => {
        console.error("❌ Scraping failed:", error);
        setShowProgress(false);

        // Remove jobId from URL
        const url = new URL(window.location.href);
        url.searchParams.delete("jobId");
        router.replace(url.pathname + url.search);
    };

    return (
        <>
            {showProgress && jobId && (
                <ScrapingProgressLoader
                    jobId={jobId}
                    onComplete={handleProgressComplete}
                    onError={handleProgressError}
                    minimal={true}
                />
            )}
            {children}
        </>
    );
}
