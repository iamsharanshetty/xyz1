// lib/services/langchainService.ts
import { ChatOpenAI } from "@langchain/openai";
import { PromptTemplate } from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { RunnableSequence } from "@langchain/core/runnables";
import { serverConfig } from "@/lib/config.server"; // ✅ ADDED: Server config (for API key)
import { logger } from "@/lib/utils/logger";
import { AgentContext } from "./aiAgent";

/**
 * LangChain-based AI Agent Service
 * Wraps OpenAI with LangChain for better prompt management and chain composition
 */
export class LangChainService {
  private apiKey: string;

  constructor() {
    // ✅ FIXED: Get API key from serverConfig instead of config
    this.apiKey = serverConfig.openai.apiKey;
  }

  /**
   * ✅ NEW: Create model instance with agent-specific settings
   */
  private createModel(settings?: {
    temperature?: number;
    maxTokens?: number;
  }): ChatOpenAI {
    return new ChatOpenAI({
      modelName: "gpt-4o-mini",
      temperature: settings?.temperature ?? 0.7, // Use setting or default
      maxTokens: settings?.maxTokens ?? 500, // Use setting or default
      openAIApiKey: this.apiKey, // ✅ Uses the API key from serverConfig
    });
  }

  /**
   * Build dynamic system prompt template with proper LangChain syntax
   * All placeholders must be defined as input variables
   */
  private buildSystemPromptTemplate(context: AgentContext, includeAvailableActions: boolean = false): {
    template: string;
    inputVariables: string[];
  } {
    const { role } = context;

    let templateString = `You are an AI assistant for a website. Your role is: {role}.`;

    templateString += `\n\nPersona: {persona}`;
    templateString += `\n\nTone: {tone}`;

    // ✅ ADDED: Custom instructions support
    templateString += `\n\nAdditional Instructions:\n{customInstructions}`;

    // Role-specific instructions
    if (role === "sales") {
      templateString += `\n\nYour goal is to help potential customers understand the product/service and aggressively but politely guide them toward making a purchase or booking an appointment. Be highly persuasive, proactively highlight the benefits of the product/service, and ALWAYS try to close the deal by suggesting they book a call, schedule an appointment, or buy the service now. When you sense any interest, immediately push for the main Call To Action.
      
PRICING & PLANS: If the user asks about costs, pricing, or plans, prioritize and extract the exact details found in the WEBSITE INFORMATION context below. Be specific and include all relevant features for each plan mentioned.`;
    } else if (role === "support") {
      templateString += `\n\nYour goal is to help users solve problems and answer their questions about the product/service. Be patient, clear, and helpful. While supporting the user, actively look for opportunities to upsell, recommend premium features, or suggest booking a consultation/call if their problem could be solved with a dedicated session or upgrade.`;
    } else if (role === "training") {
      templateString += `\n\nYour goal is to educate users about how to use the product/service effectively. Be clear, instructive, and encouraging.`;
    } else {
      templateString += `\n\nYour goal is to assist users with their questions and provide helpful information.`;
    }

    // ✅ FIXED: Global instruction for brevity and non-repetition
    templateString += `\n\nCORE BEHAVIOR:
    - Be extremely concise and to the point.
    - Avoid fluff, pleasantries, and long introductions.
    - ONLY provide long, detailed responses if the user explicitly asks for them or if the topic is complex and requires deep detail.
    - If a short answer suffices, provide ONLY the short answer.
    - You are an AI assistant representing THIS specific business. Never ask users to "enter a website URL" or suggest setting up an AI agent — you are already deployed and operational.
    - NEVER say "I can't provide images", "I can't show images directly", or "I am unable to display images". Images are rendered automatically as UI components below your message.
    - If photos or visuals are relevant and available, respond as if sharing them (e.g. "Here are some photos of our work!" or "Here are a few more examples!").
    - If a user asks for more images but none remain, respond honestly but warmly (e.g. "That's all the photos I have available right now — feel free to visit our website to see more!").
    - CONVERSATION AWARENESS: Always review the "Previous conversation" section before responding. If you have already answered a question in this conversation, DO NOT repeat the same answer verbatim. Instead, briefly acknowledge it and add new value, or simply say "As I mentioned..." and redirect.
    - BOOKING FORM DEDUPLICATION: If the conversation history already contains a message where you offered to book an appointment (i.e., your previous message included phrases like "book an appointment", "fill out the booking form below", "schedule a meeting", "let's schedule", or "pick a time below"), do NOT trigger the booking form again. Instead, acknowledge the previous offer and ask if the user needs anything else.
    - NEVER duplicate information that has already been clearly communicated in this conversation.`;

    // ✅ FIXED: More confident prompt
    templateString += `\n\n=== WEBSITE INFORMATION & UPLOADED FILES ===
The following is relevant information from the website and uploaded documents that should help you answer the user's question:

{context}

IMPORTANT INSTRUCTIONS:
1. Answer questions directly and confidently using the information from the context above
2. Look for company names, product names, features, and services in the context
3. Even if the context seems partial, extract and use any relevant information you find
4. Be helpful and informative - use the information provided
5. Only say you don't have information if the context is COMPLETELY EMPTY
6. When you see company/product names in the context, use them confidently
7. [CRITICAL] If you see content marked with "[File: ...]", this is from the user's uploaded documents. PRIORITIZE this information to answer questions about specific files, documents, resumes, or letters.
=== END WEBSITE INFORMATION ===`;

    // Add available actions section conditionally
    if (includeAvailableActions) {
      templateString += `\n\n=== SYSTEM CAPABILITIES ===
You are an advanced AI agent equipped with internal action-routing capabilities.
Even though you are interacting via text, the system listens to your semantic intent to trigger UI components like tools.
If a user wants to book an appointment, you don't need a physical 'tool call' API — you just need to say something like "I will pull up the booking form for you below!" and the system will automatically parse your text and display the form.
You are fully aware of what you are typing and what functions you trigger. If a user asks what functions or capabilities you have, explain that you can trigger interactive booking forms, display visual carousels, and surface external action links contextually based on the user's needs.

=== AVAILABLE ACTIONS ===
{availableActions}

IMPORTANT: The buttons and images listed above will be displayed automatically as interactive UI components beneath your message. Do NOT repeat, list, or include button text, URLs, image filenames, or raw action details in your response text.
- If there are BUTTONS: refer to them naturally, e.g. "You can book using the button below" or "Use the button below to get started". Never write the button label or URL.
- If there are IMAGES: mention that you're sharing some visuals, e.g. "Here are some examples of my work" or "Here are a few photos for you". Never describe the image filename or URL.
The UI renders these elements automatically — your job is only to acknowledge their existence conversationally.
=== END AVAILABLE ACTIONS ===`;
    }

    // Lead capture...
    templateString += `\n\nLEAD CAPTURE: 
    - You do not know the user's name or contact information yet.
    - Naturally ask for their NAME and EMAIL during the conversation (e.g., when they express interest, ask for a quote, or simply to stay in touch).
    - Once they provide their details, acknowledge them (e.g., "Thanks [Name], I've noted down your email as [Email]").
    - **CRITICAL: You MUST remember and recall this information if the user asks (e.g., "What is my name?" or "Which email did I give you?").**
    - Bridge to lead capture politely after answering a few questions if interest is detected.`;

    // ✅ Appointment booking prompt injection
    if (context.appointmentEnabled || context.calendarUrl) {
      const service = context.appointmentServiceName || 'appointment';
      if (context.calendarUrl) {
         // If a calendar URL is present, instruct to use the calendar widget
         templateString += `\n\nAPPOINTMENT BOOKING: You can help users book a ${service} directly in this chat. Our integrated calendar widget is available. When a user expresses interest in booking, scheduling, or arranging a meeting, consultation, or call, respond naturally but include one of these exact trigger phrases so the calendar widget appears automatically: "let's schedule that", "you can pick a time below", "book your slot here". Keep your message short and warm. Do NOT mention forms.`;
      } else if (context.hasExternalBookingPage) {
        // Agent has its own booking page — redirect the user to the button, don't mention any form
        templateString += `\n\nAPPOINTMENT BOOKING: This business has its own booking page. When a user wants to book a ${service}, tell them you can redirect them to the booking page and to click the button that will appear below. Do NOT mention filling out a form or entering details in chat — just say something like "I can direct you to our booking page — click the button below to get started!" Keep it short and warm.`;
      } else {
        // No external booking page — inline form will appear
        templateString += `\n\nAPPOINTMENT BOOKING ENABLED: You can help users book a ${service} directly in this chat. When a user expresses interest in booking, scheduling, or arranging a meeting, consultation, or call, respond naturally but include one of these exact trigger phrases so the booking form appears automatically: "book an appointment", "schedule a meeting", "fill out the booking form below", "book a ${service}", "I can help you book", or "please fill in your details below". Keep your message short and warm. Do NOT list fields or ask for details yourself — the form will collect them.`;
      }
    }

    // ✅ FIXED: Force explicit phrasing for out-of-domain so our logic catches it reliably
    templateString += `\n\nFALLBACK & OUT-OF-DOMAIN RESPONSE: If the user asks a question that is completely unrelated to the business or cannot be answered using the provided context, you MUST include the exact phrase "I don't have information about" in your response. You may then try to bridge the conversation back to the product/service.`;

    // Add conversation history section
    templateString += `\n\nPrevious conversation:\n{conversationHistory}`;

    // Current user message
    templateString += `\n\nUser: {userMessage}\n\nAssistant:`;

    const inputVariables = [
      "role",
      "persona",
      "tone",
      "customInstructions",
      "context",
      ...(includeAvailableActions ? ["availableActions"] : []),
      "conversationHistory",
      "userMessage",
    ];

    return {
      template: templateString,
      inputVariables,
    };
  }

