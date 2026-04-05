// lib/actions/agents.ts - Server Actions for Agent Management
"use server";

import { createClient, type SupabaseClient } from "@/lib/supabase/server";
import { logger } from "@/lib/utils/logger";
import type { AgentSettings, Agent } from "@/types/agent";
import { getDefaultAgentSettings } from "@/types/agent";
import { revalidatePath } from "next/cache";
import type { Database } from "@/lib/database.types";
import type { Json } from "@/lib/database.types";
import { ingestWebsiteHandler } from "@/jobs/ingest-website";
import { getUserProfile } from "./user";
import { cache } from "react";

/**
 * Subscription Plans & Limits
 */
export type PlanTier = "free" | "pro" | "starter" | "growth" | "scale" | "reseller" | "existing";

export interface SubscriptionLimits {
  maxAgents: number;
  maxWebsites: number;
  isReseller: boolean;
  maxConversations: number;
}

/**
 * Get limits based on plan tier
 */
export async function getSubscriptionLimits(planTier: string | null | undefined): Promise<SubscriptionLimits> {
  const tier = (planTier?.toLowerCase() || "free") as PlanTier;

  // Plan 1-3 (Starter, Growth, Scale) all have 1 agent/1 website limit
  // "Existing" (Plan 4) is repurposed as Reseller
  switch (tier) {
    case "starter":
      return { maxAgents: 1, maxWebsites: 1, isReseller: false, maxConversations: 2000 };
    case "growth":
      return { maxAgents: 1, maxWebsites: 1, isReseller: false, maxConversations: 8000 };
    case "scale":
      return { maxAgents: 1, maxWebsites: 1, isReseller: false, maxConversations: 30000 };
    case "pro":
    case "reseller":
    case "existing": // Repurposed
      return { maxAgents: 100, maxWebsites: 100, isReseller: true, maxConversations: 100000 };
    case "free":
    default:
      return { maxAgents: 1, maxWebsites: 1, isReseller: false, maxConversations: 1000 };
  }
}

// Type helpers
type AgentRow = Database["public"]["Tables"]["agents"]["Row"];
type AgentInsert = Database["public"]["Tables"]["agents"]["Insert"];
type AgentUpdate = Database["public"]["Tables"]["agents"]["Update"];

export interface AgentWithStats extends Agent {
  conversations_count: number;
  last_active: string | null;
}

/**
 * ✅ FIXED: Helper to safely convert Json to AgentSettings
 */
function parseAgentSettings(settings: Json): AgentSettings {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    console.warn("Invalid settings format, using defaults");
    return getDefaultAgentSettings("", "support");
  }

  // ✅ FIXED: Safer type handling instead of blind casting
  const settingsObj = (settings && typeof settings === "object" ? settings : {}) as Record<string, any>;
  const defaults = getDefaultAgentSettings(settingsObj.name || "", (settingsObj.role as any) || "support");

  return {
    ...defaults,
    name: settingsObj.name || defaults.name,
    persona: settingsObj.persona || defaults.persona,
    summary: settingsObj.summary || defaults.summary,
    role: settingsObj.role || defaults.role,
    url: settingsObj.url || defaults.url,
    tone: settingsObj.tone || defaults.tone,
    customInstructions: settingsObj.customInstructions ?? defaults.customInstructions,
    contextRetrievalCount: settingsObj.contextRetrievalCount ?? defaults.contextRetrievalCount,
    matchThreshold: settingsObj.matchThreshold ?? defaults.matchThreshold,
    temperature: settingsObj.temperature ?? defaults.temperature,
    webhookEnabled: settingsObj.webhookEnabled ?? defaults.webhookEnabled,
    webhookUrl: settingsObj.webhookUrl ?? defaults.webhookUrl,
    crmEnabled: settingsObj.crmEnabled ?? defaults.crmEnabled,
    crmType: (settingsObj.crmType as "hubspot" | "salesforce" | undefined) ?? defaults.crmType,
    // ── Interface Customization ──
    displayName: settingsObj.displayName ?? defaults.displayName,
    welcomeMessage: settingsObj.welcomeMessage ?? defaults.welcomeMessage,
    primaryColor: settingsObj.primaryColor ?? defaults.primaryColor,
    secondaryColor: settingsObj.secondaryColor ?? defaults.secondaryColor,
    backgroundColor: settingsObj.backgroundColor ?? defaults.backgroundColor,
    logoUrl: settingsObj.logoUrl ?? defaults.logoUrl,
    fontFamily: settingsObj.fontFamily ?? defaults.fontFamily,
    chatBubbleShape: (settingsObj.chatBubbleShape as 'rounded' | 'pill' | 'sharp' | undefined) ?? defaults.chatBubbleShape,
    headerStyle: (settingsObj.headerStyle as 'glassmorphism' | 'gradient' | 'flat' | undefined) ?? defaults.headerStyle,
    suggestedQuestions: Array.isArray(settingsObj.suggestedQuestions)
      ? settingsObj.suggestedQuestions.filter((q: any) => typeof q === 'string')
      : defaults.suggestedQuestions,
    // ── Appointment booking ──
    calendarUrl: settingsObj.calendarUrl ?? undefined,
    appointmentEnabled: settingsObj.appointmentEnabled ?? defaults.appointmentEnabled,
    appointmentServiceName: settingsObj.appointmentServiceName ?? undefined,
    appointmentFields: Array.isArray(settingsObj.appointmentFields) ? settingsObj.appointmentFields : undefined,
  };
}


/**
 * ✅ FIXED: Helper to convert database row to Agent type
 * Now only uses fields that exist in the database
 */
function rowToAgent(row: AgentRow): Agent {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    role: row.role as any,
    status: row.status as any,
    website_url: row.website_url,
    settings: parseAgentSettings(row.settings),
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || row.created_at || new Date().toISOString(),
    metadata: row.metadata as any,
  };
}

import { cookies } from "next/headers";

/**
 * Helper to get and validate the active organization ID
 */
async function getActiveOrganizationId(supabase: SupabaseClient, userId: string) {
  const cookieStore = await cookies();
  let orgId = cookieStore.get("active_org_id")?.value;

  if (orgId) {
    // Validate membership
    const { data: membership } = await supabase
      .from("organization_members" as any)
      .select("organization_id")
      .eq("organization_id", orgId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!membership) {
      orgId = undefined;
    }
  }

  if (!orgId) {
    const { ensurePersonalOrganization } = await import("./organization");
    orgId = (await ensurePersonalOrganization()) || undefined;
  }
  return orgId;
}

