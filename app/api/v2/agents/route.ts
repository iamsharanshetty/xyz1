// app/api/v2/agents/route.ts
import { NextRequest, NextResponse } from "next/server";
import { handleError } from "@/lib/errors/errorHandler";
import { logger } from "@/lib/utils/logger";
import { ValidationError } from "@/lib/errors/AppError";
import { createClient } from "@/lib/supabase/server";
import {
  withRateLimit,
  agentsRateLimiter,
} from "@/lib/middleware/rateLimiter";
import {
  isValidAgentName,
  validatePagination,
} from "@/lib/utils/validation";
import type { Database } from "@/lib/database.types";

// Type helper for agents table
type AgentRow = Database["public"]["Tables"]["agents"]["Row"];

// GET /api/v2/agents - List all agents
async function agentsGetHandler(request: NextRequest) {
  try {
    logger.info("Fetching agents list");

    const supabase = await createClient();

    // Get current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      logger.warn("User not authenticated in GET /api/v2/agents");
      throw new ValidationError("Authentication required");
    }

    // Parse pagination params
    const { page, pageSize } = validatePagination(
      request.nextUrl.searchParams.get("page"),
      request.nextUrl.searchParams.get("pageSize")
    );
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    // Fetch paginated agents — RLS filters by user_id automatically
    const { data: agents, error, count } = await supabase
      .from("agents")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      logger.error("Error fetching agents", { error: error.message });
      throw new Error(`Database error: ${error.message}`);
    }

    const total = count ?? 0;
    const formattedAgents = (agents || []).map((agent: AgentRow) => ({
      id: agent.id,
      name: agent.name,
      websiteUrl: agent.website_url,
      role: agent.role,
      status: agent.status,
      createdAt: agent.created_at,
      updatedAt: agent.updated_at,
      settings: agent.settings,
    }));

    logger.info("Agents fetched successfully", {
      count: formattedAgents.length,
      page,
      pageSize,
      total,
    });

    return NextResponse.json({
      success: true,
      data: {
        agents: formattedAgents,
        total,
        page,
        pageSize,
        hasMore: from + formattedAgents.length < total,
      },
    });
  } catch (error) {
    return handleError(error);
  }
}

// POST /api/v2/agents - Create a new agent
async function agentsPostHandler(request: NextRequest) {
  try {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      throw new ValidationError("Invalid request body. Expected JSON.");
    }

    logger.info("Creating new agent", { body });

    // Validate required fields
    if (!body || typeof body !== 'object') {
      throw new ValidationError("Invalid request body format");
    }

    if (!body.websiteUrl) {
      throw new ValidationError("websiteUrl is required");
    }

    if (!body.name) {
      throw new ValidationError("name is required");
    }

    if (!isValidAgentName(body.name)) {
      throw new ValidationError("Agent name must be between 1 and 100 characters");
    }

    if (!body.role) {
      throw new ValidationError("role is required");
    }

    const {
      isValidAgentRole,
      isValidPersona,
      isValidTone,
      isValidInstructions,
      isValidEmail,
      validateAndSanitizeUrl
    } = await import("@/lib/utils/validation");

    if (!isValidAgentRole(body.role)) {
      throw new ValidationError("Invalid agent role");
    }

    if (body.persona && !isValidPersona(body.persona)) {
      throw new ValidationError("Persona is too short (min 10 characters)");
    }

    if (body.tone && !isValidTone(body.tone)) {
      throw new ValidationError("Tone setting must be between 2-100 characters");
    }

    if (body.customInstructions && !isValidInstructions(body.customInstructions)) {
      throw new ValidationError("Custom instructions are too short (min 20 characters)");
    }

    if (body.notificationEmail && !isValidEmail(body.notificationEmail)) {
      throw new ValidationError("Invalid notification email format");
    }

    try {
      validateAndSanitizeUrl(body.websiteUrl);
    } catch (urlErr: any) {
      throw new ValidationError(urlErr.message || "Invalid website URL");
    }

    const supabase = await createClient();

    // Get current user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      throw new ValidationError("Authentication required");
    }

    // Prepare settings
    const settings = {
      name: body.name,
      url: body.websiteUrl,
      role: body.role,
      persona: body.persona || `Professional ${body.role} representative`,
      summary:
        body.summary || `AI ${body.role} assistant for ${body.websiteUrl}`,
      tone: body.tone || "professional",
      ...(body.settings || {}),
    };

    // Insert agent into database
    const { data: agent, error } = await supabase
      .from("agents")
      .insert({
        user_id: user.id,
        name: body.name,
        website_url: body.websiteUrl,
        role: body.role,
        status: body.status || "active",
        settings: settings,
        system_prompt: body.systemPrompt || null,
      })
      .select()
      .single();

    if (error) {
      logger.error("Error creating agent", { error: error.message });
      throw new Error(`Database error: ${error.message}`);
    }

    if (!agent) {
      throw new Error("No agent returned from database");
    }

    logger.info("Agent created successfully", {
      agentId: agent.id,
      userId: user.id,
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          agentId: agent.id,
          name: agent.name,
          websiteUrl: agent.website_url,
          role: agent.role,
          persona: body.persona || settings.persona,
          status: agent.status,
          message: "Agent created successfully",
          createdAt: agent.created_at,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleError(error);
  }
}

export const GET = withRateLimit(agentsRateLimiter, agentsGetHandler);
export const POST = withRateLimit(agentsRateLimiter, agentsPostHandler);