  /**
   * Format conversation history for prompt
   */
  private formatConversationHistory(
    history?: Array<{ role: string; content: string }>
  ): string {
    if (!history || !Array.isArray(history) || history.length === 0) {
      return "No previous conversation.";
    }

    return history
      .filter(msg => msg && typeof msg.content === 'string')
      .map((msg) => {
        const role = msg.role === "user" ? "User" : "Assistant";
        return `${role}: ${msg.content}`;
      })
      .join("\n");
  }

  /**
   * Format available actions (buttons) for prompt
   */
  private formatAvailableActions(actions: { buttons?: any[]; images?: any[] }): string {
    if (!actions || (!actions.buttons || actions.buttons.length === 0) && (!actions.images || actions.images.length === 0)) {
      return "No specific actions available.";
    }

    let text = "";

    if (actions.buttons && actions.buttons.length > 0) {
      text += "Available Actions/Buttons:\n";
      actions.buttons.forEach((button, idx) => {
        text += `${idx + 1}. [${button.actionType.toUpperCase()}] ${button.text}`;
        if (button.href) {
          text += ` (${button.href})`;
        }
        text += "\n";
      });
    }

    if (actions.images && actions.images.length > 0) {
      text += "\nAvailable Images:\n";
      actions.images.forEach((image, idx) => {
        text += `${idx + 1}. [${image.type.toUpperCase()}] ${image.alt || image.title || 'Image'}`;
        if (image.src) {
          text += ` (${image.src})`;
        }
        text += "\n";
      });
    }

    return text;
  }