/**
 * Get all agents for the current user's ACTIVE organization
 */
export const getAgents = cache(async (userId?: string, orgId?: string): Promise<Agent[]> => {
  try {
    const supabase = await createClient();

    let resolvedUserId = userId;
    if (!resolvedUserId) {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      resolvedUserId = user.id;
    }

    // 1. Get Active Org with Validation if not provided
    let resolvedOrgId = orgId;
    if (!resolvedOrgId) {
      resolvedOrgId = await getActiveOrganizationId(supabase, resolvedUserId);
    }

    if (!resolvedOrgId) return [];

    // 2. Fetch Agents for this Org (optimized SELECT)
    const { data, error } = await supabase
      .from("agents")
      .select("id, user_id, name, role, status, settings, created_at, updated_at, website_url, organization_id, metadata")
      .eq("organization_id", resolvedOrgId)
      .order("created_at", { ascending: false })
      .returns<AgentRow[]>();

    if (error) {
      logger.error("Error fetching agents", { error: error.message });
      return [];
    }

    return (data || []).map(rowToAgent);
  } catch (error) {
    logger.error("Exception in getAgents", { error });
    return [];
  }
});

/**
 * Get all agents for the current user's ACTIVE organization with conversation stats
 */
export async function getAgentsWithStats(userId?: string, orgId?: string): Promise<AgentWithStats[]> {
  try {
    const supabase = await createClient();

    let resolvedUserId = userId;
    let resolvedOrgId = orgId;

    if (!resolvedUserId) {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        return [];
      }
      resolvedUserId = user.id;
    }

    if (!resolvedOrgId) {
      resolvedOrgId = (await getActiveOrganizationId(supabase, resolvedUserId)) || undefined;
    }

    if (!resolvedOrgId) return [];

    // 1. Fetch Agents (optimized SELECT)
    const { data: agentsData, error: agentsError } = await supabase
      .from("agents")
      .select("id, user_id, name, role, status, settings, created_at")
      .eq("organization_id", resolvedOrgId)
      .order("created_at", { ascending: false })
      .returns<AgentRow[]>();

    if (agentsError || !agentsData) {
      return [];
    }

    const agents = agentsData.map(rowToAgent);
    const agentIds = agents.map(a => a.id);

    if (agentIds.length === 0) return [];

    // 2. Fetch conversation counts and last active in parallel per agent to utilize indexes efficiently
    const countMap = new Map<string, number>();
    const activeMap = new Map<string, string>();

    await Promise.all(
      agentIds.map(async (id) => {
        // Optimized count query using idx_conversations_agent_id
        const { count } = await supabase
          .from("conversations")
          .select("id", { count: "exact", head: true })
          .eq("agent_id", id);

        if (count !== null) {
          countMap.set(id, count);
        }

        // Optimized single row lookup using idx_conversations_agent_created
        const { data } = await supabase
          .from("conversations")
          .select("created_at")
          .eq("agent_id", id)
          .order("created_at", { ascending: false })
          .limit(1);

        if (data && data.length > 0 && data[0].created_at) {
          activeMap.set(id, data[0].created_at);
        }
      })
    );

    return agents.map(agent => ({
      ...agent,
      conversations_count: (countMap.get(agent.id) || 0),
      last_active: activeMap.get(agent.id) || null
    }));
  } catch (error) {
    logger.error("Exception in getAgentsWithStats", { error });
    return [];
  }
}

/**
 * Get a single agent by ID
 */
export const getAgent = cache(async (agentId: string): Promise<Agent | null> => {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      logger.warn("User not authenticated in getAgent");
      return null;
    }

    // Note: for getAgent, RLS protects access, 
    // but strict org checks might still be desirable if we want to enforce
    // "only show if in CURRENT active org".
    // For now, let's allow accessing any agent the user has RLS access to (any of their orgs),
    // as jumping directly to an agent URL should probably work even if you're in a different context.
    // However, if we want strict dashboard consistency, we might enforce valid org context.

    // Let's rely on RLS 'Enable access for organization members' which we just added.
    const { data, error } = await supabase
      .from("agents")
      .select("id, user_id, name, role, status, settings, created_at, updated_at, website_url, organization_id, metadata")
      .eq("id", agentId)
      .single<AgentRow>();

    if (error) {
      // PGRST116: JSON object requested, multiple (or no) rows returned
      if (error.code === 'PGRST116') {
        return null;
      }
      logger.error("Error fetching agent", { error: error.message, code: error.code, details: error.details, agentId });
      return null;
    }

    return rowToAgent(data);
  } catch (error) {
    logger.error("Exception in getAgent", { error });
    return null;
  }
});

/**
 * Get a single agent for preview/embed flows.
 *
 * Uses the authenticated client first so normal dashboard access still respects
 * RLS, but falls back to the service client for anonymous preview sessions.
 */
export async function getAgentForPreview(agentId: string): Promise<Agent | null> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const query = (client: any) =>
      client
        .from("agents")
        .select("id, user_id, name, role, status, settings, created_at, updated_at, website_url, organization_id, metadata")
        .eq("id", agentId)
        .maybeSingle();

    if (user) {
      const { data, error } = await query(supabase);
      if (!error && data) {
        return rowToAgent(data as AgentRow);
      }
    }

    const { createServiceClient } = await import("@/lib/supabase/service");
    const serviceClient = createServiceClient();
    const { data, error } = await query(serviceClient);

    if (error || !data) {
      if (error) {
        logger.warn("Preview agent lookup failed", {
          agentId,
          error: error.message,
          code: error.code,
        });
      }
      return null;
    }

    return rowToAgent(data as AgentRow);
  } catch (error) {
    logger.error("Exception in getAgentForPreview", { agentId, error });
    return null;
  }
}

/**
 * Get agent statistics for the dashboard
 */
