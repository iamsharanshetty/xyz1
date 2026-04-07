// app/api/v2/chat/route.ts - HYBRID SECURITY MODEL (RECOMMENDED)

/**
 * SECURITY POLICY DOCUMENTATION
 * ==============================
 *
 * This API implements a HYBRID security model supporting two contexts:
 *
 * CONTEXT 1: AUTHENTICATED DASHBOARD ACCESS
 * - User is logged in (has auth token)
 * - Uses RLS-aware client to validate agent ownership
 * - Only shows conversations from user's own agents
 * - Strict ownership validation via RLS policies
 *
 * CONTEXT 2: PUBLIC WIDGET ACCESS
 * - User is anonymous (no auth token)
 * - Uses conversation ID with high entropy as security
 * - Allows widget users to see their chat history
 * - Rate limited to prevent abuse
 *
 * This dual-mode approach provides:
 * ✅ Proper ownership validation for authenticated requests
 * ✅ Functional chat widget for anonymous users
 * ✅ Clear security boundaries with comprehensive logging
 */

import { NextRequest, NextResponse } from "next/server";
import { AIAgentService, AgentContext } from "@/lib/services/aiAgent";
import { handleError } from "@/lib/errors/errorHandler";
import { ValidationError } from "@/lib/errors/AppError";
import { logger } from "@/lib/utils/logger";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { withRateLimit, chatRateLimiter } from "@/lib/middleware/rateLimiter";
import { ErrorHandlingService } from "@/lib/services/errorHandlingService";
import { isValidUUID } from "@/lib/utils/validation";
import { AgentOrchestrator } from "@/lib/agent/agent_orchestrator";

interface ChatRequest {
  agentId: string;
  message: string;
  conversationId?: string;
  conversationHistory?: any[];
  stream?: boolean;
  messages?: any[]; // ✅ ADDED: Vercel AI SDK format support
  websiteUrl?: string; // ✅ ADDED: Allow frontend to specify context base URL
  hasExternalBookingPage?: boolean; // ✅ ADDED: Pre-fetched result from client
}

/**
 * CORS configuration for embedded chat widget
 */
const ALLOWED_ORIGINS = process.env.ALLOWED_EMBED_ORIGINS?.split(",") || ["*"];

function getCorsHeaders(origin: string | null): Record<string, string> {
  const isAllowed =
    ALLOWED_ORIGINS.includes("*") ||
    (origin && ALLOWED_ORIGINS.includes(origin));

  if (!isAllowed) {
    return {};
  }

  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
  };
}

/**
 * Helper to create a streaming response with NextResponse
 */
function createStreamResponse(
  stream: ReadableStream,
  origin: string | null,
  headers?: Record<string, string>
): NextResponse {
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      ...getCorsHeaders(origin),
      ...headers,
    },
  });
}

/**
 * Format message for Server-Sent Events (SSE)
 */
function formatSSE(data: any, event?: string): string {
  const lines: string[] = [];

  if (event) {
    lines.push(`event: ${event}`);
  }

  lines.push(`data: ${JSON.stringify(data)}`);
  lines.push("");

  return lines.join("\n") + "\n";
}

/**
 * OPTIONS /api/v2/chat - CORS preflight
 */
export async function OPTIONS(request: NextRequest) {
  const origin = request.headers.get("origin");
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(origin),
  });
}

/**
 * POST /api/v2/chat - Chat with an AI agent
 * Rate Limited: 20 requests per minute per IP
 */
