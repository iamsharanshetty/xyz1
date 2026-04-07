import { openai } from "@/lib/openai";
import { logger } from "@/lib/utils/logger";
import { AgentPrompts, AgentPersonas } from "@/config/prompts/agent_prompts";
import { ToolDefinitions, buildToolExecutors } from "./ToolRegistry";

export interface AgentRequest {
  query: string;
  role: string;
  rawPageContext?: string;
  onStreamToken?: (token: string) => void;
  conversationHistory?: any[];
  // Agent-specific settings from the dashboard
  persona?: string;
  tone?: string;
  customInstructions?: string;
  availableActions?: { buttons: any[]; images: any[] };
  // Appointment booking feature flags
  appointmentEnabled?: boolean;
  appointmentServiceName?: string;
  calendarUrl?: string;
  hasExternalBookingPage?: boolean;
}

export class AgentOrchestrator {
  private static readonly MAX_TOOL_LOOPS = 5;
  private static readonly MODEL = "gpt-4o";

  public async execute(request: AgentRequest): Promise<string> {
    const personaName = request.role.charAt(0).toUpperCase() + request.role.slice(1);
    const fallbackPersona = (AgentPersonas as any)[personaName] || AgentPersonas.Default;
    logger.info("AgentOrchestrator invocation", { role: request.role });

    // Build context-aware tool executors with the pre-fetched page context
    const pageContext = request.rawPageContext || "";
    const toolExecutors = buildToolExecutors(pageContext);

    // Build the persona block — prefer dashboard-configured values, fall back to hardcoded
    let personaBlock = "";
    if (request.persona && request.persona.trim().length > 0) {
      personaBlock += `PERSONA: ${request.persona.trim()}\n`;
    } else {
      personaBlock += `PERSONA: ${fallbackPersona}\n`;
    }
    if (request.tone && request.tone.trim().length > 0) {
      personaBlock += `TONE: Respond in a ${request.tone.trim()} manner.\n`;
    }
    if (request.customInstructions && request.customInstructions.trim().length > 0) {
      personaBlock += `ADDITIONAL INSTRUCTIONS: ${request.customInstructions.trim()}\n`;
    }

    // ── Appointment booking instructions (must match langchainService guardrails) ──
    let bookingBlock = "";
    if (request.appointmentEnabled || request.calendarUrl) {
      const service = request.appointmentServiceName || 'appointment';
      if (request.calendarUrl) {
        bookingBlock = `\nAPPOINTMENT BOOKING: You can help users book a ${service} directly in this chat. Our integrated calendar widget is available. ONLY when a user EXPLICITLY asks to book, schedule, or arrange a meeting, consultation, or call, you should respond naturally and include ONE of these EXACT trigger phrases so the calendar widget appears automatically: "pick a time below", or "book your slot". Keep your message short and warm. Do NOT offer the widget unless they ask for it. Do NOT mention forms.\n`;
      } else if (request.hasExternalBookingPage) {
        bookingBlock = `\nAPPOINTMENT BOOKING: This business has its own booking page. ONLY when a user EXPLICITLY wants to book a ${service}, tell them you can redirect them to the booking page and to click the button that will appear below. You MUST include this EXACT trigger phrase: "click the button below to get started". Do NOT mention filling out a form or entering details in chat. Do NOT offer the button unless they ask for it.\n`;
      } else {
        bookingBlock = `\nAPPOINTMENT BOOKING ENABLED: You can help users book a ${service} directly in this chat. ONLY when a user EXPLICITLY asks to book, schedule, or arrange a meeting, consultation, or call, you should respond naturally and include ONE of these EXACT trigger phrases so the booking form appears automatically: "fill out the booking form", "please fill in your details below", or "pull up the booking form". Do NOT offer the form unless they ask for it. Keep your message short and warm. Do NOT list fields or ask for details yourself — the form will collect them.\n`;
      }

      bookingBlock += `\nCRITICAL BOOKING RULES:\n- NEVER include booking trigger phrases in greeting responses or when the user has NOT asked to book.\n- When a user says "hi", "hello", "hey", or any greeting, respond with a friendly greeting and ask how you can help. Do NOT mention booking forms, scheduling, or include any booking trigger phrases.\n- Only use trigger phrases when the user has CLEARLY and EXPLICITLY expressed intent to book/schedule (e.g. "I want to book", "Can I schedule", "I'd like to make an appointment").\n- Mentioning "booking" or "appointment" casually in your response (e.g. "feel free to ask about booking") is acceptable, but NEVER use the exact trigger phrases listed above unless the user asked to book.\n`;
    }

    // Construct the message chain
    const messages: any[] = [
      { role: "system", content: `${AgentPrompts.SystemInstructions}\n\n${personaBlock}${bookingBlock}` }
    ];

    // Append conversation history
    if (request.conversationHistory && request.conversationHistory.length > 0) {
      for (const msg of request.conversationHistory) {
        messages.push({ role: msg.role, content: msg.content });
      }
    }

    // Build user message — include page context as reference data,
    // clearly labeled so the LLM can answer directly from it when possible
    let userContent = `User question: "${request.query}"`;
    if (pageContext && pageContext.trim().length > 20) {
      userContent += `\n\n--- RETRIEVED WEBSITE DATA (use this to answer if possible) ---\n${pageContext.substring(0, 8000)}`;
    } else {
      userContent += `\n\nNo website data was retrieved for this query. Use your tools to look up information.`;
    }
    messages.push({ role: "user", content: userContent });

    let keepLooping = true;
    let loopsRemaining = AgentOrchestrator.MAX_TOOL_LOOPS;
    let finalContent = "";

    try {
      while (keepLooping && loopsRemaining > 0) {
        loopsRemaining--;
        const iteration = AgentOrchestrator.MAX_TOOL_LOOPS - loopsRemaining;
        logger.info("AgentOrchestrator loop", { iteration });

        const response = await openai.chat.completions.create({
          model: AgentOrchestrator.MODEL,
          messages,
          tools: ToolDefinitions,
          tool_choice: "auto",
          temperature: 0.2
        });

        const message = response.choices[0].message;

        if (message.tool_calls && message.tool_calls.length > 0) {
          logger.info("Agent selected tools", {
            count: message.tool_calls.length,
            tools: message.tool_calls.map(tc => tc.function.name)
          });
          messages.push(message);

          for (const toolCall of message.tool_calls) {
            const toolName = toolCall.function.name;
            let toolArgs: any = {};
            try {
              toolArgs = JSON.parse(toolCall.function.arguments || "{}");
            } catch {
              logger.warn("Failed to parse tool arguments", { toolName });
            }

            logger.info("Executing tool", { toolName, iteration });

            let result: string;
            if (toolExecutors[toolName]) {
              result = await toolExecutors[toolName](toolArgs);
            } else {
              logger.warn("Unknown tool called", { toolName });
              result = JSON.stringify({ error: "Unknown tool" });
            }

            // Log the result status for debugging
            const parsed = JSON.parse(result);
            logger.info("Tool result", {
              toolName,
              isEmpty: parsed?.data === "EMPTY_RESULT",
              dataLength: typeof parsed?.data === "string" ? parsed.data.length : 0
            });

            messages.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: result
            });
          }
        } else {
          // LLM produced a final text response
          keepLooping = false;
          finalContent = message.content || "";
        }
      }

      // Safety fallback if loop exhausted
      if (loopsRemaining <= 0 && keepLooping) {
        logger.warn("AgentOrchestrator reached max loop limit");
        finalContent = "I'm having trouble retrieving the details you requested right now. Would you like me to connect you with a representative instead?";
      }

      // Stream tokens to the client
      if (request.onStreamToken && finalContent) {
        const words = finalContent.split(" ");
        for (let i = 0; i < words.length; i++) {
          request.onStreamToken(words[i] + (i === words.length - 1 ? "" : " "));
        }
      }

      logger.info("AgentOrchestrator finalized", {
        responseLength: finalContent.length,
        loopsUsed: AgentOrchestrator.MAX_TOOL_LOOPS - loopsRemaining
      });
      return finalContent;
    } catch (error) {
      logger.error("AgentOrchestrator error", { error: String(error) });
      throw error;
    }
  }
}
