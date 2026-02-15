"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { Bot, Plus, ArrowRight, MoreHorizontal, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/Table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/Avatar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";

// Define strict types for Agent
interface Agent {
    id: string;
    name: string;
    role: string;
    status: string;
    user_id: string;
    // ... other fields
}

export default function RealtimeAgentList({ initialAgents }: { initialAgents: Agent[] }) {
    const [agents, setAgents] = useState<Agent[]>(initialAgents);
    const supabase = createClient();

    useEffect(() => {
        // ... (keep existing subscription logic) ...
        console.log('[RealtimeAgentList] Initializing with', initialAgents.length, 'agents');
        const channel = supabase
            .channel('realtime_agents')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'agents' },
                async (payload) => {
                    // ... (keep existing reload logic) ...
                    try {
                        const { getAgents } = await import("@/lib/actions/agents");
                        const updatedAgents = await getAgents();
                        setAgents(updatedAgents as any[]);
                    } catch (error) {
                        console.error("[RealtimeAgentList] Failed to refresh agent list:", error);
                    }
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    const hasAgents = agents.length > 0;

    return (
        <Card className="rounded-3xl border border-border/50 dark:border-white/5 shadow-sm dark:shadow-none bg-white/50 dark:bg-black/20 backdrop-blur-sm overflow-hidden">
            <div className="p-6 border-b border-border/10 flex items-center justify-between">
                <div>
                    <h3 className="font-bold text-lg text-foreground tracking-tight">Deployed Agents</h3>
                    <p className="text-sm text-muted-foreground font-medium">Manage your active AI representatives</p>
                </div>
            </div>

            <div className="p-0">
                {!hasAgents ? (
                    <div className="p-10 text-left">
                        <h3 className="text-lg font-bold text-foreground mb-2">No agents yet</h3>
                        <p className="text-muted-foreground text-sm max-w-sm mb-6 leading-relaxed">
                            Create your first AI agent to start engaging with your visitors automatically 24/7.
                        </p>
                        <Link href="/dashboard/create">
                            <Button className="h-10 rounded-xl px-6 font-semibold shadow-lg shadow-blue-500/20 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white border-none transition-all transform hover:-translate-y-0.5">
                                <Plus className="w-4 h-4 mr-2" />
                                Create Your First Agent
                            </Button>
                        </Link>
                    </div>
                ) : (
                    <div className="overflow-hidden">
                        <Table>
                            <TableHeader className="bg-secondary/20">
                                <TableRow className="hover:bg-transparent border-border/10">
                                    <TableHead className="pl-6 h-12 text-xs font-semibold text-muted-foreground uppercase tracking-wider w-[40%]">Agent Name</TableHead>
                                    <TableHead className="h-12 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</TableHead>
                                    <TableHead className="h-12 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Role</TableHead>
                                    <TableHead className="pr-6 h-12 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {agents.map((agent) => (
                                    <TableRow key={agent.id} className="hover:bg-secondary/30 border-border/10 transition-colors group">
                                        <TableCell className="pl-6 py-4">
                                            <div className="flex items-center gap-4">
                                                <Avatar className="h-10 w-10 rounded-xl border border-border/20 shadow-sm">
                                                    <AvatarFallback className="rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-bold text-xs">
                                                        {agent.name.substring(0, 2).toUpperCase()}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div className="flex flex-col">
                                                    <span className="font-semibold text-sm text-foreground">{agent.name}</span>
                                                    <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">ID: {agent.id.substring(0, 6)}...</span>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="py-4">
                                            <Badge status={agent.status} />
                                        </TableCell>
                                        <TableCell className="py-4">
                                            <div className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                                                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500/50"></div>
                                                <span className="capitalize">{agent.role}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="pr-6 py-4 text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/50">
                                                        <MoreHorizontal className="w-4 h-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" className="w-[160px] rounded-xl shadow-lg border-border/50 backdrop-blur-md bg-popover/95">
                                                    <Link href={`/dashboard/agent/${agent.id}`}>
                                                        <DropdownMenuItem className="cursor-pointer gap-2 rounded-lg p-2.5 font-medium">
                                                            <Settings className="w-4 h-4" />
                                                            Manage
                                                        </DropdownMenuItem>
                                                    </Link>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </div>
        </Card>
    );
}

function Badge({ status }: { status: string }) {
    const isRunning = status === 'active';
    return (
        <div className={cn("inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors",
            isRunning
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                : "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20"
        )}>
            {isRunning ? (
                <>
                    <span className="relative flex h-2 w-2 mr-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    Active
                </>
            ) : (
                <>
                    <div className="w-1.5 h-1.5 rounded-full mr-2 bg-slate-500" />
                    Paused
                </>
            )}
        </div>
    )
}