export async function getAgentStats(userId?: string, orgId?: string) {
  try {
    const supabase = await createClient();

    let resolvedUserId = userId;
    if (!resolvedUserId) {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { total: 0, active: 0, inactive: 0, training: 0, messages: 0, successRate: 98.2, successTrend: 2.1 };
      resolvedUserId = user.id;
    }

    let resolvedOrgId = orgId;
    if (!resolvedOrgId) {
      resolvedOrgId = await getActiveOrganizationId(supabase, resolvedUserId);
    }

    if (!resolvedOrgId) return { total: 0, active: 0, inactive: 0, training: 0, messages: 0, successRate: 98.2, successTrend: 2.1 };

    // Optimized: Only fetch id and status (already optimal)
    const { data: agents, error } = await supabase
      .from("agents")
      .select("id, status")
      .eq("organization_id", resolvedOrgId)
      .returns<{ id: string, status: AgentRow["status"] }[]>();

    if (error) {
      logger.error("Error fetching agent stats", { error: error.message });
      return { total: 0, active: 0, inactive: 0, training: 0, messages: 0, successRate: 98.2, successTrend: 2.1 };
    }

    const agentIds = agents?.map(a => a.id) || [];
    let messagesCount = 0;
    let successRate = 0;
    let successTrend = 0;

    if (agentIds.length > 0) {
      // 1. Messages Count
      const { count } = await supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .in("agent_id", agentIds);

      messagesCount = count || 0;

      // 2. Success Rate & Trend (Realtime)
      const { data: feedbackData } = await supabase
        .from("conversations")
        .select("feedback_rating, created_at")
        .in("agent_id", agentIds)
        .not("feedback_rating", "is", null)
        .order("created_at", { ascending: false })
        .limit(1000);

      if (feedbackData && feedbackData.length > 0) {
        // Overall success rate
        const positiveFeedback = feedbackData.filter(f => f.feedback_rating === 1).length;
        successRate = (positiveFeedback / feedbackData.length) * 100;

        // Calculate trend (last 7 days vs previous 7 days)
        const now = new Date();
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

        const thisWeekFeedback = feedbackData.filter(f => f.created_at && new Date(f.created_at) >= sevenDaysAgo);
        const lastWeekFeedback = feedbackData.filter(f => {
          if (!f.created_at) return false;
          const createdAt = new Date(f.created_at);
          return createdAt >= fourteenDaysAgo && createdAt < sevenDaysAgo;
        });

        const thisWeekRate = thisWeekFeedback.length > 0
          ? (thisWeekFeedback.filter(f => f.feedback_rating === 1).length / thisWeekFeedback.length) * 100
          : successRate; // Fallback to current rate if no feedback this week

        const lastWeekRate = lastWeekFeedback.length > 0
          ? (lastWeekFeedback.filter(f => f.feedback_rating === 1).length / lastWeekFeedback.length) * 100
          : successRate; // Fallback to current rate if no feedback last week

        successTrend = thisWeekRate - lastWeekRate;
      } else {
        // Fallback for demo/new accounts
        successRate = 98.2;
        successTrend = 2.1;
      }
    }

    const stats = {
      total: agents?.length || 0,
      active: agents?.filter((a) => a.status === "active").length || 0,
      inactive: agents?.filter((a) => a.status === "inactive").length || 0,
      training: agents?.filter((a) => a.status === "training").length || 0,
      messages: messagesCount,
      successRate: parseFloat(successRate.toFixed(1)),
      successTrend: parseFloat(successTrend.toFixed(1)),
    };

    return stats;
  } catch (error) {
    logger.error("Exception in getAgentStats", { error });
    return { total: 0, active: 0, inactive: 0, training: 0, messages: 0, successRate: 98.2, successTrend: 2.1 };
  }
}

// ✅ FIXED: Create a new agent
// Now includes website_url field required by the database schema
// AND enforces organization_id ownership
export async function createAgent(data: {
  name: string;
  websiteUrl: string;
  role: "sales" | "support" | "training" | "custom";
  settings?: Partial<AgentSettings>;
}): Promise<{ success: boolean; agentId?: string; error?: string }> {
  // ✅ VALIDATION: Basic inputs
  if (!data.name || typeof data.name !== 'string' || data.name.trim().length < 2 || data.name.trim().length > 100) {
    return { success: false, error: "Agent name must be between 2 and 100 characters." };
  }

  let validWebsiteUrl = data.websiteUrl;
  if (!validWebsiteUrl || typeof validWebsiteUrl !== 'string') {
    return { success: false, error: "Website URL is required." };
  }

  const {
    isValidAgentRole,
    isValidPersona,
    isValidTone,
    isValidInstructions,
    isValidEmail,
    validateAndSanitizeUrl,
    isValidCrmType
  } = await import("@/lib/utils/validation");

  try {
    validWebsiteUrl = validateAndSanitizeUrl(validWebsiteUrl);
  } catch {
    return { success: false, error: "Invalid website URL provided." };
  }

  if (!isValidAgentRole(data.role)) {
    return { success: false, error: "Invalid agent role selected" };
  }

  // ✅ VALIDATION: Settings
  if (data.settings?.persona && !isValidPersona(data.settings.persona)) {
    return { success: false, error: "Persona description is too short (min 10 characters)" };
  }

  if (data.settings?.tone && !isValidTone(data.settings.tone)) {
    return { success: false, error: "Tone setting must be between 2-100 characters" };
  }

  if (data.settings?.customInstructions && !isValidInstructions(data.settings.customInstructions)) {
    return { success: false, error: "Custom instructions are too short (min 20 characters)" };
  }

  if (data.settings?.webhookUrl) {
    try {
      validateAndSanitizeUrl(data.settings.webhookUrl);
    } catch (urlErr: any) {
      return { success: false, error: `Invalid webhook URL: ${urlErr.message}` };
    }
  }

  if (data.settings?.crmType && !isValidCrmType(data.settings.crmType)) {
    return { success: false, error: "Invalid CRM type selected" };
  }

  try {
    validateAndSanitizeUrl(data.websiteUrl);
  } catch (err: any) {
    return { success: false, error: err.message || "Invalid website URL" };
  }
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    // 1. Determine Organization Context
    const cookieStore = await cookies();
    let orgId = cookieStore.get("active_org_id")?.value;

    // Validate membership if orgId from cookie is present
    if (orgId) {
      const { data: membership } = await supabase
        .from("organization_members" as any)
        .select("organization_id")
        .eq("organization_id", orgId)
        .eq("user_id", user.id)
        .maybeSingle(); // Use maybeSingle to avoid error if not found

      if (!membership) {
        logger.warn("Active org cookie invalid or user not member, falling back", { orgId });
        orgId = undefined; // Invalidate so we fall back to personal org
      }
    }

    // Fallback to personal org if no cookie or validation failed
    if (!orgId) {
      const { ensurePersonalOrganization } = await import("./organization");
      orgId = (await ensurePersonalOrganization()) || undefined;
    }

    if (!orgId) {
      return { success: false, error: "No organization found context found." };
    }

    // 2. Check Subscription Limits
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan_tier")
      .eq("id", user.id)
      .single();

    const limits = await getSubscriptionLimits(profile?.plan_tier);

    // Count existing agents in this org
    const { count: currentAgentsCount } = await supabase
      .from("agents")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", orgId);

    if ((currentAgentsCount || 0) >= limits.maxAgents) {
      return {
        success: false,
        error: `You have reached the limit of ${limits.maxAgents} agent(s) for your ${profile?.plan_tier || 'free'} plan. Please upgrade to create more.`
      };
    }
    // 3. Create default settings
    const defaultSettings = getDefaultAgentSettings(validWebsiteUrl, data.role);

    // Fetch branding data if logoUrl or summary is missing
    let brandingData: any = {};
    if (!data.settings?.logoUrl || !data.settings?.summary) {
      try {
        const { fetchWebsiteBranding } = await import("@/lib/services/branding");
        brandingData = await fetchWebsiteBranding(data.websiteUrl);
        logger.info("Successfully fetched branding during agent creation", {
          url: data.websiteUrl,
          hasLogo: !!brandingData.logoUrl,
          hasDescription: !!brandingData.description
        });
      } catch (e) {
        logger.warn("Failed to fetch branding during agent creation", { error: e });
      }
    }

    // Merge with user settings
    const settings: AgentSettings = {
      ...defaultSettings,
      // Apply branding data if available and not overridden by user
      summary: brandingData.description || defaultSettings.summary,
      logoUrl: brandingData.logoUrl || defaultSettings.logoUrl,
      primaryColor: brandingData.primaryColor || defaultSettings.primaryColor,
      secondaryColor: brandingData.secondaryColor || defaultSettings.secondaryColor,
      backgroundColor: brandingData.backgroundColor || defaultSettings.backgroundColor,
      fontFamily: brandingData.fontFamily || defaultSettings.fontFamily,
      ...data.settings,
      name: data.name,
      url: data.websiteUrl,
      role: data.role,
    };

    // ✅ FIXED: Include website_url field required by database schema
    const insertData: AgentInsert = {
      user_id: user.id, // Still track creator
      organization_id: orgId, // NEW: Org Ownership
      name: data.name.trim(),
      role: data.role,
      website_url: validWebsiteUrl,
      status: "active",
      settings: settings as unknown as Json,
    } satisfies AgentInsert;

    const { data: agent, error } = await supabase
      .from("agents")
      .insert(insertData)
      .select()
      .single<AgentRow>();

    if (error) {
      logger.error("Error creating agent", { error: error.message });
      return { success: false, error: error.message };
    }

    if (!agent) {
      return { success: false, error: "No agent returned from database" };
    }

    logger.info("Agent created", { agentId: agent.id, userId: user.id, orgId });

    // 4. Log Activity for Realtime Feed
    try {
      await supabase.from("analytics_events").insert({
        event_type: "agent_created",
        agent_id: agent.id,
        user_id: user.id,
        metadata: {
          agent_name: agent.name,
          organization_id: orgId
        }
      });
    } catch (e) {
      logger.warn("Failed to log creation event", { error: e });
    }

    return { success: true, agentId: agent.id };
  } catch (error) {
    logger.error("Exception in createAgent", { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create agent",
    };
  }
}

