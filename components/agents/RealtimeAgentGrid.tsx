"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AgentWithStats, getAgentsWithStats } from "@/lib/actions/agents";
import { AgentCard, AgentProps } from "@/components/agents/AgentCard";
import { EmptyStateCard } from "@/components/agents/EmptyStateCard";
import { FilterBar } from "@/components/agents/FilterBar";
import { decodeHTMLEntities } from "@/lib/utils";

// Function to map DB Agent to AgentProps
function mapAgentToProp(agent: AgentWithStats): AgentProps {
    const settings = (agent.settings as any) || {};

    const getRelativeTime = (dateStr: string | null) => {
        if (!dateStr) return "Never";
        const date = new Date(dateStr);
        const now = new Date();
        const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

        if (diffInSeconds < 60) return "Just now";
        if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
        if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
        return date.toLocaleDateString();
    };

    const getWebsiteHostname = (url: string | null) => {
        if (!url) return null;
        try {
            const normalized = url.startsWith('http') ? url : 'https://' + url;
            return new URL(normalized).hostname;
        } catch {
            return null;
        }
    };

    const hostname = getWebsiteHostname(agent.website_url || settings.url);
    const logoFallback = hostname ? `https://www.google.com/s2/favicons?domain=${hostname}&sz=128` : undefined;
    const descFallback = hostname ? `AI-powered representative for ${hostname}.` : "No description provided.";
    const rawDescription = settings.summary || settings.description || descFallback;

    return {
        id: agent.id,
        name: decodeHTMLEntities(agent.name),
        type: (agent.role as any) || "Custom",
        status: agent.status,
        description: decodeHTMLEntities(rawDescription),
        website: agent.website_url || settings.url || "unknown",
        conversations: agent.conversations_count.toString(),
        lastActive: getRelativeTime(agent.last_active),
        tags: [agent.role, "AI"],
        logoUrl: settings.logoUrl || logoFallback,
    };
}

export default function RealtimeAgentGrid({ initialAgents }: { initialAgents: AgentWithStats[] }) {
    const [agents, setAgents] = useState<AgentWithStats[]>(initialAgents);
    const [filteredAgents, setFilteredAgents] = useState<AgentWithStats[]>(initialAgents);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<string | undefined>();
    const [typeFilter, setTypeFilter] = useState<string | undefined>();

    const [realtimeError, setRealtimeError] = useState(false);

    // Store Supabase client
    const supabase = createClient();

    // 1. Real-time Subscription
    useEffect(() => {
        const handleAgentChange = (payload: any) => {
            if (payload.eventType === 'INSERT') {
                // For new agents, we don't have stats yet, but they'll be 0
                const newAgent = { ...payload.new, conversations_count: 0, last_active: null } as AgentWithStats;
                setAgents((prev) => [newAgent, ...prev]);
            } else if (payload.eventType === 'UPDATE') {
                setAgents((prev) => prev.map(a => a.id === payload.new.id ? { ...a, ...payload.new } : a));
            } else if (payload.eventType === 'DELETE') {
                setAgents((prev) => prev.filter(a => a.id !== payload.old.id));
            }
        };

        const handleConversationChange = async (payload: any) => {
            console.log('Grid: Conversation change detected', payload);
            try {
                const updatedAgents = await getAgentsWithStats();
                setAgents(updatedAgents);
            } catch (error) {
                console.error("Failed to refresh agents with stats", error);
            }
        };

        const channel = supabase
            .channel('realtime_agent_grid_full')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'agents' },
                handleAgentChange
            )
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'conversations' },
                handleConversationChange
            )
            .subscribe((status, err) => {
                if (status === 'SUBSCRIBED') {
                    setRealtimeError(false);
                } else if (status === 'CHANNEL_ERROR') {
                    console.error('[RealtimeAgentGrid] Channel error — realtime updates unavailable', err);
                    setRealtimeError(true);
                } else if (status === 'TIMED_OUT') {
                    console.error('[RealtimeAgentGrid] Connection timed out — realtime updates unavailable');
                    setRealtimeError(true);
                } else if (status === 'CLOSED') {
                    console.warn('[RealtimeAgentGrid] Channel closed');
                }
            });

        return () => {
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    // 2. Client-side Filtering
    useEffect(() => {
        let result = agents;

        // Search Filter
        if (search) {
            result = result.filter(a => a.name.toLowerCase().includes(search.toLowerCase()));
        }

        // Status Filter
        if (statusFilter) {
            const dbStatus = statusFilter.toLowerCase();
            if (statusFilter === "Running") {
                result = result.filter(a => a.status === 'active');
            } else if (statusFilter === "Paused") {
                result = result.filter(a => a.status === 'inactive');
            } else if (statusFilter === "Draft") {
                result = result.filter(a => (a.status as any) === 'draft' || a.status === 'training');
            } else {
                result = result.filter(a => a.status === dbStatus as any);
            }
        } else {
            result = result.filter(a => (a.status as any) !== 'archived');
        }

        // Type Filter (role)
        if (typeFilter) {
            result = result.filter(a => a.role === typeFilter);
        }

        setFilteredAgents(result);
    }, [agents, search, statusFilter, typeFilter]);


    return (
        <>
            <FilterBar
                onSearchChange={setSearch}
                onStatusChange={setStatusFilter}
                onTypeChange={setTypeFilter}
                statusFilter={statusFilter}
                typeFilter={typeFilter}
                agents={agents}
            />

            {realtimeError && (
                <div className="mb-4 flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-4 py-2 rounded-xl">
                    <span>⚠</span>
                    <span>Realtime updates are currently unavailable. Data shown may be from your last load.</span>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredAgents.length > 0 ? (
                    filteredAgents.map((agent) => (
                        <AgentCard key={agent.id} agent={mapAgentToProp(agent)} />
                    ))
                ) : (
                    <div className="col-span-full flex justify-center py-10">
                        <EmptyStateCard />
                    </div>
                )}
            </div>
        </>
    );
}