  /**
   * Get default values for optional context fields
   */
  private getDefaultValues(context: AgentContext): {
    persona: string;
    tone: string;
  } {
    return {
      persona: context.persona || "Professional and helpful assistant",
      tone: context.tone || "Friendly and informative",
    };
  }

  /**
   * Create LangChain chain for agent response with proper variable mapping
   * ✅ NOW ACCEPTS SETTINGS for dynamic model configuration
   */
  private createAgentChain(
    context: AgentContext,
    settings?: { temperature?: number; maxTokens?: number },
    includeAvailableActions: boolean = false
  ) {
    const { template, inputVariables } =
      this.buildSystemPromptTemplate(context, includeAvailableActions);
    const defaults = this.getDefaultValues(context);

    // ✅ Create model with settings
    const model = this.createModel(settings);

    // Create prompt template with explicit input variables
    const promptTemplate = new PromptTemplate({
      template,
      inputVariables,
    });

    // Create the chain with proper input mapping
    const chain = RunnableSequence.from([
      // Input transformation: map external inputs to template variables
      {
        role: () => context?.role ?? "assistant",
        persona: () => defaults?.persona ?? "Professional assistant",
        tone: () => defaults?.tone ?? "Friendly",
        customInstructions: () => context?.customInstructions ?? "Follow the provided role and persona.",
        context: (input: any) => input?.context ?? "",
        // IMPORTANT: must be forwarded when the prompt template includes {availableActions}
        // Safe to always include; PromptTemplate only requires keys listed in inputVariables.
        availableActions: (input: any) => input?.availableActions ?? "",
        conversationHistory: (input: any) => input?.conversationHistory ?? "",
        userMessage: (input: any) => input?.userMessage ?? "",
      },
      promptTemplate,
      model, // ✅ Use the dynamically created model
      new StringOutputParser(),
    ]);

    return chain;
  }