/**
 * Check if the user is allowed to create a new agent based on their plan
 */
export async function checkAgentCreationStatus(): Promise<{ 
  allowed: boolean; 
  currentCount: number; 
  maxAgents: number; 
  planTier: string;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      return { allowed: false, currentCount: 0, maxAgents: 1, planTier: 'free', error: 'Authentication required' };
    }

    // 1. Get Organization context
    const cookieStore = await cookies();
    let orgId = cookieStore.get("active_org_id")?.value;

    if (!orgId) {
      const { ensurePersonalOrganization } = await import("./organization");
      orgId = (await ensurePersonalOrganization()) || undefined;
    }

    if (!orgId) {
      return { allowed: false, currentCount: 0, maxAgents: 1, planTier: 'free', error: 'No organization found' };
    }

    // 2. Get Profile & Plan
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan_tier")
      .eq("id", user.id)
      .single();

    const planTier = profile?.plan_tier || 'free';
    const limits = await getSubscriptionLimits(planTier);

    // 3. Count existing agents in this org
    const { count: currentAgentsCount } = await supabase
      .from("agents")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", orgId);

    const count = currentAgentsCount || 0;

    return {
      allowed: count < limits.maxAgents,
      currentCount: count,
      maxAgents: limits.maxAgents,
      planTier: planTier
    };
  } catch (error) {
    logger.error("Error in checkAgentCreationStatus", { error });
    return { allowed: false, currentCount: 0, maxAgents: 1, planTier: 'free', error: 'Failed to verify limits' };
  }
}


/**
 * Update agent settings
 */
export async function updateAgentSettings(
  agentId: string,
  settings: Partial<AgentSettings>
): Promise<{ success: boolean; error?: string }> {
  const {
    isValidPersona,
    isValidTone,
    isValidInstructions,
    isValidEmail,
    validateAndSanitizeUrl,
    isValidCrmType
  } = await import("@/lib/utils/validation");

  if (settings?.persona !== undefined && !isValidPersona(settings.persona)) {
    return { success: false, error: "Persona description is too short (min 10 characters)" };
  }

  if (settings?.tone !== undefined && !isValidTone(settings.tone)) {
    return { success: false, error: "Tone setting must be between 2-100 characters" };
  }

  if (settings?.customInstructions !== undefined && !isValidInstructions(settings.customInstructions)) {
    return { success: false, error: "Custom instructions are too short (min 20 characters)" };
  }

  if (settings?.webhookUrl) {
    try {
      validateAndSanitizeUrl(settings.webhookUrl);
    } catch (urlErr: any) {
      return { success: false, error: `Invalid webhook URL: ${urlErr.message}` };
    }
  }

  if (settings?.crmType !== undefined && !isValidCrmType(settings.crmType)) {
    return { success: false, error: "Invalid CRM type selected" };
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    // Get existing agent
    const { data: existingAgent, error: fetchError } = await supabase
      .from("agents")
      .select("settings")
      .eq("id", agentId)
      .single<Pick<AgentRow, "settings">>();

    if (fetchError || !existingAgent) {
      return { success: false, error: "Agent not found" };
    }

    // Parse existing settings safely
    const currentSettings = parseAgentSettings(existingAgent.settings);

    // Merge with new settings
    const updatedSettings: AgentSettings = {
      ...currentSettings,
      ...settings,
    };

    // Prepare update data
    const updateData: AgentUpdate = {
      settings: updatedSettings as unknown as Json,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("agents")
      .update(updateData)
      .eq("id", agentId);

    if (error) {
      logger.error("Error updating agent settings", {
        error: error.message,
        agentId,
      });
      return { success: false, error: error.message };
    }

    logger.info("Agent settings updated", { agentId });

    revalidatePath("/dashboard");
    revalidatePath(`/dashboard/agent/${agentId}`);
    revalidatePath(`/agent-preview/${agentId}`);

    return { success: true };
  } catch (error) {
    logger.error("Exception in updateAgentSettings", { error });
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to update settings",
    };
  }
}

