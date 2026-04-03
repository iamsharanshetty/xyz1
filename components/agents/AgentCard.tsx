"use client";

import {
  MoreHorizontal,
  Play,
  Pause,
  ChevronRight,
  Copy,
  Archive,
  Trash2,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/DropdownMenu";
import { useState } from "react";
import { duplicateAgent, archiveAgent, deleteAgent, updateAgentStatus } from "@/lib/actions/agents";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";

export interface AgentProps {
  id: string;
  name: string;
  type: string;
  status: string;
  description: string;
  website: string;
  conversations: string;
  lastActive: string;
  tags: string[];
  logoUrl?: string;
}

export function AgentCard({ agent }: { agent: AgentProps }) {
  const statusLower = agent.status.toLowerCase();
  const isRunning = statusLower === "running" || statusLower === "active";

  const [isLoading, setIsLoading] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  // We can rely on realtime / page refresh from actions, so simple state is enough for confirmation
  const _router = useRouter();

  const handleDuplicate = async () => {
    setIsLoading(true);
    await duplicateAgent(agent.id);
    setIsLoading(false);
  };

  const handleArchive = async () => {
    setIsLoading(true);
    await archiveAgent(agent.id);
    setIsLoading(false);
  };

  const handleDelete = async () => {
    setIsLoading(true);
    await deleteAgent(agent.id);
    setIsLoading(false);
    setIsDeleteModalOpen(false);
  };

  const toggleStatus = async () => {
    setIsLoading(true);
    const newStatus = isRunning ? "inactive" : "active"; // ✅ FIXED: Map to DB allowed values
    await updateAgentStatus(agent.id, newStatus);
    setIsLoading(false);
  };

  // Determine status badge color
  const getStatusColor = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'running' || s === 'active') return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
    if (s === 'paused') return "bg-amber-500/10 text-amber-600 border-amber-500/20";
    if (s === 'archived') return "bg-gray-500/10 text-gray-600 border-gray-500/20";
    return "bg-secondary text-muted-foreground border-border";
  };

  const statusLabel = agent.status.charAt(0).toUpperCase() + agent.status.slice(1);

  return (
    <>
      <Card className="rounded-xl border border-border/50 shadow-sm hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 bg-card group">
        <CardContent className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              {agent.logoUrl ? (
                <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-border/50 bg-white p-1 flex items-center justify-center">
                  <img src={agent.logoUrl} alt={agent.name} className="w-full h-full object-contain" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary/10 to-violet-600/10 flex items-center justify-center text-primary font-bold text-lg shrink-0">
                  {agent.name.substring(0, 1)}
                </div>
              )}
              <div className="space-y-1 min-w-0">
                <h3 className="font-bold text-foreground text-lg leading-tight truncate" title={agent.name}>{agent.name}</h3>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium shrink-0">AI Assistant</span>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0",
                      getStatusColor(agent.status)
                    )}
                  >
                    {statusLabel}
                  </span>
                </div>
              </div>
            </div>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 rounded-full hover:bg-secondary text-muted-foreground transition-colors"
                  disabled={isLoading}
                >
                  <MoreHorizontal className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[160px] border-border/50 shadow-xl bg-card/80 backdrop-blur-xl">
                <DropdownMenuItem onClick={handleDuplicate} className="gap-2 text-xs font-medium cursor-pointer">
                  <Copy className="h-3.5 w-3.5" /> Duplicate Agent
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleArchive} className="gap-2 text-xs font-medium cursor-pointer">
                  <Archive className="h-3.5 w-3.5" /> Archive Agent
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-border/40" />
                <DropdownMenuItem onClick={() => setIsDeleteModalOpen(true)} className="gap-2 text-xs font-medium text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer">
                  <Trash2 className="h-3.5 w-3.5" /> Delete Agent
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Description */}
          <p className="text-sm text-muted-foreground mb-5 leading-relaxed min-h-[40px] line-clamp-2">
            {agent.description}
          </p>

          {/* Tags */}
          <div className="flex flex-wrap gap-2 mb-6">
            {agent.tags.map((tag) => (
              <span
                key={tag}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-medium border",
                  tag === agent.type
                    ? "bg-primary/10 dark:bg-primary/20 text-primary dark:text-primary border-primary/20 dark:border-primary/30"
                    : "bg-secondary/50 text-muted-foreground border-border"
                )}
              >
                {tag}
              </span>
            ))}
          </div>

          {/* Stats */}
          {/* ... stats code ... */}
          <div className="grid grid-cols-2 gap-4 mb-6 pt-4 border-t border-border/50">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground font-medium">Conversations</p>
              <p className="text-sm font-bold text-foreground">{agent.conversations}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground font-medium">Last Active</p>
              <div className="flex items-center gap-1.5">
                <span className={cn("h-1.5 w-1.5 rounded-full animate-pulse", isRunning ? "bg-emerald-500" : "bg-slate-400")} />
                <p className="text-sm font-bold text-foreground" suppressHydrationWarning>{agent.lastActive}</p>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={toggleStatus}
              disabled={isLoading}
              className={cn(
                "flex-1 font-semibold text-xs transition-all",
                isRunning
                  ? "bg-secondary text-foreground hover:bg-secondary/80 border border-border"
                  : "bg-primary text-white hover:bg-primary/90 shadow-md shadow-primary/20"
              )}
            >
              {isRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5 mr-2" /> Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 mr-2" /> Resume
                </>
              )}
            </Button>
            <Link href={`/dashboard/agent/${agent.id}`} className="flex-1">
              <Button variant="outline" size="sm" className="w-full text-xs font-semibold border-border/50 hover:bg-secondary/50">
                Details <ChevronRight className="w-3.5 h-3.5 ml-1 opacity-50" />
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title=""
        className="sm:max-w-md glass-card border border-white/10 shadow-2xl rounded-3xl"
      >
        <div className="p-8 space-y-8">
          {/* Icon + Heading */}
          <div className="flex flex-col items-center text-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center shadow-inner">
              <Trash2 className="w-8 h-8 text-red-500" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-foreground tracking-tight">Delete Agent?</h3>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-[300px] mx-auto">
                Are you sure you want to delete <strong className="text-foreground italic">"{agent.name}"</strong>? This action is permanent and cannot be undone.
              </p>
            </div>
          </div>

          {/* Warning callout */}
          <div className="flex items-start gap-3 rounded-2xl bg-red-500/5 border border-red-500/10 px-5 py-4">
            <AlertTriangle className="w-5 h-5 text-red-500/80 shrink-0 mt-0.5" />
            <p className="text-xs text-red-400/90 font-medium leading-relaxed">
              This action is <span className="text-red-500 font-bold underline underline-offset-4">irreversible</span>. All conversations and analytics will be permanently removed.
            </p>
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => setIsDeleteModalOpen(false)}
              className="flex-1 h-12 rounded-xl border-border/50 hover:bg-accent/50 transition-all font-semibold"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isLoading}
              className="flex-1 h-12 rounded-xl bg-red-600 hover:bg-red-700 text-white border-none shadow-lg shadow-red-900/40 gap-2 font-bold transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  Confirm Delete
                </>
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
