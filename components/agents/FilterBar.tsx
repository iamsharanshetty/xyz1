"use client";

import { Search, ChevronDown, Filter } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/Select";

interface FilterBarProps {
    onSearchChange?: (value: string) => void;
    onStatusChange?: (value: string) => void;
    onTypeChange?: (value: string) => void;
    statusFilter?: string;
    typeFilter?: string;
    agents?: any[];
}

export function FilterBar({
    onSearchChange,
    onStatusChange,
    onTypeChange,
    statusFilter,
    typeFilter,
    agents = []
}: FilterBarProps) {
    const activeAgents = agents.filter(a => a.status !== 'archived').length;

    // 1. Dynamic Status Counts (Aligned with RealtimeAgentGrid logic)
    const activeCount = agents.filter(a => a.status === 'active' || a.status === 'running').length;
    const pausedCount = agents.filter(a => a.status === 'paused' || a.status === 'inactive').length;
    const draftCount = agents.filter(a => a.status === 'draft' || a.status === 'training').length;
    const archivedCount = agents.filter(a => a.status === 'archived').length;

    // 2. Dynamic Types (Roles) - Extract all unique roles from agents
    const uniqueRoles = Array.from(new Set(agents
        .map(a => a.role)
        .filter(Boolean)
    )).sort();

    const getRoleCount = (role: string) => agents.filter(a => a.role === role).length;

    return (
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between mb-8">
            {/* Search Bar */}
            <div className="relative w-full md:w-[400px]">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                    type="text"
                    placeholder="Search agents by name..."
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/50 transition-all"
                    onChange={(e) => onSearchChange?.(e.target.value)}
                />
            </div>

            {/* Filters */}
            <div className="flex items-center gap-3 w-full md:w-auto">
                <Select
                    value={statusFilter || "all"}
                    onValueChange={(val) => onStatusChange?.(val === "all" ? "" : val)}
                >
                    <SelectTrigger className="h-10 min-w-[160px] w-auto px-4 bg-card border-border/50 text-[10px] font-bold text-muted-foreground hover:bg-secondary hover:text-foreground uppercase tracking-widest rounded-xl transition-all whitespace-nowrap shadow-sm">
                        <div className="flex items-center gap-2">
                            <Filter className="h-3 w-3" />
                            <SelectValue placeholder="STATUS" />
                        </div>
                    </SelectTrigger>
                    <SelectContent align="end" className="rounded-xl border-border/60">
                        <SelectItem value="all">All Statuses ({activeAgents})</SelectItem>
                        <SelectItem value="Running">Running ({activeCount})</SelectItem>
                        <SelectItem value="Paused">Paused ({pausedCount})</SelectItem>
                        <SelectItem value="Draft">Draft ({draftCount})</SelectItem>
                        <SelectItem value="Archived">Archived ({archivedCount})</SelectItem>
                    </SelectContent>
                </Select>

                <Select
                    value={typeFilter || "all"}
                    onValueChange={(val) => onTypeChange?.(val === "all" ? "" : val)}
                >
                    <SelectTrigger className="h-10 min-w-[160px] w-auto px-4 bg-card border-border/50 text-[10px] font-bold text-muted-foreground hover:bg-secondary hover:text-foreground uppercase tracking-widest rounded-xl transition-all whitespace-nowrap shadow-sm">
                        <div className="flex items-center gap-2">
                            <Filter className="h-3 w-3" />
                            <SelectValue placeholder="TYPE" />
                        </div>
                    </SelectTrigger>
                    <SelectContent align="end" className="rounded-xl border-border/60">
                        <SelectItem value="all">All Types ({activeAgents})</SelectItem>
                        {uniqueRoles.map(role => (
                            <SelectItem key={role} value={role}>
                                <span className="capitalize">{role}</span> ({getRoleCount(role)})
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
        </div>
    );
}