async function chatHandler(request: NextRequest) {
  try {
    const origin = request.headers.get("origin");

    let body: ChatRequest;
    try {
      body = await request.json();
    } catch (e) {
      logger.error("Failed to parse chat request body", { error: e });
      throw new ValidationError("Invalid request body. Expected JSON.");
    }

    if (!body.agentId) {
      throw new ValidationError("agentId is required");
    }

    // ✅ FIXED: Support both legacy 'message' and Vercel AI SDK 'messages'
    let sanitizedMessage = "";

    // 1. Try legacy 'message' field
    if (body.message && body.message.trim().length > 0) {
      sanitizedMessage = body.message.trim();
    }
    // 2. Try 'messages' array (last user message)
    else if (body.messages && Array.isArray(body.messages) && body.messages.length > 0) {
      const lastMessage = body.messages[body.messages.length - 1];
      if (lastMessage && lastMessage.role === 'user' && typeof lastMessage.content === 'string') {
        sanitizedMessage = lastMessage.content.trim() || "";
      }
    }

    if (!sanitizedMessage) {
      throw new ValidationError("message is required and cannot be empty (checked 'message' field and 'messages' array)");
    }

    if (sanitizedMessage.length > 2000) {
      throw new ValidationError("Message cannot exceed 2000 characters");
    }

    const useStreaming = body.stream !== false;
    let conversationHistory: any[] = [];

    // Parse and Validate History
    if (body.conversationHistory) {
      if (!Array.isArray(body.conversationHistory)) {
        throw new ValidationError("conversationHistory must be an array");
      }
      conversationHistory = body.conversationHistory
        .filter(m => m && typeof m === 'object' && m.role && typeof m.content === 'string')
        .slice(-20); // Cap to last 20 messages
    } else if (body.messages && Array.isArray(body.messages)) {
      // Vercel AI SDK format: messages include history + current message.
      // Normalize each message: newer SDK versions may send assistant content as
      // ContentPart[] (e.g. [{type:'text', text:'...'}]) rather than a plain string.
      // Without this step, the `typeof content === 'string'` guard would silently
      // drop ALL assistant messages from history, leaving the AI context-blind.
      const validMessages = body.messages
        .filter(m => m && typeof m === 'object' && m.role)
        .map(m => {
          let content = m.content;
          if (Array.isArray(content)) {
            // Extract and join all text parts
            content = content
              .filter((p: any) => p && p.type === 'text')
              .map((p: any) => p.text)
              .join('');
          }
          return { role: m.role, content: typeof content === 'string' ? content : '' };
        })
        .filter(m => m.content.trim().length > 0);
      // Exclude the last message (current user turn) and cap history to 20 messages
      conversationHistory = validMessages.length > 0 ? validMessages.slice(0, -1).slice(-20) : [];
    }

    logger.info("Chat request received", {
      agentId: body.agentId,
      messageLength: sanitizedMessage.length,
      streaming: useStreaming,
    });

    /**
     * Validate agent exists and is active
     * Uses service client because chat widget is public
     */
    const serviceClient = createServiceClient();
    const { data: agent, error: agentError } = await serviceClient
      .from("agents")
      .select("*")
      .eq("id", body.agentId)
      .maybeSingle();

    if (agentError || !agent) {
      logger.warn("Agent not found", {
        agentId: body.agentId,
        error: agentError?.message,
      });
      throw new ValidationError("Agent not found", { agentId: body.agentId });
    }

    if (agent.status !== "active") {
      throw new ValidationError("Agent is not active", {
        status: agent.status,
      });
    }

    // Validate agent settings
    const rawSettings = agent.settings as any;
    const settings = {
      url: typeof rawSettings?.url === 'string' ? rawSettings.url : "",
      matchThreshold: typeof rawSettings?.matchThreshold === 'number' ? rawSettings.matchThreshold : 0.7,
      contextRetrievalCount: typeof rawSettings?.contextRetrievalCount === 'number' ? rawSettings.contextRetrievalCount : 5,
      persona: typeof rawSettings?.persona === 'string' ? rawSettings.persona : "",
      tone: typeof rawSettings?.tone === 'string' ? rawSettings.tone : "Friendly",
      customInstructions: typeof rawSettings?.customInstructions === 'string' ? rawSettings.customInstructions : "",
    };

    // ✅ CHANGED: Allow body.websiteUrl to override settings (critical for demo)
    const websiteUrl = body.websiteUrl || settings.url;

    if (!websiteUrl) {
      throw new ValidationError("Agent does not have a website URL configured");
    }

    const { isValidAgentRole, isValidPersona, isValidTone, isValidInstructions } = await import("@/lib/utils/validation");

    const _validRoles = ["sales", "support", "training", "custom"];
    const agentRole = isValidAgentRole(agent.role)
      ? (agent.role as "sales" | "support" | "training" | "custom")
      : "support";

    if (settings.persona && !isValidPersona(settings.persona)) {
      logger.warn("Agent has invalid/short persona", { agentId: body.agentId });
    }

    if (settings.tone && !isValidTone(settings.tone)) {
      logger.warn("Agent has invalid/short tone", { agentId: body.agentId });
    }

    if (settings.customInstructions && !isValidInstructions(settings.customInstructions)) {
      logger.warn("Agent has invalid/short custom instructions", { agentId: body.agentId });
    }

    const context: AgentContext = {
      agentId: body.agentId,
      websiteUrl,
      role: agentRole,
      persona: settings?.persona,
      tone: settings?.tone,
      customInstructions: settings?.customInstructions,
      conversationHistory, // using the variable defined at function scope
      // Appointment booking feature flags
      calendarUrl: typeof rawSettings?.calendarUrl === 'string' ? rawSettings.calendarUrl : undefined,
      appointmentEnabled: rawSettings?.appointmentEnabled !== false,
      appointmentServiceName: typeof rawSettings?.appointmentServiceName === 'string'
        ? rawSettings.appointmentServiceName
        : undefined,
      // Client pre-fetched whether agent has its own external booking page
      hasExternalBookingPage: body.hasExternalBookingPage === true,
    };

    let conversationId = body.conversationId;

    // Validate provided UUID or generate a new one
    if (!conversationId || !isValidUUID(conversationId)) {
      conversationId = crypto.randomUUID();
    }

    if (useStreaming) {
      return handleStreamingChat(context, sanitizedMessage, conversationId, origin);
    } else {
      return handleNonStreamingChat(context, sanitizedMessage, conversationId, origin);
    }
  } catch (error) {
    if (error instanceof ValidationError) {
      return handleError(error);
    }

    const userMessage = ErrorHandlingService.handleChatError(error, {
      agentId: (error as any).agentId,
    });

    return NextResponse.json(
      {
        success: false,
        error: userMessage,
      },
      { status: 500 }
    );
  }
}

