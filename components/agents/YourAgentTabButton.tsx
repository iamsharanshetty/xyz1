"use client";

import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";

interface YourAgentTabButtonProps {
    agentId: string;
}

export function YourAgentTabButton({ agentId }: YourAgentTabButtonProps) {
    const router = useRouter();

    return (
        <button
            onClick={() => router.push(`/agent-preview/${agentId}`)}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 text-muted-foreground hover:text-foreground hover:bg-background/60"
        >
            Your Agent
            <ExternalLink className="w-3 h-3 opacity-60" />
        </button>
    );
}
