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
  private buildSystemPromptTemplate(context: AgentContext): {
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
      templateString += `\n\nYour goal is to help potential customers understand the product/service and guide them toward making a purchase. Be helpful, persuasive, and professional. When you sense interest, ask for contact information to follow up.
      
PRICING & PLANS: If the user asks about costs, pricing, or plans, prioritize and extract the exact details found in the WEBSITE INFORMATION context below. Be specific and include all relevant features for each plan mentioned.`;
    } else if (role === "support") {
      templateString += `\n\nYour goal is to help users solve problems and answer their questions about the product/service. Be patient, clear, and helpful.`;
    } else if (role === "training") {
      templateString += `\n\nYour goal is to educate users about how to use the product/service effectively. Be clear, instructive, and encouraging.`;
    } else {
      templateString += `\n\nYour goal is to assist users with their questions and provide helpful information.`;
    }

    // ✅ FIXED: Global instruction for brevity
    templateString += `\n\nCORE BEHAVIOR:
    - Be extremely concise and to the point.
    - Avoid fluff, pleasantries, and long introductions.
    - ONLY provide long, detailed responses if the user explicitly asks for them or if the topic is complex and requires deep detail.
    - If a short answer suffices, provide ONLY the short answer.

    SPECIAL HANDLING:
    - IF the user asks to "analyze my website", "audit my site", "check my website", or similar:
      Respond enthusiastically: "I'd love to help with that! Please enter your website URL below so I can analyze it and set up your AI agent."
      (This is CRITICAL to trigger the UI form).`;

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

    // Lead capture...
    templateString += `\n\nLEAD CAPTURE: If the user expresses interest (e.g., wants a demo, quote, more information, or to purchase), politely ask for their contact information.`;

    // ✅ FIXED: Less defensive fallback
    templateString += `\n\nFALLBACK RESPONSE: ONLY use this if context is completely empty: "I don't have that specific information in my knowledge base right now, but I'd be happy to connect you with someone who can help."`;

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
    settings?: { temperature?: number; maxTokens?: number }
  ) {
    const { template, inputVariables } =
      this.buildSystemPromptTemplate(context);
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

      const chain = this.createAgentChain(context, settings);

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
        hasContext: relevantContext.length > 0, // ✅ Track this
      });

      // Invoke the chain with properly mapped inputs
      const response = await chain.invoke({
        context: contextText,
        conversationHistory: conversationHistoryText,
        userMessage: userMessage,
      });

      // ✅ NEW: Detect if response indicates missing info
      const noInfoIndicators = [
        "don't have that specific information",
        "don't have information about",
        "I don't have specific information",
        "not sure about",
      ];

      const seemsLikeNoInfo = noInfoIndicators.some((indicator) =>
        response.toLowerCase().includes(indicator.toLowerCase())
      );

      if (seemsLikeNoInfo && relevantContext.length === 0) {
        logger.warn("🚨 DIAGNOSIS: Agent lacks context!", {
          userQuery: userMessage.substring(0, 50),
          contextRetrieved: 0,
          responsePreview: response.substring(0, 100),
          recommendation: "Check if embeddings exist for this website",
        });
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

      // ✅ Pass settings to chain creation
      const chain = this.createAgentChain(context, settings);

      const contextText =
        relevantContext.length > 0
          ? relevantContext.join("\n\n")
          : "No specific information available.";

      const conversationHistoryText = this.formatConversationHistory(
        context.conversationHistory
      );

      // Batch invoke with properly formatted inputs
      const inputs = validQuestions.map((question) => ({
        context: contextText,
        conversationHistory: conversationHistoryText,
        userMessage: question,
      }));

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

      // ✅ Pass settings to chain creation
      const chain = this.createAgentChain(context, settings);

      const contextText =
        relevantContext.length > 0
          ? relevantContext.join("\n\n")
          : "No specific information available.";

      const conversationHistoryText = this.formatConversationHistory(
        context.conversationHistory
      );

      const stream = await chain.stream({
        context: contextText,
        conversationHistory: conversationHistoryText,
        userMessage: userMessage,
      });

      for await (const chunk of stream) {
        onToken(chunk);
      }
    } catch (error) {
      logger.error("Error in LangChain streaming", { error });
      throw error;
    }
  }
}
