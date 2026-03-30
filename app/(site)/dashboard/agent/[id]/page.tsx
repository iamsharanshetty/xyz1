import { getAgent as getAgentById, getSingleAgentStats, getAgentConversations } from "@/lib/actions/agents";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { createClient } from "@/lib/supabase/server";
import { AgentRealtimeStats } from "@/components/agents/AgentRealtimeStats";
import { AgentRecentConversations } from "@/components/agents/AgentRecentConversations";
import { AgentPageWithProgress } from "@/components/agents/AgentPageWithProgress";
import { AgentKnowledgeBase } from "@/components/agents/AgentKnowledgeBase";
import { AgentInterface } from "@/components/agents/AgentInterface";
import { AgentSettingsTab } from "@/components/agents/AgentSettingsTab";
import { IntegrationButton } from "@/components/agents/IntegrationButton";
import { YourAgentTabButton } from "@/components/agents/YourAgentTabButton";
import { MissingContextTab } from "@/components/agents/MissingContextTab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { cn } from "@/lib/utils";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}

export default async function AgentDetailsPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { tab } = await searchParams;
  const [agent, stats, conversations] = await Promise.all([
    getAgentById(id) as Promise<any>,
    getSingleAgentStats(id),
    getAgentConversations(id)
  ]);

  if (!agent) {
    return notFound();
  }

  // Fetch profile for plan info
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { getUserProfile } = await import("@/lib/actions/user");
  const profile = user ? await getUserProfile(user.id) : null;
  const isReseller = profile?.plan_tier?.toLowerCase() === 'reseller' || profile?.plan_tier?.toLowerCase() === 'existing';

  return (
    <AgentPageWithProgress agentId={id}>

      <div className="space-y-6 animate-in fade-in duration-200">
        {/* Header / Nav */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {isReseller && (
              <Link href="/dashboard/previous-agents">
                <Button variant="ghost" size="icon" className="rounded-full h-9 w-9">
                  <ArrowLeft className="w-5 h-5" />
                </Button>
              </Link>
            )}
            <div className="flex-1 min-w-0">
              <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2 truncate">
                <span className="truncate">{agent.name}</span>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px] sm:text-xs",
                    agent.status === "active" || agent.status === "running"
                      ? "bg-green-500/10 text-green-600 border-green-500/20"
                      : "bg-gray-100 text-gray-500"
                  )}
                >
                  {agent.status}
                </Badge>
              </h1>
            </div>
          </div>
          <div className="flex gap-2 self-end sm:self-auto">
            <IntegrationButton agent={agent} />
          </div>
        </div>

        {/* Custom tab bar — "Your Agent" navigates away, others are real tabs */}
        <Tabs defaultValue={tab || "settings"} className="space-y-6">
          <div className="w-full overflow-x-auto pb-1 scrollbar-hide">
            <TabsList className="flex w-max sm:grid sm:w-full sm:grid-cols-5 sm:max-w-[800px] min-w-full bg-muted/30">
              {/* "Your Agent" — navigates to the full-screen preview page */}
              <YourAgentTabButton agentId={id} />

              <TabsTrigger value="settings" className="px-6 md:px-8">Settings</TabsTrigger>
              <TabsTrigger value="knowledge-base" className="px-6 md:px-8">Knowledge Base</TabsTrigger>
              <TabsTrigger value="interface" className="px-6 md:px-8">Interface</TabsTrigger>
              <TabsTrigger value="missing-context" className="px-6 md:px-8">Missing Context</TabsTrigger>
            </TabsList>
          </div>

          {/* Settings tab (default) */}
          <TabsContent value="settings" className="space-y-6 focus-visible:outline-none">
            <AgentRealtimeStats agentId={id} initialStats={stats} />
            <AgentSettingsTab agent={agent} />
            <AgentRecentConversations agentId={id} initialConversations={conversations as any[]} />
          </TabsContent>

          {/* Knowledge Base tab */}
          <TabsContent value="knowledge-base" className="space-y-6 focus-visible:outline-none">
            <AgentKnowledgeBase agent={agent} />
          </TabsContent>

          <TabsContent value="interface" className="space-y-6 focus-visible:outline-none">
            <AgentInterface agent={agent} />
          </TabsContent>

          <TabsContent value="missing-context" className="space-y-6 focus-visible:outline-none">
            <MissingContextTab agentId={id} />
          </TabsContent>
        </Tabs>
      </div>
    </AgentPageWithProgress>
  );
}