/**
 * Sync agent branding from its website URL
 */
export async function syncAgentBrandingAction(agentId: string) {
  try {
    const supabase = await createClient();
    const { data: agent, error: fetchError } = await supabase
      .from("agents")
      .select("website_url")
      .eq("id", agentId)
      .single();

    if (fetchError || !agent?.website_url) {
      return { success: false, error: "No website URL found for this agent" };
    }

    const { fetchWebsiteBranding } = await import("@/lib/services/branding");
    const branding = await fetchWebsiteBranding(agent.website_url);

    return { success: true, branding };
  } catch (error: any) {
    logger.error("Error syncing branding", { error: error.message });
    return { success: false, error: error.message };
  }
}

/**
 * Update agent name, role, and settings together
 */
export async function updateAgent(
  agentId: string,
  data: {
    name?: string;
    role?: "sales" | "support" | "training" | "custom";
    website_url?: string; // Added for validation
    settings?: Partial<AgentSettings>;
  }
): Promise<{ success: boolean; error?: string }> {
  // ✅ VALIDATION: Basic inputs
  if (data.name !== undefined && data.name.trim().length < 2) {
    return { success: false, error: "Agent name must be at least 2 characters" };
  }

  const {
    isValidAgentRole,
    isValidPersona,
    isValidTone,
    isValidInstructions,
    isValidEmail,
    validateAndSanitizeUrl,
    isValidCrmType
  } = await import("@/lib/utils/validation");

  if (data.role !== undefined && !isValidAgentRole(data.role)) {
    return { success: false, error: "Invalid agent role selected" };
  }

  if (data.settings?.persona !== undefined && !isValidPersona(data.settings.persona)) {
    return { success: false, error: "Persona description is too short (min 10 characters)" };
  }

  if (data.settings?.tone !== undefined && !isValidTone(data.settings.tone)) {
    return { success: false, error: "Tone setting must be between 2-100 characters" };
  }

  if (data.settings?.customInstructions !== undefined && !isValidInstructions(data.settings.customInstructions)) {
    return { success: false, error: "Custom instructions are too short (min 20 characters)" };
  }

  if (data.settings?.webhookUrl) {
    try {
      validateAndSanitizeUrl(data.settings.webhookUrl);
    } catch (urlErr: any) {
      return { success: false, error: `Invalid webhook URL: ${urlErr.message}` };
    }
  }

  if (data.settings?.crmType !== undefined && !isValidCrmType(data.settings.crmType)) {
    return { success: false, error: "Invalid CRM type selected" };
  }

  let validWebsiteUrl = data.website_url;
  if (data.website_url !== undefined) {
    if (typeof data.website_url !== 'string' || data.website_url.trim() === '') {
      return { success: false, error: "Website URL cannot be empty." };
    }
    try {
      validWebsiteUrl = validateAndSanitizeUrl(data.website_url);
    } catch {
      return { success: false, error: "Invalid website URL provided." };
    }
  }

  if (data.name !== undefined) {
    if (typeof data.name !== 'string' || data.name.trim().length < 2 || data.name.trim().length > 100) {
      return { success: false, error: "Agent name must be between 2 and 100 characters." };
    }
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    // Get existing agent settings
    const { data: existingAgent, error: fetchError } = await supabase
      .from("agents")
      .select("settings, name, role")
      .eq("id", agentId)
      .single<Pick<AgentRow, "settings" | "name" | "role">>();

    if (fetchError || !existingAgent) {
      return { success: false, error: "Agent not found" };
    }

    const currentSettings = parseAgentSettings(existingAgent.settings);
    const updatedSettings: AgentSettings = {
      ...currentSettings,
      ...(data.settings || {}),
      // Keep name in settings in sync
      ...(data.name ? { name: data.name } : {}),
      ...(data.role ? { role: data.role } : {}),
    };

    const updates: AgentUpdate = {
      ...(data.name ? { name: data.name.trim() } : {}),
      ...(data.role ? { role: data.role } : {}),
      ...(validWebsiteUrl ? { website_url: validWebsiteUrl } : {}),
      settings: updatedSettings as unknown as Json,
      updated_at: new Date().toISOString(),
    };

    const { error: updateError } = await supabase
      .from("agents")
      .update(updates)
      .eq("id", agentId);

    if (updateError) {
      logger.error("Error updating agent", { error: updateError.message, agentId });
      return { success: false, error: updateError.message };
    }

    logger.info("Agent updated", { agentId });
    revalidatePath("/dashboard");
    revalidatePath(`/dashboard/agent/${agentId}`);
    revalidatePath(`/agent-preview/${agentId}`);

    return { success: true };
  } catch (error) {
    logger.error("Exception in updateAgent", { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update agent",
    };
  }
}

/**
 * ✅ FIXED: Update agent status (removed duplicate)
 */
export async function updateAgentStatus(
  agentId: string,
  status: "active" | "inactive" | "training"
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const updateData: AgentUpdate = { status };

    const { error } = await supabase
      .from("agents")
      .update(updateData)
      .eq("id", agentId);

    if (error) {
      logger.error("Error updating agent status", {
        error: error.message,
        agentId,
      });
      return { success: false, error: error.message };
    }

    logger.info("Agent status updated", { agentId, status });

    revalidatePath("/dashboard");

    return { success: true };
  } catch (error) {
    logger.error("Exception in updateAgentStatus", { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update status",
    };
  }
}

/**
 * ✅ FIXED: Delete an agent (removed duplicate)
 */
export async function deleteAgent(agentId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    const { error } = await supabase.from("agents").delete().eq("id", agentId);

    if (error) {
      logger.error("Error deleting agent", {
        error: error.message,
        agentId,
      });
      return { success: false, error: error.message };
    }

    logger.info("Agent deleted", { agentId });

    // Log Delete Activity
    try {
      await supabase.from("analytics_events").insert({
        event_type: "agent_deleted",
        user_id: user.id,
        agent_id: agentId,
        metadata: {
          agent_id: agentId,
          note: "Agent was permanently deleted"
        }
      });
    } catch (e) {
      logger.warn("Failed to log deletion event", { error: e });
    }

    revalidatePath("/dashboard");

    return { success: true };
  } catch (error) {
    logger.error("Exception in deleteAgent", { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete agent",
    };
  }
}

/**
 * Archive an agent (sets status to inactive)
 */
export async function archiveAgent(agentId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return { success: false, error: "Unauthorized" };

    const { error } = await supabase
      .from("agents")
      .update({ status: "archived" }) // Align with frontend filtering for real-time removal
      .eq("id", agentId)
      // Implicitly scoped by RLS to user/org
      ;

    if (error) {
      logger.error("Error archiving agent", { error: error.message, agentId });
      return { success: false, error: error.message };
    }

    revalidatePath("/dashboard"); // Revalidate dashboard for status change

    return { success: true };
  } catch (error) {
    logger.error("Exception in archiveAgent", { error });
    return { success: false, error: "Failed to archive agent" };
  }
}

