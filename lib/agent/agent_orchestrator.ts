import { openai } from "@/lib/openai";
import { config } from "@/lib/config";
import { logger } from "@/lib/utils/logger";
import { AgentPrompts, AgentPersonas } from "@/config/prompts/agent_prompts";
import { ToolDefinitions, ToolExecutors } from "./ToolRegistry";

export interface AgentRequest {
  query: string;
  role: string;
  rawPageContext?: string;
  onStreamToken?: (token: string) => void;
  conversationHistory?: any[];
}

export class AgentOrchestrator {
  public async execute(request: AgentRequest): Promise<string> {
    const personaName = request.role.charAt(0).toUpperCase() + request.role.slice(1);
    const persona = (AgentPersonas as any)[personaName] || AgentPersonas.Default;
    logger.info("AgentOrchestrator invocation", { role: request.role });
    
    const messages: any[] = [
      { role: "system", content: `${AgentPrompts.SystemInstructions}\n\n${persona}` }
    ];

    if (request.conversationHistory && request.conversationHistory.length > 0) {
      request.conversationHistory.forEach(msg => messages.push({ role: msg.role, content: msg.content }));
    }

    messages.push({ 
      role: "user", 
      content: `User query: "${request.query}"\n\nPage Context available: ${request.rawPageContext ? "Yes" : "No"}\n${request.rawPageContext ? `Raw HTML/Page: ${request.rawPageContext}` : ""}` 
    });

    let keepLooping = true;
    let maxLoops = 5;
    let finalContent = "";

    try {
      while (keepLooping && maxLoops > 0) {
        maxLoops--;
        logger.info("AgentOrchestrator loop execution", { iteration: 5 - maxLoops });
        
        const response = await openai.chat.completions.create({
          model: "gpt-4o",
          messages,
          tools: ToolDefinitions,
          tool_choice: "auto",
          temperature: 0.2
        });
        
        const message = response.choices[0].message;

        if (message.tool_calls && message.tool_calls.length > 0) {
          logger.info("Agent selected tools", { count: message.tool_calls.length });
          messages.push(message);
          
          for (const toolCall of message.tool_calls) {
            const toolName = toolCall.function.name;
            const toolArgs = JSON.parse(toolCall.function.arguments || "{}");
            logger.info("Executing tool", { toolName });
            
            let result = "";
            if (ToolExecutors[toolName]) {
               result = await ToolExecutors[toolName](toolArgs);
            } else {
               logger.warn("Unknown tool called", { toolName });
               result = JSON.stringify({ error: "Unknown tool" });
            }
            
            messages.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: result
            });
          }
        } else {
          keepLooping = false;
          finalContent = message.content || "";
        }
      }

      if (maxLoops <= 0 && keepLooping) {
        logger.warn("AgentOrchestrator reached max loop limit");
        finalContent = "I couldn't find specific pricing on the website. Would you like me to connect you with a representative or check a specific service menu?";
      }

      if (request.onStreamToken && finalContent) {
         const chunks = finalContent.split(" ");
         for (let i = 0; i < chunks.length; i++) {
           request.onStreamToken(chunks[i] + (i === chunks.length - 1 ? "" : " "));
         }
      }

      logger.info("AgentOrchestrator finalized response");
      return finalContent;
    } catch (error) {
      logger.error("Error in AgentOrchestrator context", { error: String(error) });
      throw error;
    }
  }
}