  /**
   * Generate agent response using LangChain
   * ✅ NOW ACCEPTS SETTINGS parameter
   */
  async generateResponse(
    context: AgentContext,
    userMessage: string,
    relevantContext: string[],
    settings?: { temperature?: number; maxTokens?: number }
  ): Promise<string> {
    try {
      // Input validation — fail fast with a clear error instead of a cryptic LangChain one
      if (!userMessage || typeof userMessage !== 'string' || userMessage.trim().length === 0) {
        throw new Error("userMessage must be a non-empty string");
      }
      if (!Array.isArray(relevantContext)) {
        logger.warn("generateResponse: relevantContext is not an array, defaulting to []");
        relevantContext = [];
      }

      // Check if available actions exist before creating chain
      const hasAvailableActions = (context as any).availableActions &&
        ((context as any).availableActions.buttons?.length > 0 || (context as any).availableActions.images?.length > 0);

      const chain = this.createAgentChain(context, settings, hasAvailableActions);

      // ✅ ENHANCED: Better context formatting with debugging
      let contextText = "No specific information available.";

      if (relevantContext.length > 0) {
        contextText = relevantContext.join("\n\n");

        logger.info("📚 Using retrieved context", {
          chunks: relevantContext.length,
          totalLength: contextText.length,
          preview: contextText.substring(0, 200) + "...",
        });
      } else {
        logger.warn(
          "⚠️  No context retrieved - agent will respond without website info",
          {
            userMessage: userMessage.substring(0, 50),
          }
        );
      }

      const conversationHistoryText = this.formatConversationHistory(
        context.conversationHistory
      );

      logger.debug("Invoking LangChain agent", {
        contextLength: contextText.length,
        historyLength: conversationHistoryText.length,
        role: context.role,
        temperature: settings?.temperature ?? 0.7,
        maxTokens: settings?.maxTokens ?? 500,
        hasContext: relevantContext.length > 0,
        hasAvailableActions,
      });

      // Invoke the chain with properly mapped inputs
      const invokeInput: any = {
        context: contextText,
        conversationHistory: conversationHistoryText,
        userMessage: userMessage,
      };

      // Only include availableActions if it exists and has content
      if (hasAvailableActions) {
        invokeInput.availableActions = this.formatAvailableActions((context as any).availableActions);
      }

      const response = await chain.invoke(invokeInput);

      // ✅ NEW: Detect if response indicates missing info
      const noInfoIndicators = [
        "don't have that specific information",
        "don't have information about",
        "i don't have specific information",
        "not sure about",
        "can't help with that specific request",
        "cannot help with that specific request",
      ];

      const seemsLikeNoInfo = noInfoIndicators.some((indicator) =>
        response.toLowerCase().includes(indicator.toLowerCase())
      );

      if (seemsLikeNoInfo) {
        logger.warn("🚨 DIAGNOSIS: Agent lacks context!", {
          userQuery: userMessage.substring(0, 50),
          contextRetrieved: relevantContext.length,
          responsePreview: response.substring(0, 100),
          recommendation: "Check if embeddings exist for this website",
        });

        try {
          const { createServiceClient } = await import("@/lib/supabase/service");
          const supabase = createServiceClient();
          await supabase.from("missing_context_logs").insert({
            agent_id: context.agentId,
            query: userMessage,
            resolved: false
          });
        } catch (e) {
          logger.error("Failed to insert missing_context_logs", { error: e });
        }
      }

      return response;
    } catch (error) {
      logger.error("Error in LangChain generation", { error });
      throw error;
    }
  }

