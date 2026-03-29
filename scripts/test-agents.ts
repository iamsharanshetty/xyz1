import { getAgents } from "./lib/actions/agents";

async function run() {
    console.log("Fetching agents...");
    const agents = await getAgents();
    console.log("Agents returned:", agents);
}

run().catch(console.error);