/**
 * ✅ FIXED: Duplicate an agent
 * Now includes website_url field from the original agent
 */
export async function duplicateAgent(agentId: string): Promise<{
  success: boolean;
  agentId?: string;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    // Fetch original agent
    const { data: original, error: fetchError } = await supabase
      .from("agents")
      .select("id, name, website_url, role, settings, organization_id") // Include organization_id
      .eq("id", agentId)
      .single<AgentRow>();

    if (fetchError || !original) {
      return { success: false, error: "Agent not found" };
    }

    // Create copy with website_url from original
    const insertData: AgentInsert = {
      user_id: user.id,
      organization_id: original.organization_id, // Inherit organization_id
      name: `${original.name} (Copy)`,
      website_url: original.website_url,
      role: original.role,
      status: "inactive", // Start as inactive
      settings: original.settings,
    };

    const { data: newAgent, error: insertError } = await supabase
      .from("agents")
      .insert(insertData)
      .select()
      .single<AgentRow>();

    if (insertError || !newAgent) {
      logger.error("Error duplicating agent", { error: insertError?.message });
      return { success: false, error: "Failed to duplicate agent" };
    }

    // Log Duplicate Activity
    try {
      await supabase.from("analytics_events").insert({
        event_type: "agent_created", // Duplication is also a creation
        agent_id: newAgent.id,
        user_id: user.id,
        metadata: {
          agent_name: newAgent.name,
          organization_id: newAgent.organization_id,
          source: "duplication"
        }
      });
    } catch (e) {
      logger.warn("Failed to log duplication event", { error: e });
    }

    revalidatePath("/dashboard");

    return { success: true, agentId: newAgent.id };
  } catch (error) {
    logger.error("Exception in duplicateAgent", { error });
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to duplicate agent",
    };
  }
}

/**
 * Get traffic data for analytics
 */
export async function getTrafficData() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    // Mock data for dev/unauth
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - i));
      let formattedDate = "";
      try {
        formattedDate = date.toISOString().split("T")[0];
      } catch {
        formattedDate = new Date().toISOString().split("T")[0];
      }
      return {
        day: date.toLocaleDateString("en-US", { weekday: "short" }),
        count: Math.floor(Math.random() * 50) + 10,
        date: formattedDate,
      };
    });
  }

  // Get active org
  const orgId = await getActiveOrganizationId(supabase, user.id);
  if (!orgId) return [];

  // Get agents for this org
  const { data: agents } = await supabase
    .from("agents")
    .select("id")
    .eq("organization_id", orgId);

  const agentIds = agents?.map(a => a.id) || [];

  if (agentIds.length === 0) return [];

  // Fetch analytics events for last 7 days for these agents
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const { data, error } = await supabase
    .from("analytics_events")
    .select("created_at")
    .in("agent_id", agentIds)
    .gte("created_at", sevenDaysAgo.toISOString())
    .order("created_at", { ascending: false })
    .limit(5000);

  if (error || !data) {
    return [];
  }

  // Aggregate by day
  const dayCounts = new Map<string, number>();
  const days: any[] = [];

  // Init last 7 days
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    let dateKey = "";
    try {
      dateKey = d.toISOString().split("T")[0];
    } catch {
      dateKey = new Date().toISOString().split("T")[0];
    }
    const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
    dayCounts.set(dateKey, 0);
    days.push({ day: dayName, date: dateKey, count: 0 });
  }

  data.forEach((event: any) => {
    if (!event.created_at) return;
    const dateKey = event.created_at.split("T")[0];
    if (dayCounts.has(dateKey)) {
      dayCounts.set(dateKey, (dayCounts.get(dateKey) || 0) + 1);
    }
  });

  return days.map((d) => ({
    ...d,
    count: dayCounts.get(d.date) || 0,
  }));
}

/**
 * Get stats for a single agent
 */
export async function getSingleAgentStats(agentId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      totalMessages: 0,
      lastActive: null,
    };
  }

  // ✅ FIXED: Count from 'conversations' table
  const { count } = await supabase
    .from("conversations")
    .select("*", { count: "exact", head: true })
    .eq("agent_id", agentId);

  // Get last active time from conversations
  const { data: lastConv } = await supabase
    .from("conversations")
    .select("created_at")
    .eq("agent_id", agentId)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  return {
    totalMessages: (count || 0) * 2, // x2 for User + Assistant
    lastActive: (lastConv as any)?.created_at || null,
  };
}

/**
 * Get conversations for an agent
 */
export async function getAgentConversations(agentId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from("conversations")
    .select("id, user_message, assistant_response, created_at")
    .eq("agent_id", agentId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    logger.error("Error fetching conversations", { error: error.message, agentId });
    return [];
  }

  // Flat-map each conversation row into a user message + assistant message pair
  return data.flatMap((conv: any) => [
    {
      id: `${conv.id}_user`,
      role: "user",
      content: conv.user_message || "",
      timestamp: conv.created_at,
    },
    {
      id: `${conv.id}_assistant`,
      role: "assistant",
      content: conv.assistant_response || "",
      timestamp: conv.created_at,
    }
  ]);
}

/**
 * Get recent activity for the dashboard
 */