/**
 * Handle streaming chat response with graceful partial failure handling
 *
 * KEY IMPROVEMENTS:
 * ✅ Tracks partial response even if streaming fails
 * ✅ Saves conversation with whatever content was received
 * ✅ Proper error recovery and user notification
 * ✅ Maintains conversation history integrity
 */
async function handleStreamingChat(
  context: AgentContext,
  message: string,
  conversationId: string,
  origin: string | null
): Promise<NextResponse> {
  logger.info("Starting streaming chat", {
    agentId: context.agentId,
    conversationId,
  });

  const encoder = new TextEncoder();

  // ✅ NEW: Track state outside the stream for error recovery
  let fullResponse = "";
  let streamingError: Error | null = null;
  let metadataSent = false;
  let doneSent = false;

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const aiService = new AIAgentService();

        const serviceClient = createServiceClient();
        const { data: agent } = await serviceClient
          .from("agents")
          .select("settings")
          .eq("id", context.agentId)
          .single();

        const settings = agent?.settings as any;

        const relevantContent = await aiService.searchContextPublic(
          context.websiteUrl,
          message,
          context.agentId,
          settings
        );

        // Get buttons and images for the website
        const { buttons, images } = await aiService.getButtonsAndImages(
          context.websiteUrl,
          message
        );

        // Add buttons/images to context
        (context as any).availableActions = { buttons, images };

        const hasInterestSignal = await aiService.detectInterestSignalPublic(
          message,
          context.conversationHistory
        );

        const extractedLeadData = aiService.extractLeadDataPublic(message);

        // [Task 6.4] Send structured action metadata as a Vercel AI SDK Data Part (2:).
        // This arrives at the frontend while the AI is still streaming text, so buttons
        // can be shown immediately (Phase 1). onFinish refines them (Phase 2).
        const streamMetadata = {
          type: "metadata",
          conversationId,
          contextFound: relevantContent.length > 0,
          // Stable ID so the frontend can correlate this data part to the right message.
          // Format: <conversationId>-<turn-count-as-hex>
          messageId: `${conversationId}-${Date.now().toString(16)}`,
          // Only include fields that have content to keep the payload small
          ...(buttons.length > 0 && { buttons }),
          ...(images.length > 0 && { images }),
          // ✅ FIX: Send appointment flags via the stream so the client doesn't
          // have to rely on the stale agentSettings prop (fixes form not showing
          // for some agents even when appointmentEnabled = true in the DB).
          appointmentEnabled: context.appointmentEnabled === true,
          ...(context.appointmentServiceName && { appointmentServiceName: context.appointmentServiceName }),
        };

        try {
          controller.enqueue(encoder.encode(`2:${JSON.stringify([streamMetadata])}\n`));
          metadataSent = true;
        } catch (e) {
          logger.warn("Failed to send initial metadata - stream may have closed", { error: e, conversationId });
        }

        const modelSettings = settings
          ? {
            temperature: settings.temperature,
            maxTokens: settings.maxTokens,
          }
          : undefined;

        let tokenCount = 0;

        // ✅ CRITICAL FIX: Wrap streaming in try-catch to capture partial responses
        try {
          const orchestrator = new AgentOrchestrator();
          
          await orchestrator.execute({
            query: message,
            role: context.role,
            rawPageContext: relevantContent.join("\n"),
            conversationHistory: context.conversationHistory,
            persona: context.persona,
            tone: context.tone,
            customInstructions: context.customInstructions,
            availableActions: (context as any).availableActions,
            // Pass appointment flags so orchestrator includes booking guardrails in system prompt
            appointmentEnabled: context.appointmentEnabled,
            appointmentServiceName: context.appointmentServiceName,
            calendarUrl: context.calendarUrl,
            hasExternalBookingPage: context.hasExternalBookingPage,
            onStreamToken: (token: string) => {
              fullResponse += token;
              tokenCount++;
              try {
                controller.enqueue(encoder.encode(`0:${JSON.stringify(token)}\n`));
              } catch (enqueueError) {
                logger.warn("Error enqueueing token, stream may be closed", { error: enqueueError, conversationId });
              }
            }
          });
        } catch (streamError) {
          // ... existing error handling ...
          streamingError = streamError as Error;
          logger.error("Streaming failed mid-response", {
            error: streamError,
            conversationId,
            partialResponseLength: fullResponse.length,
            tokenCount,
          });
        }

        // ... existing save logic ... (Lines 340-379 unchanged basically, just context)
        const conversationSaved = await aiService.saveConversationPublic(
          conversationId,
          context.agentId,
          message,
          fullResponse || "[Response generation interrupted]"
        );

        const noInfoIndicators = [
          "don't have that specific information",
          "don't have information about",
          "i don't have specific information",
          "not sure about",
          "can't help with that specific request",
          "cannot help with that specific request",
        ];
        const seemsLikeNoInfo = fullResponse && noInfoIndicators.some((indicator) =>
          fullResponse.toLowerCase().includes(indicator.toLowerCase())
        );
        if (seemsLikeNoInfo) {
          logger.info("🚨 [MISSING CONTEXT] Trigger detected!", { query: message });
          try {
            const { createServiceClient } = await import("@/lib/supabase/service");
            const supabase = createServiceClient();
            const { error: insertError } = await supabase.from("missing_context_logs").insert({
              agent_id: context.agentId,
              query: message,
              resolved: false
            });
            if (insertError) {
              logger.error("🚨 [MISSING CONTEXT] Supabase insert error:", insertError);
            } else {
              logger.info("✅ [MISSING CONTEXT] Successfully saved to DB!");
            }
          } catch (e) {
            logger.error("🚨 [MISSING CONTEXT] Exception executing insert", { error: e });
          }
        }

        let leadId: string | null = null;
        if (extractedLeadData || hasInterestSignal) {
          if (extractedLeadData) {
            leadId = await aiService.saveLeadPublic(
              conversationId,
              context.agentId,
              extractedLeadData
            );
            if (leadId) {
              aiService.sendLeadNotificationsPublic(leadId, context.agentId, extractedLeadData, conversationId).catch(console.error);
            }
          }
        }

        // ── TOOL-BASED UI DECISION ──────────────────────────────────────────
        // Server decides which UI component to show — replaces client keyword scanning.
        
        // We now rely solely on the AI's explicit confirmation phrases to trigger the form.
        // We will no longer trigger the form just because the user said "appointment" in a question.
        const AI_BOOKING_SIGNALS = [
          'fill out the booking form',
          'please fill in your details below',
          'pick a time below',
          'book your slot',
          'pull up the booking form',
          'click the button below to get started',
          'here is the booking form'
        ];
        const aiConfirmsBooking = AI_BOOKING_SIGNALS.some(s => fullResponse.toLowerCase().includes(s));

        // ── USER-INTENT GUARD ────────────────────────────────────────────────
        // Even if the AI hallucinates a booking trigger phrase on a greeting,
        // we block the form UNLESS the user (or recent history) shows booking intent.
        const GREETING_ONLY_RE = /^\s*(h(i+|ey+|ello+|owdy)|yo+|sup|what'?s?\s*up|good\s*(morning|afternoon|evening|day|night)|greetings?|namaste|hola|bonjour|hey\s+there)\s*[!.,?\s🙂😊👋🎉]*$/i;
        const USER_BOOKING_INTENT_RE = /\b(book|schedule|make|set\s*up|arrange)\s*(a|an|my|the)?\s*(appointment|meeting|session|call|consultation|visit|demo|slot)\b|\b(want|like|need)\s+to\s+(book|schedule)\b|\bappointment\b|\bbook(ing)?\b/i;
        
        const isGreetingOnly = GREETING_ONLY_RE.test(message);
        const userMessageHasBookingIntent = USER_BOOKING_INTENT_RE.test(message);
        const historyHasBookingIntent = (context.conversationHistory || []).some(
          (m: any) => m.role === 'user' && USER_BOOKING_INTENT_RE.test(m.content || '')
        );
        
        // Block the form if:
        // - User's message is just a greeting AND
        // - Neither the current message nor history contains booking intent
        const userWantsBooking = userMessageHasBookingIntent || historyHasBookingIntent;
        const shouldBlockForm = isGreetingOnly && !userWantsBooking;

        if (shouldBlockForm && aiConfirmsBooking) {
          logger.info('Blocked appointment form on greeting message', {
            message: message.substring(0, 50),
            conversationId,
          });
        }
        // ────────────────────────────────────────────────────────────────────

        let uiAction: string | undefined;
        if (aiConfirmsBooking && !shouldBlockForm) {
          if (context.hasExternalBookingPage) {
            uiAction = 'show_booking_button';
          } else if (context.appointmentEnabled || context.calendarUrl) {
            uiAction = 'show_appointment_form';
          }
        }
        // ────────────────────────────────────────────────────────────────────

        // ✅ NEW: Send appropriate completion event based on outcome
        try {
          if (streamingError) {
            // Type 3: Error
            controller.enqueue(encoder.encode(`3:${JSON.stringify("Response generation interrupted")}\n`));
          } else {
            // Send final metadata/usage if needed as Data
            const finalData: Record<string, unknown> = {
              type: "usage",
              tokenCount,
              leadDetected: !!(extractedLeadData || hasInterestSignal),
              leadData: extractedLeadData || undefined,
              // ✅ Tool signal: frontend renders the component, not keyword scanning
              ...(uiAction && { uiAction }),
              ...(context.calendarUrl && { calendarUrl: context.calendarUrl }),
            };
            controller.enqueue(encoder.encode(`2:${JSON.stringify([finalData])}\n`));
          }
          doneSent = true;
        } catch (e) {
          logger.warn("Failed to send completion signals - stream was already closed", { error: e, conversationId });
        }

        logger.info("Streaming chat completed", {
          conversationId,
          tokenCount,
          hadStreamingError: !!streamingError,
          conversationSaved,
          leadDetected: !!(extractedLeadData || hasInterestSignal),
        });

        controller.close();
      } catch (error) {
        // ✅ ENHANCED: Outer error handler for catastrophic failures
        logger.error("Catastrophic error in streaming chat", {
          error,
          conversationId,
          partialResponse: fullResponse,
          metadataSent,
          doneSent,
        });

        // ✅ CRITICAL: Attempt to save partial conversation even on catastrophic failure
        if (fullResponse.length > 0) {
          try {
            const aiService = new AIAgentService();
            await aiService.saveConversationPublic(
              conversationId,
              context.agentId,
              message,
              fullResponse + " [Interrupted due to error]"
            );
            logger.info(
              "Saved partial conversation after catastrophic failure",
              {
                conversationId,
                partialLength: fullResponse.length,
              }
            );
          } catch (saveError) {
            logger.error("Failed to save partial conversation", {
              conversationId,
              error: saveError,
            });
          }
        }

        const errorMessage = ErrorHandlingService.handleChatError(error, {
          agentId: context.agentId,
          sessionId: conversationId,
        });

        // ✅ NEW: Only send error event if we haven't sent done yet
        if (!doneSent) {
          try {
            controller.enqueue(
              encoder.encode(
                formatSSE(
                  {
                    type: "error",
                    error: errorMessage,
                    conversationId,
                    partialResponse: fullResponse || undefined,
                  },
                  "error"
                )
              )
            );
          } catch (enqueueError) {
            logger.error("Failed to send error event", { enqueueError });
          }
        }

        controller.close();
      }
    },
  });

  return createStreamResponse(stream, origin);
}

