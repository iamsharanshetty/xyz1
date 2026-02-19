import { getAgent as getAgentById, getSingleAgentStats, getAgentConversations } from "@/lib/actions/agents";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { AgentRealtimeStats } from "@/components/agents/AgentRealtimeStats";
import { AgentRecentConversations } from "@/components/agents/AgentRecentConversations";
import { AgentPageWithProgress } from "@/components/agents/AgentPageWithProgress";
import { AgentKnowledgeBase } from "@/components/agents/AgentKnowledgeBase";
import { AgentInterface } from "@/components/agents/AgentInterface";
import { AgentSettingsTab } from "@/components/agents/AgentSettingsTab";
import { IntegrationButton } from "@/components/agents/IntegrationButton";
import { YourAgentTabButton } from "@/components/agents/YourAgentTabButton";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AgentDetailsPage({ params }: PageProps) {
  const { id } = await params;
  const agent = await getAgentById(id) as any;
  const stats = await getSingleAgentStats(id);
  const conversations = await getAgentConversations(id);

  if (!agent) {
    return notFound();
  }

  return (
    <AgentPageWithProgress agentId={id}>

      <div className="space-y-6 animate-in fade-in duration-500">
        {/* Header / Nav */}
        <div className="flex items-center gap-4">
          <Link href="/dashboard/previous-agents">
            <Button variant="ghost" size="icon" className="rounded-full">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div className="flex-1">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              {agent.name}
              <Badge
                variant="outline"
                className={
                  agent.status === "active" || agent.status === "running"
                    ? "bg-green-500/10 text-green-600 border-green-500/20"
                    : "bg-gray-100 text-gray-500"
                }
              >
                {agent.status}
              </Badge>
            </h1>
          </div>
          <div className="flex gap-2">
            <IntegrationButton agent={agent} />
          </div>
        </div>

        {/* Custom tab bar — "Your Agent" navigates away, others are real tabs */}
        <Tabs defaultValue="settings" className="space-y-6">
          <TabsList className="grid w-full grid-cols-4 max-w-[650px]">
            {/* "Your Agent" — navigates to the full-screen preview page */}
            <YourAgentTabButton agentId={id} />

            <TabsTrigger value="settings">Settings</TabsTrigger>
            <TabsTrigger value="knowledge-base">Knowledge Base</TabsTrigger>
            <TabsTrigger value="interface">Interface</TabsTrigger>
          </TabsList>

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
        </Tabs>
      </div>
    </AgentPageWithProgress>
  );
}