export async function getRecentActivity(userId?: string, orgId?: string) {
  try {
    const supabase = await createClient();

    let resolvedUserId = userId;
    if (!resolvedUserId) {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        // Return mock data for unauthenticated users
        return [
          {
            id: "1",
            type: "agent_created",
            agentName: "Support Bot",
            timestamp: new Date().toISOString(),
            description: "New agent created",
          },
          {
            id: "2",
            type: "message_sent",
            agentName: "Sales Assistant",
            timestamp: new Date(Date.now() - 3600000).toISOString(),
            description: "Conversation started",
          },
        ];
      }
      resolvedUserId = user.id;
    }

    let resolvedOrgId = orgId;
    if (!resolvedOrgId) {
      resolvedOrgId = await getActiveOrganizationId(supabase, resolvedUserId);
    }

    if (!resolvedOrgId) return [];

    // Get agents for this org to filter events
    const { data: orgAgents } = await supabase
      .from("agents")
      .select("id")
      .eq("organization_id", resolvedOrgId);

    const orgAgentIds = orgAgents?.map(a => a.id) || [];

    if (orgAgentIds.length === 0) return [];

    // Fetch recent analytics events for these agents
    const { data, error } = await supabase
      .from("analytics_events")
      .select("id, event_type, agent_id, created_at, metadata")
      .in("agent_id", orgAgentIds)
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) {
      logger.error("Error fetching recent activity", { error: error.message });
      return [];
    }

    // Get agent names for the events (with proper type filtering)
    const agentIds = [
      ...new Set(
        data
          ?.map((e) => e.agent_id)
          .filter((id): id is string => id !== null) || []
      ),
    ];

    const { data: agents } =
      agentIds.length > 0
        ? await supabase.from("agents").select("id, name").in("id", agentIds)
        : { data: null };

    const agentMap = new Map(agents?.map((a) => [a.id, a.name]) || []);

    // Format activity data
    return (data || []).map((event) => ({
      id: event.id,
      type: event.event_type,
      agentName: event.agent_id
        ? agentMap.get(event.agent_id) || "Unknown Agent"
        : "System",
      timestamp: event.created_at,
      description: getActivityDescription(event.event_type, event.metadata),
    }));
  } catch (error) {
    logger.error("Exception in getRecentActivity", { error });
    return [];
  }
}

/**
 * Get all analytics events
 */
export async function getAnalyticsEvents(orgId?: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return [];

  let resolvedOrgId = orgId;
  if (!resolvedOrgId) {
    resolvedOrgId = await getActiveOrganizationId(supabase, user.id);
  }
  if (!resolvedOrgId) return [];

  const { data: agents } = await supabase
    .from("agents")
    .select("id")
    .eq("organization_id", resolvedOrgId);

  const agentIds = agents?.map(a => a.id) || [];
  if (agentIds.length === 0) return [];

  const { data, error: _error } = await supabase
    .from("analytics_events")
    .select("id, event_type, created_at, metadata")
    .in("agent_id", agentIds)
    .order("created_at", { ascending: false })
    .limit(100);

  return data || [];
}

/**
 * Helper function to generate activity descriptions
 */
function getActivityDescription(eventType: string, metadata: any): string {
  const agentName = metadata?.agent_name ? `<strong>${metadata.agent_name}</strong>` : "Agent";

  const descriptions: Record<string, string> = {
    agent_created: `New agent ${agentName} created`,
    agent_updated: `Settings updated for ${agentName}`,
    agent_deleted: `Agent ${agentName} deleted`,
    message_sent: `New conversation with ${agentName}`,
    conversation_started: `New conversation with ${agentName}`,
    lead_captured: `New lead captured by ${agentName}`,
    feedback_received: `Received ${metadata?.rating === 1 ? 'positive' : 'negative'} feedback for ${agentName}`,
  };

  return descriptions[eventType] || "Activity recorded";
}

/**
 * Get user profile
 * Alias for getUserProfile for consistency with other pages
 */
export async function getProfile(userId?: string) {
  return getUserProfile(userId);
}

/**
 * Get billing usage statistics
 */
export async function getBillingUsage(): Promise<{
  agentsCount: number;
  conversationsCount: number;
  planLimit: { agents: number; conversations: number };
  isPro: boolean;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        agentsCount: 0,
        conversationsCount: 0,
        planLimit: { agents: 1, conversations: 2000 },
        isPro: false,
      };
    }

    // Get user profile to check plan tier
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan_tier")
      .eq("id", user.id)
      .single();

    const limits = await getSubscriptionLimits(profile?.plan_tier);
    const isPro = profile?.plan_tier !== "free" && profile?.plan_tier !== null;

    // Get agents count
    const { count: agentsCount } = await supabase
      .from("agents")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id);

    // Get conversations count (this month)
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const { count: conversationsCount } = await supabase
      .from("conversations")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("created_at", startOfMonth.toISOString());

    return {
      agentsCount: agentsCount || 0,
      conversationsCount: conversationsCount || 0,
      planLimit: {
        agents: limits.maxAgents,
        conversations: limits.maxConversations
      },
      isPro,
    };
  } catch (error) {
    logger.error("Error getting billing usage", { error });
    return {
      agentsCount: 0,
      conversationsCount: 0,
      planLimit: { agents: 1, conversations: 2000 },
      isPro: false,
    };
  }
}

/**
 * Add payment method
 */