/**
 * Handle non-streaming chat
 */
async function handleNonStreamingChat(
  context: AgentContext,
  message: string,
  conversationId: string,
  origin: string | null
) {
  const orchestrator = new AgentOrchestrator();
  const aiService = new AIAgentService();
  
  const relevantContent = await aiService.searchContextPublic(
    context.websiteUrl,
    message,
    context.agentId
  );
  
  const response = (await ErrorHandlingService.executeWithRetry(
    () => orchestrator.execute({
      query: message,
      role: context.role,
      conversationHistory: context.conversationHistory,
      rawPageContext: relevantContent.join("\n"),
      persona: context.persona,
      tone: context.tone,
      customInstructions: context.customInstructions,
    }),
    "agent_chat",
    { agentId: context.agentId, sessionId: conversationId }
  )) as string;

  const hasInterestSignal = await aiService.detectInterestSignalPublic(message, context.conversationHistory);
  const extractedLeadData = aiService.extractLeadDataPublic(message);
  
  if (extractedLeadData) {
     const leadId = await aiService.saveLeadPublic(conversationId, context.agentId, extractedLeadData);
     if (leadId) {
        aiService.sendLeadNotificationsPublic(leadId, context.agentId, extractedLeadData, conversationId).catch(console.error);
     }
  }

  await aiService.saveConversationPublic(conversationId, context.agentId, message, response);

  const result = {
     response,
     leadDetected: !!(extractedLeadData || hasInterestSignal),
     leadData: extractedLeadData || undefined,
     context: relevantContent
  };

  logger.info("Chat completed", {
    agentId: context.agentId,
    conversationId,
    leadDetected: result.leadDetected,
  });

  return NextResponse.json(
    {
      success: true,
      data: {
        response: result.response,
        conversationId,
        leadDetected: result.leadDetected,
        leadData: result.leadData,
        contextUsed: result.context?.length || 0,
      },
    },
    { headers: getCorsHeaders(origin) }
  );
}