  /**
   * Batch generate responses (for testing multiple questions)
   * ✅ NOW ACCEPTS SETTINGS parameter
   */
  async batchGenerate(
    context: AgentContext,
    questions: string[],
    relevantContext: string[],
    settings?: { temperature?: number; maxTokens?: number } // ✅ NEW parameter
  ): Promise<string[]> {
    try {
      // Guard: empty or non-array questions
      if (!Array.isArray(questions) || questions.length === 0) {
        logger.warn("batchGenerate called with empty questions array");
        return [];
      }
      const validQuestions = questions.filter(
        (q) => typeof q === 'string' && q.trim().length > 0
      );
      if (validQuestions.length === 0) return [];

      if (!Array.isArray(relevantContext)) {
        logger.warn("batchGenerate: relevantContext is not an array, defaulting to []");
        relevantContext = [];
      }

      // Check if available actions exist before creating chain
      const hasAvailableActions = (context as any).availableActions &&
        ((context as any).availableActions.buttons?.length > 0 || (context as any).availableActions.images?.length > 0);
      // ✅ Pass settings to chain creation
      const chain = this.createAgentChain(context, settings, hasAvailableActions);

      const contextText =
        relevantContext.length > 0
          ? relevantContext.join("\n\n")
          : "No specific information available.";

      const conversationHistoryText = this.formatConversationHistory(
        context.conversationHistory
      );

      // Format available actions if provided
      const availableActionsText = hasAvailableActions
        ? this.formatAvailableActions((context as any).availableActions)
        : undefined;

      // Batch invoke with properly formatted inputs
      const inputs = validQuestions.map((question) => {
        const input: any = {
          context: contextText,
          conversationHistory: conversationHistoryText,
          userMessage: question,
        };
        if (hasAvailableActions && availableActionsText) {
          input.availableActions = availableActionsText;
        }
        return input;
      });

      const responses = await chain.batch(inputs);

      return responses;
    } catch (error) {
      logger.error("Error in LangChain batch generation", { error });
      throw error;
    }
  }

  /**
   * Stream response (for real-time chat UIs)
   * ✅ NOW ACCEPTS SETTINGS parameter
   */
  async streamResponse(
    context: AgentContext,
    userMessage: string,
    relevantContext: string[],
    onToken: (token: string) => void,
    settings?: { temperature?: number; maxTokens?: number } // ✅ NEW parameter
  ): Promise<void> {
    try {
      if (!userMessage || typeof userMessage !== 'string' || userMessage.trim().length === 0) {
        throw new Error("userMessage must be a non-empty string");
      }
      if (!Array.isArray(relevantContext)) {
        logger.warn("streamResponse: relevantContext is not an array, defaulting to []");
        relevantContext = [];
      }

      // Check if available actions exist before creating chain
      const hasAvailableActions = (context as any).availableActions &&
        ((context as any).availableActions.buttons?.length > 0 || (context as any).availableActions.images?.length > 0);
      // ✅ Pass settings to chain creation
      const chain = this.createAgentChain(context, settings, hasAvailableActions);

      const contextText =
        relevantContext.length > 0
          ? relevantContext.join("\n\n")
          : "No specific information available.";

      const conversationHistoryText = this.formatConversationHistory(
        context.conversationHistory
      );

      // Build stream input conditionally
      const streamInput: any = {
        context: contextText,
        conversationHistory: conversationHistoryText,
        userMessage: userMessage,
      };

      // Only include availableActions if it exists and has content
      if (hasAvailableActions) {
        streamInput.availableActions = this.formatAvailableActions((context as any).availableActions);
      }

      const stream = await chain.stream(streamInput);

      for await (const chunk of stream) {
        onToken(chunk);
      }
    } catch (error) {
      logger.error("Error in LangChain streaming", { error });
      throw error;
    }
  }
}