export async function addPaymentMethod(
  paymentToken: string,
  last4: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    // ✅ NEW: Validate payment token format (Stripe tokens usually start with tok_ or src_ or pm_)
    if (!paymentToken || typeof paymentToken !== 'string' || paymentToken.length < 10) {
      return { success: false, error: "Invalid payment token provided" };
    }

    // Check if Stripe is configured
    if (!process.env.STRIPE_SECRET_KEY) {
      logger.warn("Stripe not configured, skipping payment method addition");
      // In development, just update the profile without Stripe
      await supabase
        .from("profiles")
        .update({
          plan_tier: "pro",
          subscription_status: "active",
        } as any)
        .eq("id", user.id);

      revalidatePath("/dashboard/billing");
      return { success: true };
    }

    // Try to use Stripe if available (but don't fail if package is missing)
    try {
      // Use getStripe function which handles missing package gracefully
      let getStripe;
      try {
        const stripeModule = await import("@/lib/stripe");
        getStripe = stripeModule.getStripe;
      } catch (importError: any) {
        // If it's just a missing module, we can mock it with a null returner
        if (importError?.code === 'MODULE_NOT_FOUND' || importError?.message?.includes('resolve')) {
          getStripe = async () => null;
        } else {
          // If it's a real error (e.g. syntax error in stripe.ts), we should probably know
          logger.error("Failed to import Stripe module", { error: importError });
          throw importError;
        }
      }
      const stripe = await getStripe();

      if (stripe) {
        // Get or create Stripe customer
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("stripe_customer_id, email")
          .eq("id", user.id)
          .single();

        if (profileError || !profile) {
          logger.error("Profile not found for Stripe customer creation", { userId: user.id });
          return { success: false, error: "User profile not found" };
        }

        let customerId = profile?.stripe_customer_id;

        if (!customerId) {
          try {
            // Create Stripe customer
            const customer = await stripe.customers.create({
              email: user.email || profile.email || undefined,
              metadata: {
                supabase_user_id: user.id,
              },
            });
            customerId = customer.id;

            // Save customer ID to profile
            const { error: updateError } = await supabase
              .from("profiles")
              .update({ stripe_customer_id: customerId })
              .eq("id", user.id);

            if (updateError) {
              logger.error("Failed to update profile with customer ID", { error: updateError, userId: user.id });
              // We have the customer ID, so we can continue, but the link is missing
            }
          } catch (customerError) {
            logger.error("Failed to create Stripe customer", { error: customerError, userId: user.id });
            throw new Error("Could not initialize payment account. Please contact support.");
          }
        }

        try {
          // Attach payment method to customer
          await stripe.paymentMethods.attach(paymentToken, {
            customer: customerId,
          });

          // Set as default payment method
          await stripe.customers.update(customerId, {
            invoice_settings: {
              default_payment_method: paymentToken,
            },
          });
        } catch (attachError) {
          logger.error("Failed to attach payment method to Stripe customer", { error: attachError, customerId });
          throw new Error("Failed to link payment method. Please check your card details.");
        }
      }
    } catch (stripeError: any) {
      // Handle both module not found and other Stripe errors
      if (stripeError?.code === "MODULE_NOT_FOUND" || stripeError?.message?.includes("Can't resolve")) {
        logger.warn("Stripe package not installed, skipping Stripe operations");
      } else {
        logger.error("Error with Stripe operations", { error: stripeError });
        return { success: false, error: stripeError.message };
      }
      // Still upgrade the user even if Stripe is not available (dev mode)
    }

    // Update profile - upgrade to pro
    await supabase
      .from("profiles")
      .update({
        plan_tier: "pro",
        subscription_status: "active",
      } as any)
      .eq("id", user.id);

    logger.info("Payment method added", { userId: user.id, last4 });
    revalidatePath("/dashboard/billing");

    return { success: true };
  } catch (error) {
    logger.error("Error adding payment method", { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to add payment method",
    };
  }
}

/**
 * Remove payment method
 */
export async function removePaymentMethod(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required" };
    }

    // Get profile with Stripe customer ID
    const { data: profile } = await supabase
      .from("profiles")
      .select("stripe_customer_id, stripe_subscription_id")
      .eq("id", user.id)
      .single();

    // Handle Stripe operations if configured
    if (process.env.STRIPE_SECRET_KEY) {
      try {
        // Use getStripe function which handles missing package gracefully
        let getStripe;
        try {
          const stripeModule = await import("@/lib/stripe");
          getStripe = stripeModule.getStripe;
        } catch (importError: any) {
          if (importError?.code === 'MODULE_NOT_FOUND' || importError?.message?.includes('resolve')) {
            getStripe = async () => null;
          } else {
            logger.error("Failed to import Stripe module during removal", { error: importError });
            throw importError;
          }
        }
        const stripe = await getStripe();

        if (stripe) {

          // Cancel subscription if exists
          if (profile?.stripe_subscription_id) {
            try {
              await stripe.subscriptions.cancel(profile.stripe_subscription_id);
            } catch (error) {
              logger.warn("Error canceling subscription", { error });
              // Continue even if cancellation fails
            }
          }

          // Remove default payment method from customer
          if (profile?.stripe_customer_id) {
            try {
              await stripe.customers.update(profile.stripe_customer_id, {
                invoice_settings: {
                  default_payment_method: null as any,
                },
              });
            } catch (error) {
              logger.warn("Error removing payment method from Stripe", { error });
              // Continue even if removal fails
            }
          }
        }
      } catch (error: any) {
        // Handle both module not found and other Stripe errors
        if (error?.code === "MODULE_NOT_FOUND" || error?.message?.includes("Can't resolve")) {
          logger.warn("Stripe package not installed, skipping Stripe operations");
        } else {
          logger.warn("Stripe not available", { error });
        }
      }
    }

    // Update profile - downgrade to free
    await supabase
      .from("profiles")
      .update({
        plan_tier: "free",
        subscription_status: "canceled",
        stripe_subscription_id: null,
      } as any)
      .eq("id", user.id);

    logger.info("Payment method removed", { userId: user.id });
    revalidatePath("/dashboard/billing");

    return { success: true };
  } catch (error) {
    logger.error("Error removing payment method", { error });
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to remove payment method",
    };
  }
}

/**
 * ✅ FIXED: Create Agent + Ingest Content (Wrapper for UI)
 * Ensures backward compatibility with "createAgentJson" expectation
 */
export async function createAgentJson(data: {
  name: string;
  url: string;
  role: string;
  tone: string;
}) {
  logger.info("createAgentJson called", { data });

  // 1. Create the agent in DB
  const result = await createAgent({
    name: data.name,
    websiteUrl: data.url,
    role: data.role as any,
    settings: {
      tone: data.tone,
      matchThreshold: 0.5, // Default for good matching
    },
  });

  if (!result.success || !result.agentId) {
    return result;
  }

  // 2. Trigger Ingestion (Backend Brain)
  // We trigger this in the background so the user gets a "ready" agent immediately,
  // matching their request to "analyze and ingest" without waiting for the full process again.
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    // Run ingestion directly (Server Action / Node environment) but don't await the full result
    ingestWebsiteHandler({
      url: data.url,
      userId: user?.id,
      maxPages: 50, // ✅ Updated to 50 based on user request ("almost all")
      forceRefresh: true,
      useBrowser: true
    }).catch(e => {
      logger.error("Background ingestion failed", { error: e, agentId: result.agentId });
    });

    logger.info("Ingestion triggered for new agent", { agentId: result.agentId });
  } catch (e) {
    logger.error("Failed to trigger background ingestion", { error: e });
  }

  return result;
}
