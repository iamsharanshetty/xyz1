import { getAgent as getAgentById, getSingleAgentStats, getAgentConversations } from "@/lib/actions/agents";
import { AgentTestWrapper } from "@/components/agents/AgentTestWrapper";
import { ArrowLeft, Bot, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DeleteAgentButton } from "@/components/agents/DeleteAgentButton";
import { AgentRealtimeStats } from "@/components/agents/AgentRealtimeStats";
import { AgentRecentConversations } from "@/components/agents/AgentRecentConversations";
import { AgentPageWithProgress } from "@/components/agents/AgentPageWithProgress";
import { AgentKnowledgeBase } from "@/components/agents/AgentKnowledgeBase";
import { AgentInterface } from "@/components/agents/AgentInterface";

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

  // Safely access settings
  const settings = agent.settings || {};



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
              <Badge variant="outline" className={agent.status === 'active' || agent.status === 'running' ? "bg-green-500/10 text-green-600 border-green-500/20" : "bg-gray-100 text-gray-500"}>
                {agent.status}
              </Badge>
            </h1>
          </div>
          <div className="flex gap-2">
            <AgentTestWrapper agent={agent} />
          </div>
        </div>

        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3 max-w-[600px]">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="knowledge-base">Knowledge Base</TabsTrigger>
            <TabsTrigger value="interface">Interface</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6 focus-visible:outline-none">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Main Info */}
              <div className="md:col-span-2 space-y-6">
                <Card className="glass-card rounded-2xl overflow-hidden">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Bot className="w-5 h-5 text-blue-500" /> Configuration
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Role</label>
                      <p className="text-base font-medium">{agent.role}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Description</label>
                      <p className="text-sm text-foreground/80 leading-relaxed">
                        {settings.description || "No description provided."}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-muted-foreground">Source URL</label>
                      <p className="text-sm text-blue-600 hover:underline cursor-pointer">
                        {settings.url || "N/A"}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <AgentRecentConversations agentId={id} initialConversations={conversations as any[]} />
              </div>

              {/* Stats / Quick Actions */}
              <div className="space-y-6">
                <AgentRealtimeStats agentId={id} initialStats={stats} />

                <Card className="rounded-2xl border-red-100/50 dark:border-red-900/20 bg-red-50/10 dark:bg-red-950/5">
                  <CardHeader>
                    <CardTitle className="text-lg text-red-600 dark:text-red-400 flex items-center gap-2">
                      <Trash2 className="w-5 h-5" /> Danger Zone
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <DeleteAgentButton agentId={agent.id} agentName={agent.name} />
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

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
