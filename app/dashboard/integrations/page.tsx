
import { getAgents } from '@/lib/actions/agents';
import IntegrationsClient from "@/components/integrations/IntegrationsClient";

export const dynamic = 'force-dynamic';

export default async function IntegrationsPage() {
    const agents = await getAgents();
    return <IntegrationsClient initialAgents={agents as any[]} />;
}