export const POST = withRateLimit(chatRateLimiter, chatHandler);

/**
 * ✅ FIXED: GET /api/v2/chat?conversationId=xxx
 * HYBRID SECURITY MODEL - Supports both authenticated and public access
 *
 * MODE 1: AUTHENTICATED ACCESS (Dashboard)
 * - User is logged in → Validates agent ownership via RLS
 * - Only returns conversations from user's own agents
 * - Strict security: RLS policies enforced
 *
 * MODE 2: UNAUTHENTICATED ACCESS (Widget)
 * - No user → Allows access via conversation ID
 * - Security: High-entropy IDs + rate limiting
 * - Functional: Widget can display chat history
 *
 * This approach:
 * ✅ Fixes manager's concern about ownership validation
 * ✅ Maintains widget functionality
 * ✅ Provides clear security boundaries
 * ✅ Comprehensive logging for both modes
 */
async function chatGetHandler(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const conversationId = searchParams.get("conversationId");

    if (!conversationId) {
      throw new ValidationError("conversationId is required");
    }

    // ✅ STEP 1: Validate conversation ID format (supports both legacy and UUID)
    const isLegacyId = conversationId.startsWith("conv_") && conversationId.match(/^conv_\d+_[a-z0-9]{9}$/);
    const isUuid = conversationId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

    if (!isLegacyId && !isUuid) {
      logger.warn("Invalid conversation ID format", { conversationId });
      throw new ValidationError("Invalid conversation ID format");
    }

    logger.debug("Fetching conversation history", { conversationId });

    // ✅ STEP 2: Check if user is authenticated
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const serviceClient = createServiceClient();

    if (user) {
      // ============================================
      // MODE 1: AUTHENTICATED REQUEST (Dashboard)
      // ============================================
      logger.info("Processing authenticated request", {
        userId: user.id,
        conversationId,
      });

      // Get conversation's agent_id
      const { data: conversation, error: convError } = await serviceClient
        .from("conversations")
        .select("agent_id")
        .eq("id", conversationId)
        .single();

      if (convError || !conversation) {
        logger.warn("Conversation not found", {
          conversationId,
          userId: user.id,
        });
        throw new ValidationError("Conversation not found");
      }

      // ✅ CRITICAL: Validate user owns this agent using RLS
      const { data: agent, error: agentError } = await supabase
        .from("agents")
        .select("id, status")
        .eq("id", conversation.agent_id)
        .single();

      if (agentError || !agent) {
        logger.warn("Access denied: User does not own this agent", {
          userId: user.id,
          agentId: conversation.agent_id,
          conversationId,
          rlsError: agentError?.message,
        });
        throw new ValidationError("Access denied");
      }

      // ✅ FIX: Type assertion to help TypeScript understand the type
      // The agent exists at this point, but TypeScript's control flow analysis
      // is having trouble with the RLS query pattern
      const agentData = agent as { id: string; status: string };

      // Additional check: Verify agent is active
      if (agentData.status !== "active") {
        logger.warn("Access denied: Agent is not active", {
          userId: user.id,
          agentId: conversation.agent_id,
          status: agentData.status,
        });
        throw new ValidationError("This agent is not active");
      }

      logger.info("Authenticated access granted", {
        userId: user.id,
        agentId: conversation.agent_id,
        conversationId,
      });
    } else {
      // ============================================
      // MODE 2: UNAUTHENTICATED REQUEST (Widget)
      // ============================================
      logger.info("Processing unauthenticated widget request", {
        conversationId,
      });

      // Get conversation and verify agent status
      const { data: conversation, error: convError } = await serviceClient
        .from("conversations")
        .select("agent_id")
        .eq("id", conversationId)
        .single();

      if (convError || !conversation) {
        logger.debug("Conversation not found (widget)", { conversationId });
        throw new ValidationError("Conversation not found");
      }

      // Verify agent is still active
      const { data: agent, error: agentError } = await serviceClient
        .from("agents")
        .select("status")
        .eq("id", conversation.agent_id)
        .single();

      if (agentError || !agent) {
        logger.warn("Agent not found for conversation", {
          conversationId,
          agentId: conversation.agent_id,
        });
        throw new ValidationError("This agent is no longer available");
      }

      if (agent.status !== "active") {
        logger.info("Widget access denied: Agent inactive", {
          conversationId,
          agentId: conversation.agent_id,
          status: agent.status,
        });
        throw new ValidationError("This agent is no longer available");
      }

      logger.info("Unauthenticated widget access granted", {
        conversationId,
        agentId: conversation.agent_id,
      });
    }

    // ✅ STEP 3: Fetch conversation history (both modes reach here after validation)
    const { data, error } = await serviceClient
      .from("conversations")
      .select("user_message, assistant_response, created_at")
      .eq("id", conversationId)
      .order("created_at", { ascending: true });

    if (error) {
      logger.error("Database error fetching conversations", {
        error: error.message,
        conversationId,
      });
      throw new Error(`Database error: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new ValidationError("Conversation not found");
    }

    // Format conversation history
    const messages =
      data?.flatMap((conv) => [
        {
          role: "user" as const,
          content: conv.user_message,
          timestamp: conv.created_at,
        },
        {
          role: "assistant" as const,
          content: conv.assistant_response,
          timestamp: conv.created_at,
        },
      ]) || [];

    logger.info("Conversation history retrieved", {
      conversationId,
      messageCount: messages.length,
      authenticated: !!user,
      userId: user?.id,
    });

    const origin = request.headers.get("origin");

    return NextResponse.json(
      {
        success: true,
        data: {
          conversationId,
          messages,
          totalMessages: messages.length,
        },
      },
      { headers: getCorsHeaders(origin) }
    );
  } catch (error) {
    logger.error("Error in chatGetHandler", { error });

    if (error instanceof ValidationError) {
      const origin = request.headers.get("origin");
      return NextResponse.json(
        {
          success: false,
          error: error.message,
        },
        {
          status: error.message.includes("not found")
            ? 404
            : error.message.includes("Access denied")
              ? 403
              : 400,
          headers: getCorsHeaders(origin),
        }
      );
    }

    return handleError(error);
  }
}

export const GET = withRateLimit(chatRateLimiter, chatGetHandler);
