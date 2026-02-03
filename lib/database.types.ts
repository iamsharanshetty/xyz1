// lib/database.types.ts - UPDATED VERSION with Analytics Events Table
export type Json =
    | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[];

export interface Database {
    public: {
        Tables: {
            profiles: {
                Row: {
                    id: string;
                    email: string;
                    full_name: string | null;
                    avatar_url: string | null;
                    company: string | null;
                    website: string | null;
                    domain_occupation: string | null;
                    project_idea: string | null;
                    referral_source: string | null;
                    onboarding_completed: boolean;
                    onboarding_answers: Json | null;
                    plan_tier: string;
                    subscription_status: string;
                    stripe_customer_id?: string | null;
                    stripe_subscription_id?: string | null;
                    created_at: string;
                };
                Insert: {
                    id: string;
                    email: string;
                    full_name?: string | null;
                    avatar_url?: string | null;
                    company?: string | null;
                    website?: string | null;
                    domain_occupation?: string | null;
                    project_idea?: string | null;
                    referral_source?: string | null;
                    onboarding_completed?: boolean;
                    onboarding_answers?: Json | null;
                    plan_tier?: string;
                    subscription_status?: string;
                    created_at?: string;
                    stripe_customer_id?: string | null;
                    stripe_subscription_id?: string | null;
                };
                Update: {
                    id?: string;
                    email?: string;
                    full_name?: string | null;
                    avatar_url?: string | null;
                    company?: string | null;
                    website?: string | null;
                    domain_occupation?: string | null;
                    project_idea?: string | null;
                    referral_source?: string | null;
                    onboarding_completed?: boolean;
                    onboarding_answers?: Json | null;
                    plan_tier?: string;
                    subscription_status?: string;
                    created_at?: string;
                    stripe_customer_id?: string | null;
                    stripe_subscription_id?: string | null;
                };
                Relationships: [];
            };
            agents: {
                Row: {
                    id: string;
                    created_at: string;
                    user_id: string;
                    name: string;
                    role: string;
                    status: string;
                    settings: Json;
                    updated_at: string;
                    website_url: string;
                    organization_id: string;
                    system_prompt: string | null;
                    metadata: Json | null;
                };
                Insert: {
                    id?: string;
                    created_at?: string;
                    user_id: string;
                    organization_id?: string;
                    name: string;
                    role: string;
                    status?: string;
                    settings?: Json;
                    updated_at?: string;
                    website_url: string;
                    system_prompt?: string | null;
                    metadata?: Json | null;
                };
                Update: {
                    id?: string;
                    created_at?: string;
                    user_id?: string;
                    organization_id?: string;
                    name?: string;
                    role?: string;
                    status?: string;
                    settings?: Json;
                    updated_at?: string;
                    website_url?: string;
                    system_prompt?: string | null;
                    metadata?: Json | null;
                };
                Relationships: [];
            };
            website_embeddings: {
                Row: {
                    content: string;
                    created_at: string;
                    embedding: string;
                    id: string; // ✅ Changed from number to string (UUID)
                    metadata: Json;
                    page_url: string;
                    website_url: string;
                };
                Insert: {
                    content: string;
                    created_at?: string;
                    embedding: string;
                    id?: string; // ✅ Changed from number to string (UUID)
                    metadata?: Json;
                    page_url: string;
                    website_url: string;
                };
                Update: {
                    content?: string;
                    created_at?: string;
                    embedding?: string;
                    id?: string; // ✅ Changed from number to string (UUID)
                    metadata?: Json;
                    page_url?: string;
                    website_url?: string;
                };
                Relationships: [];
            };
            conversations: {
                Row: {
                    id: string;
                    agent_id: string;
                    user_message: string;
                    assistant_response: string;
                    created_at: string;
                    metadata: Json;
                    feedback_rating: number | null;
                    feedback_comment: string | null;
                    feedback_submitted_at: string | null;
                };
                Insert: {
                    id: string;
                    agent_id: string;
                    user_message: string;
                    assistant_response: string;
                    created_at?: string;
                    metadata?: Json;
                    feedback_rating?: number | null;
                    feedback_comment?: string | null;
                    feedback_submitted_at?: string | null;
                };
                Update: {
                    id?: string;
                    agent_id?: string;
                    user_message?: string;
                    assistant_response?: string;
                    created_at?: string;
                    metadata?: Json;
                    feedback_rating?: number | null;
                    feedback_comment?: string | null;
                    feedback_submitted_at?: string | null;
                };
                Relationships: [
                    {
                        foreignKeyName: "conversations_agent_id_fkey";
                        columns: ["agent_id"];
                        referencedRelation: "agents";
                        referencedColumns: ["id"];
                    }
                ];
            };
            leads: {
                Row: {
                    id: string;
                    agent_id: string;
                    conversation_id: string | null;
                    name: string | null;
                    email: string | null;
                    phone: string | null;
                    company: string | null;
                    interest: string | null;
                    captured_at: string;
                    status: string;
                    metadata: Json;
                    sent_to_webhook: boolean;
                    webhook_sent_at: string | null;
                    email_sent: boolean;
                    email_sent_at: string | null;
                    crm_synced: boolean;
                    crm_sync_id: string | null;
                    crm_synced_at: string | null;
                };
                Insert: {
                    id?: string;
                    agent_id: string;
                    conversation_id?: string | null;
                    name?: string | null;
                    email?: string | null;
                    phone?: string | null;
                    company?: string | null;
                    interest?: string | null;
                    captured_at?: string;
                    status?: string;
                    metadata?: Json;
                    sent_to_webhook?: boolean;
                    webhook_sent_at?: string | null;
                    email_sent?: boolean;
                    email_sent_at?: string | null;
                    crm_synced?: boolean;
                    crm_sync_id?: string | null;
                    crm_synced_at?: string | null;
                };
                Update: {
                    id?: string;
                    agent_id?: string;
                    conversation_id?: string | null;
                    name?: string | null;
                    email?: string | null;
                    phone?: string | null;
                    company?: string | null;
                    interest?: string | null;
                    captured_at?: string;
                    status?: string;
                    metadata?: Json;
                    sent_to_webhook?: boolean;
                    webhook_sent_at?: string | null;
                    email_sent?: boolean;
                    email_sent_at?: string | null;
                    crm_synced?: boolean;
                    crm_sync_id?: string | null;
                    crm_synced_at?: string | null;
                };
                Relationships: [
                    {
                        foreignKeyName: "leads_agent_id_fkey";
                        columns: ["agent_id"];
                        referencedRelation: "agents";
                        referencedColumns: ["id"];
                    },
                    {
                        foreignKeyName: "leads_conversation_id_fkey";
                        columns: ["conversation_id"];
                        referencedRelation: "conversations";
                        referencedColumns: ["id"];
                    }
                ];
            };
            // ' NEW: Analytics Events Table
            analytics_events: {
                Row: {
                    id: string;
                    event_type: string;
                    session_id: string | null;
                    user_id: string | null;
                    agent_id: string | null;
                    website_url: string | null;
                    metadata: Json | null;
                    created_at: string;
                };
                Insert: {
                    id?: string;
                    event_type: string;
                    session_id?: string | null;
                    user_id?: string | null;
                    agent_id?: string | null;
                    website_url?: string | null;
                    metadata?: Json | null;
                    created_at?: string;
                };
                Update: {
                    id?: string;
                    event_type?: string;
                    session_id?: string | null;
                    user_id?: string | null;
                    agent_id?: string | null;
                    website_url?: string | null;
                    metadata?: Json | null;
                    created_at?: string;
                };
                Relationships: [];
            };
            // NEW: Scraping Progress Table
            scraping_progress: {
                Row: {
                    id: string;
                    job_id: string;
                    website_url: string;
                    agent_id: string | null;
                    user_id: string | null;
                    total_pages: number;
                    pages_scraped: number;
                    pages_processed: number;
                    status: 'pending' | 'scraping' | 'processing' | 'completed' | 'failed';
                    error_message: string | null;
                    created_at: string;
                    updated_at: string;
                    completed_at: string | null;
                };
                Insert: {
                    id?: string;
                    job_id: string;
                    website_url: string;
                    agent_id?: string | null;
                    user_id?: string | null;
                    total_pages?: number;
                    pages_scraped?: number;
                    pages_processed?: number;
                    status?: 'pending' | 'scraping' | 'processing' | 'completed' | 'failed';
                    error_message?: string | null;
                    created_at?: string;
                    updated_at?: string;
                    completed_at?: string | null;
                };
                Update: {
                    id?: string;
                    job_id?: string;
                    website_url?: string;
                    agent_id?: string | null;
                    user_id?: string | null;
                    total_pages?: number;
                    pages_scraped?: number;
                    pages_processed?: number;
                    status?: 'pending' | 'scraping' | 'processing' | 'completed' | 'failed';
                    error_message?: string | null;
                    created_at?: string;
                    updated_at?: string;
                    completed_at?: string | null;
                };
                Relationships: [
                    {
                        foreignKeyName: "scraping_progress_agent_id_fkey";
                        columns: ["agent_id"];
                        referencedRelation: "agents";
                        referencedColumns: ["id"];
                    },
                    {
                        foreignKeyName: "scraping_progress_user_id_fkey";
                        columns: ["user_id"];
                        referencedRelation: "profiles";
                        referencedColumns: ["id"];
                    }
                ];
            };
        };
        Views: {
            [_ in never]: never;
        };
        Functions: {
            match_website_content: {
                Args: {
                    query_embedding: string;
                    match_threshold: number;
                    match_count: number;
                    website_url_filter: string;
                };
                Returns: {
                    id: string;
                    content: string;
                    page_url: string;
                    similarity: number;
                    metadata: Json;
                }[];
            };
            // ' Analytics function for efficient date grouping
            get_conversations_by_day: {
                Args: {
                    p_agent_id: string;
                    p_start_date: string;
                };
                Returns: {
                    date: string;
                    count: number;
                }[];
            };
        };
        Enums: {
            [_ in never]: never;
        };
        CompositeTypes: {
            [_ in never]: never;
        };
    };
}
