export type Json =
    | string
    | number
    | boolean
    | null
    | { [key: string]: Json | undefined }
    | Json[]

export type Database = {
    // Allows to automatically instantiate createClient with right options
    // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
    __InternalSupabase: {
        PostgrestVersion: "14.1"
    }
    public: {
        Tables: {
            agents: {
                Row: {
                    created_at: string | null
                    id: string
                    metadata: Json | null
                    name: string
                    organization_id: string | null
                    role: string
                    settings: Json | null
                    status: string | null
                    system_prompt: string | null
                    updated_at: string | null
                    user_id: string
                    website_url: string
                }
                Insert: {
                    created_at?: string | null
                    id?: string
                    metadata?: Json | null
                    name: string
                    organization_id?: string | null
                    role: string
                    settings?: Json | null
                    status?: string | null
                    system_prompt?: string | null
                    updated_at?: string | null
                    user_id: string
                    website_url: string
                }
                Update: {
                    created_at?: string | null
                    id?: string
                    metadata?: Json | null
                    name?: string
                    organization_id?: string | null
                    role?: string
                    settings?: Json | null
                    status?: string | null
                    system_prompt?: string | null
                    updated_at?: string | null
                    user_id?: string
                    website_url?: string
                }
                Relationships: []
            }
            analytics_events: {
                Row: {
                    agent_id: string | null
                    created_at: string | null
                    event_type: string
                    id: string
                    metadata: Json | null
                    session_id: string | null
                    user_id: string | null
                    website_url: string | null
                }
                Insert: {
                    agent_id?: string | null
                    created_at?: string | null
                    event_type: string
                    id?: string
                    metadata?: Json | null
                    session_id?: string | null
                    user_id?: string | null
                    website_url?: string | null
                }
                Update: {
                    agent_id?: string | null
                    created_at?: string | null
                    event_type?: string
                    id?: string
                    metadata?: Json | null
                    session_id?: string | null
                    user_id?: string | null
                    website_url?: string | null
                }
                Relationships: []
            }
            blog: {
                Row: {
                    author: string | null
                    canonical_url: string | null
                    content: Json
                    created_at: string
                    cta_link: string | null
                    cta_text: string | null
                    enable_schema_markup: boolean | null
                    excerpt: string | null
                    featured_image_alt: string | null
                    featured_image_id: number | null
                    id: number
                    meta_description: string | null
                    primary_keyword: string | null
                    published_date: string | null
                    reading_time: number | null
                    seo_title: string | null
                    slug: string
                    title: string
                    updated_at: string
                }
                Insert: {
                    author?: string | null
                    canonical_url?: string | null
                    content: Json
                    created_at?: string
                    cta_link?: string | null
                    cta_text?: string | null
                    enable_schema_markup?: boolean | null
                    excerpt?: string | null
                    featured_image_alt?: string | null
                    featured_image_id?: number | null
                    id?: number
                    meta_description?: string | null
                    primary_keyword?: string | null
                    published_date?: string | null
                    reading_time?: number | null
                    seo_title?: string | null
                    slug: string
                    title: string
                    updated_at?: string
                }
                Update: {
                    author?: string | null
                    canonical_url?: string | null
                    content?: Json
                    created_at?: string
                    cta_link?: string | null
                    cta_text?: string | null
                    enable_schema_markup?: boolean | null
                    excerpt?: string | null
                    featured_image_alt?: string | null
                    featured_image_id?: number | null
                    id?: number
                    meta_description?: string | null
                    primary_keyword?: string | null
                    published_date?: string | null
                    reading_time?: number | null
                    seo_title?: string | null
                    slug?: string
                    title?: string
                    updated_at?: string
                }
                Relationships: [
                    {
                        foreignKeyName: "blog_featured_image_id_media_id_fk"
                        columns: ["featured_image_id"]
                        isOneToOne: false
                        referencedRelation: "media"
                        referencedColumns: ["id"]
                    },
                ]
            }
            blog_rels: {
                Row: {
                    blog_id: number | null
                    id: number
                    order: number | null
                    parent_id: number
                    path: string
                }
                Insert: {
                    blog_id?: number | null
                    id?: number
                    order?: number | null
                    parent_id: number
                    path: string
                }
                Update: {
                    blog_id?: number | null
                    id?: number
                    order?: number | null
                    parent_id?: number
                    path?: string
                }
                Relationships: [
                    {
                        foreignKeyName: "blog_rels_blog_fk"
                        columns: ["blog_id"]
                        isOneToOne: false
                        referencedRelation: "blog"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "blog_rels_parent_fk"
                        columns: ["parent_id"]
                        isOneToOne: false
                        referencedRelation: "blog"
                        referencedColumns: ["id"]
                    },
                ]
            }
            blog_secondary_keywords: {
                Row: {
                    _order: number
                    _parent_id: number
                    id: string
                    keyword: string
                }
                Insert: {
                    _order: number
                    _parent_id: number
                    id: string
                    keyword: string
                }
                Update: {
                    _order?: number
                    _parent_id?: number
                    id?: string
                    keyword?: string
                }
                Relationships: [
                    {
                        foreignKeyName: "blog_secondary_keywords_parent_id_fk"
                        columns: ["_parent_id"]
                        isOneToOne: false
                        referencedRelation: "blog"
                        referencedColumns: ["id"]
                    },
                ]
            }
            conversations: {
                Row: {
                    agent_id: string
                    assistant_response: string
                    created_at: string | null
                    feedback_comment: string | null
                    feedback_rating: number | null
                    feedback_submitted_at: string | null
                    id: string
                    metadata: Json | null
                    user_message: string
                }
                Insert: {
                    agent_id: string
                    assistant_response: string
                    created_at?: string | null
                    feedback_comment?: string | null
                    feedback_rating?: number | null
                    feedback_submitted_at?: string | null
                    id: string
                    metadata?: Json | null
                    user_message: string
                }
                Update: {
                    agent_id?: string
                    assistant_response?: string
                    created_at?: string | null
                    feedback_comment?: string | null
                    feedback_rating?: number | null
                    feedback_submitted_at?: string | null
                    id?: string
                    metadata?: Json | null
                    user_message?: string
                }
                Relationships: []
            }
            invitations: {
                Row: {
                    created_at: string
                    email: string
                    expires_at: string
                    id: string
                    invited_by: string
                    organization_id: string
                    role: Database["public"]["Enums"]["org_role"]
                    status: string
                    token: string
                }
                Insert: {
                    created_at?: string
                    email: string
                    expires_at?: string
                    id?: string
                    invited_by: string
                    organization_id: string
                    role?: Database["public"]["Enums"]["org_role"]
                    status?: string
                    token: string
                }
                Update: {
                    created_at?: string
                    email?: string
                    expires_at?: string
                    id?: string
                    invited_by?: string
                    organization_id?: string
                    role?: Database["public"]["Enums"]["org_role"]
                    status?: string
                    token?: string
                }
                Relationships: [
                    {
                        foreignKeyName: "invitations_invited_by_fkey"
                        columns: ["invited_by"]
                        isOneToOne: false
                        referencedRelation: "profiles"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "invitations_organization_id_fkey"
                        columns: ["organization_id"]
                        isOneToOne: false
                        referencedRelation: "organizations"
                        referencedColumns: ["id"]
                    },
                ]
            }
            leads: {
                Row: {
                    agent_id: string
                    captured_at: string | null
                    company: string | null
                    conversation_id: string | null
                    crm_sync_id: string | null
                    crm_synced: boolean | null
                    crm_synced_at: string | null
                    email: string | null
                    email_sent: boolean | null
                    email_sent_at: string | null
                    id: string
                    interest: string | null
                    metadata: Json | null
                    name: string | null
                    phone: string | null
                    sent_to_webhook: boolean | null
                    status: string | null
                    webhook_sent_at: string | null
                }
                Insert: {
                    agent_id: string
                    captured_at?: string | null
                    company?: string | null
                    conversation_id?: string | null
                    crm_sync_id?: string | null
                    crm_synced?: boolean | null
                    crm_synced_at?: string | null
                    email?: string | null
                    email_sent?: boolean | null
                    email_sent_at?: string | null
                    id?: string
                    interest?: string | null
                    metadata?: Json | null
                    name?: string | null
                    phone?: string | null
                    sent_to_webhook?: boolean | null
                    status?: string | null
                    webhook_sent_at?: string | null
                }
                Update: {
                    agent_id?: string
                    captured_at?: string | null
                    company?: string | null
                    conversation_id?: string | null
                    crm_sync_id?: string | null
                    crm_synced?: boolean | null
                    crm_synced_at?: string | null
                    email?: string | null
                    email_sent?: boolean | null
                    email_sent_at?: string | null
                    id?: string
                    interest?: string | null
                    metadata?: Json | null
                    name?: string | null
                    phone?: string | null
                    sent_to_webhook?: boolean | null
                    status?: string | null
                    webhook_sent_at?: string | null
                }
                Relationships: []
            }
            media: {
                Row: {
                    alt: string
                    caption: string | null
                    created_at: string
                    filename: string | null
                    filesize: number | null
                    focal_x: number | null
                    focal_y: number | null
                    height: number | null
                    id: number
                    mime_type: string | null
                    sizes_card_filename: string | null
                    sizes_card_filesize: number | null
                    sizes_card_height: number | null
                    sizes_card_mime_type: string | null
                    sizes_card_url: string | null
                    sizes_card_width: number | null
                    sizes_feature_filename: string | null
                    sizes_feature_filesize: number | null
                    sizes_feature_height: number | null
                    sizes_feature_mime_type: string | null
                    sizes_feature_url: string | null
                    sizes_feature_width: number | null
                    sizes_thumbnail_filename: string | null
                    sizes_thumbnail_filesize: number | null
                    sizes_thumbnail_height: number | null
                    sizes_thumbnail_mime_type: string | null
                    sizes_thumbnail_url: string | null
                    sizes_thumbnail_width: number | null
                    thumbnail_u_r_l: string | null
                    updated_at: string
                    url: string | null
                    width: number | null
                }
                Insert: {
                    alt: string
                    caption?: string | null
                    created_at?: string
                    filename?: string | null
                    filesize?: number | null
                    focal_x?: number | null
                    focal_y?: number | null
                    height?: number | null
                    id?: number
                    mime_type?: string | null
                    sizes_card_filename?: string | null
                    sizes_card_filesize?: number | null
                    sizes_card_height?: number | null
                    sizes_card_mime_type?: string | null
                    sizes_card_url?: string | null
                    sizes_card_width?: number | null
                    sizes_feature_filename?: string | null
                    sizes_feature_filesize?: number | null
                    sizes_feature_height?: number | null
                    sizes_feature_mime_type?: string | null
                    sizes_feature_url?: string | null
                    sizes_feature_width?: number | null
                    sizes_thumbnail_filename?: string | null
                    sizes_thumbnail_filesize?: number | null
                    sizes_thumbnail_height?: number | null
                    sizes_thumbnail_mime_type?: string | null
                    sizes_thumbnail_url?: string | null
                    sizes_thumbnail_width?: number | null
                    thumbnail_u_r_l?: string | null
                    updated_at?: string
                    url?: string | null
                    width?: number | null
                }
                Update: {
                    alt?: string
                    caption?: string | null
                    created_at?: string
                    filename?: string | null
                    filesize?: number | null
                    focal_x?: number | null
                    focal_y?: number | null
                    height?: number | null
                    id?: number
                    mime_type?: string | null
                    sizes_card_filename?: string | null
                    sizes_card_filesize?: number | null
                    sizes_card_height?: number | null
                    sizes_card_mime_type?: string | null
                    sizes_card_url?: string | null
                    sizes_card_width?: number | null
                    sizes_feature_filename?: string | null
                    sizes_feature_filesize?: number | null
                    sizes_feature_height?: number | null
                    sizes_feature_mime_type?: string | null
                    sizes_feature_url?: string | null
                    sizes_feature_width?: number | null
                    sizes_thumbnail_filename?: string | null
                    sizes_thumbnail_filesize?: number | null
                    sizes_thumbnail_height?: number | null
                    sizes_thumbnail_mime_type?: string | null
                    sizes_thumbnail_url?: string | null
                    sizes_thumbnail_width?: number | null
                    thumbnail_u_r_l?: string | null
                    updated_at?: string
                    url?: string | null
                    width?: number | null
                }
                Relationships: []
            }
            missing_context_logs: {
                Row: {
                    agent_id: string
                    created_at: string
                    id: string
                    query: string
                    resolved: boolean
                }
                Insert: {
                    agent_id: string
                    created_at?: string
                    id?: string
                    query: string
                    resolved?: boolean
                }
                Update: {
                    agent_id?: string
                    created_at?: string
                    id?: string
                    query?: string
                    resolved?: boolean
                }
                Relationships: [
                    {
                        foreignKeyName: "missing_context_logs_agent_id_fkey"
                        columns: ["agent_id"]
                        isOneToOne: false
                        referencedRelation: "agents"
                        referencedColumns: ["id"]
                    }
                ]
            }
            organization_members: {
                Row: {
                    created_at: string
                    id: string
                    organization_id: string
                    role: Database["public"]["Enums"]["org_role"]
                    updated_at: string
                    user_id: string
                }
                Insert: {
                    created_at?: string
                    id?: string
                    organization_id: string
                    role?: Database["public"]["Enums"]["org_role"]
                    updated_at?: string
                    user_id: string
                }
                Update: {
                    created_at?: string
                    id?: string
                    organization_id?: string
                    role?: Database["public"]["Enums"]["org_role"]
                    updated_at?: string
                    user_id?: string
                }
                Relationships: [
                    {
                        foreignKeyName: "organization_members_organization_id_fkey"
                        columns: ["organization_id"]
                        isOneToOne: false
                        referencedRelation: "organizations"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "organization_members_user_id_fkey"
                        columns: ["user_id"]
                        isOneToOne: false
                        referencedRelation: "profiles"
                        referencedColumns: ["id"]
                    },
                ]
            }
            organizations: {
                Row: {
                    created_at: string
                    id: string
                    is_personal: boolean | null
                    logo_url: string | null
                    name: string
                    slug: string | null
                    updated_at: string
                }
                Insert: {
                    created_at?: string
                    id?: string
                    is_personal?: boolean | null
                    logo_url?: string | null
                    name: string
                    slug?: string | null
                    updated_at?: string
                }
                Update: {
                    created_at?: string
                    id?: string
                    is_personal?: boolean | null
                    logo_url?: string | null
                    name?: string
                    slug?: string | null
                    updated_at?: string
                }
                Relationships: []
            }
            payload_kv: {
                Row: {
                    data: Json
                    id: number
                    key: string
                }
                Insert: {
                    data: Json
                    id?: number
                    key: string
                }
                Update: {
                    data?: Json
                    id?: number
                    key?: string
                }
                Relationships: []
            }
            payload_locked_documents: {
                Row: {
                    created_at: string
                    global_slug: string | null
                    id: number
                    updated_at: string
                }
                Insert: {
                    created_at?: string
                    global_slug?: string | null
                    id?: number
                    updated_at?: string
                }
                Update: {
                    created_at?: string
                    global_slug?: string | null
                    id?: number
                    updated_at?: string
                }
                Relationships: []
            }
            payload_locked_documents_rels: {
                Row: {
                    blog_id: number | null
                    id: number
                    media_id: number | null
                    order: number | null
                    parent_id: number
                    path: string
                    users_id: number | null
                }
                Insert: {
                    blog_id?: number | null
                    id?: number
                    media_id?: number | null
                    order?: number | null
                    parent_id: number
                    path: string
                    users_id?: number | null
                }
                Update: {
                    blog_id?: number | null
                    id?: number
                    media_id?: number | null
                    order?: number | null
                    parent_id?: number
                    path?: string
                    users_id?: number | null
                }
                Relationships: [
                    {
                        foreignKeyName: "payload_locked_documents_rels_blog_fk"
                        columns: ["blog_id"]
                        isOneToOne: false
                        referencedRelation: "blog"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "payload_locked_documents_rels_media_fk"
                        columns: ["media_id"]
                        isOneToOne: false
                        referencedRelation: "media"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "payload_locked_documents_rels_parent_fk"
                        columns: ["parent_id"]
                        isOneToOne: false
                        referencedRelation: "payload_locked_documents"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "payload_locked_documents_rels_users_fk"
                        columns: ["users_id"]
                        isOneToOne: false
                        referencedRelation: "users_legacy_backup"
                        referencedColumns: ["id"]
                    },
                ]
            }
            payload_migrations: {
                Row: {
                    batch: number | null
                    created_at: string
                    id: number
                    name: string | null
                    updated_at: string
                }
                Insert: {
                    batch?: number | null
                    created_at?: string
                    id?: number
                    name?: string | null
                    updated_at?: string
                }
                Update: {
                    batch?: number | null
                    created_at?: string
                    id?: number
                    name?: string | null
                    updated_at?: string
                }
                Relationships: []
            }
            payload_preferences: {
                Row: {
                    created_at: string
                    id: number
                    key: string | null
                    updated_at: string
                    value: Json | null
                }
                Insert: {
                    created_at?: string
                    id?: number
                    key?: string | null
                    updated_at?: string
                    value?: Json | null
                }
                Update: {
                    created_at?: string
                    id?: number
                    key?: string | null
                    updated_at?: string
                    value?: Json | null
                }
                Relationships: []
            }
            payload_preferences_rels: {
                Row: {
                    id: number
                    order: number | null
                    parent_id: number
                    path: string
                    users_id: number | null
                }
                Insert: {
                    id?: number
                    order?: number | null
                    parent_id: number
                    path: string
                    users_id?: number | null
                }
                Update: {
                    id?: number
                    order?: number | null
                    parent_id?: number
                    path?: string
                    users_id?: number | null
                }
                Relationships: [
                    {
                        foreignKeyName: "payload_preferences_rels_parent_fk"
                        columns: ["parent_id"]
                        isOneToOne: false
                        referencedRelation: "payload_preferences"
                        referencedColumns: ["id"]
                    },
                    {
                        foreignKeyName: "payload_preferences_rels_users_fk"
                        columns: ["users_id"]
                        isOneToOne: false
                        referencedRelation: "users_legacy_backup"
                        referencedColumns: ["id"]
                    },
                ]
            }
            profiles: {
                Row: {
                    avatar_url: string | null
                    created_at: string
                    current_period_end: string | null
                    domain_occupation: string | null
                    email: string | null
                    full_name: string | null
                    id: string
                    onboarding_answers: Json | null
                    plan_tier: string | null
                    project_idea: string | null
                    referral_source: string | null
                    stripe_customer_id: string | null
                    stripe_subscription_id: string | null
                    subscription_status: string | null
                    updated_at: string
                    website_url: string | null
                }
                Insert: {
                    avatar_url?: string | null
                    created_at?: string
                    current_period_end?: string | null
                    domain_occupation?: string | null
                    email?: string | null
                    full_name?: string | null
                    id: string
                    onboarding_answers?: Json | null
                    plan_tier?: string | null
                    project_idea?: string | null
                    referral_source?: string | null
                    stripe_customer_id?: string | null
                    stripe_subscription_id?: string | null
                    subscription_status?: string | null
                    updated_at?: string
                    website_url?: string | null
                }
                Update: {
                    avatar_url?: string | null
                    created_at?: string
                    current_period_end?: string | null
                    domain_occupation?: string | null
                    email?: string | null
                    full_name?: string | null
                    id?: string
                    onboarding_answers?: Json | null
                    plan_tier?: string | null
                    project_idea?: string | null
                    referral_source?: string | null
                    stripe_customer_id?: string | null
                    stripe_subscription_id?: string | null
                    subscription_status?: string | null
                    updated_at?: string
                    website_url?: string | null
                }
                Relationships: []
            }
            scraping_progress: {
                Row: {
                    agent_id: string | null
                    completed_at: string | null
                    created_at: string
                    error_message: string | null
                    id: string
                    job_id: string
                    output: Json | null
                    pages_processed: number
                    pages_scraped: number
                    status: string
                    total_pages: number
                    updated_at: string
                    user_id: string | null
                    website_url: string
                }
                Insert: {
                    agent_id?: string | null
                    completed_at?: string | null
                    created_at?: string
                    error_message?: string | null
                    id?: string
                    job_id: string
                    output?: Json | null
                    pages_processed?: number
                    pages_scraped?: number
                    status?: string
                    total_pages?: number
                    updated_at?: string
                    user_id?: string | null
                    website_url: string
                }
                Update: {
                    agent_id?: string | null
                    completed_at?: string | null
                    created_at?: string
                    error_message?: string | null
                    id?: string
                    job_id?: string
                    output?: Json | null
                    pages_processed?: number
                    pages_scraped?: number
                    status?: string
                    total_pages?: number
                    updated_at?: string
                    user_id?: string | null
                    website_url?: string
                }
                Relationships: [
                    {
                        foreignKeyName: "scraping_progress_agent_id_fkey"
                        columns: ["agent_id"]
                        isOneToOne: false
                        referencedRelation: "agents"
                        referencedColumns: ["id"]
                    },
                ]
            }
            users_legacy_backup: {
                Row: {
                    created_at: string
                    email: string
                    hash: string | null
                    id: number
                    lock_until: string | null
                    login_attempts: number | null
                    name: string
                    reset_password_expiration: string | null
                    reset_password_token: string | null
                    salt: string | null
                    updated_at: string
                }
                Insert: {
                    created_at?: string
                    email: string
                    hash?: string | null
                    id?: number
                    lock_until?: string | null
                    login_attempts?: number | null
                    name: string
                    reset_password_expiration?: string | null
                    reset_password_token?: string | null
                    salt?: string | null
                    updated_at?: string
                }
                Update: {
                    created_at?: string
                    email?: string
                    hash?: string | null
                    id?: number
                    lock_until?: string | null
                    login_attempts?: number | null
                    name?: string
                    reset_password_expiration?: string | null
                    reset_password_token?: string | null
                    salt?: string | null
                    updated_at?: string
                }
                Relationships: []
            }
            users_sessions: {
                Row: {
                    _order: number
                    _parent_id: number
                    created_at: string | null
                    expires_at: string
                    id: string
                }
                Insert: {
                    _order: number
                    _parent_id: number
                    created_at?: string | null
                    expires_at: string
                    id: string
                }
                Update: {
                    _order?: number
                    _parent_id?: number
                    created_at?: string | null
                    expires_at?: string
                    id?: string
                }
                Relationships: [
                    {
                        foreignKeyName: "users_sessions_parent_id_fk"
                        columns: ["_parent_id"]
                        isOneToOne: false
                        referencedRelation: "users_legacy_backup"
                        referencedColumns: ["id"]
                    },
                ]
            }
            website_embeddings: {
                Row: {
                    content: string
                    created_at: string
                    embedding: string
                    id: number
                    metadata: Json | null
                    page_url: string
                    website_url: string
                }
                Insert: {
                    content: string
                    created_at?: string
                    embedding: string
                    id?: number
                    metadata?: Json | null
                    page_url: string
                    website_url: string
                }
                Update: {
                    content?: string
                    created_at?: string
                    embedding?: string
                    id?: number
                    metadata?: Json | null
                    page_url?: string
                    website_url?: string
                }
                Relationships: []
            }
        }
        Views: {
            [_ in never]: never
        }
        Functions: {
            create_new_organization: { Args: { org_name: string }; Returns: string }
            create_organization_v2: { Args: { org_name: string }; Returns: string }
            ensure_personal_organization: {
                Args: { org_name: string }
                Returns: string
            }
            get_agent_stats: {
                Args: { p_agent_id: string }
                Returns: {
                    avg_response_length: number
                    conversations_today: number
                    leads_today: number
                    total_conversations: number
                    total_leads: number
                }[]
            }
            get_conversations_by_day: {
                Args: { p_agent_id: string; p_start_date: string }
                Returns: {
                    count: number
                    date: string
                }[]
            }
            get_current_org_role: {
                Args: { org_id: string }
                Returns: Database["public"]["Enums"]["org_role"]
            }
            is_org_admin: { Args: { target_org_id: string }; Returns: boolean }
            is_org_member: { Args: { target_org_id: string }; Returns: boolean }
            match_website_content: {
                Args: {
                    match_count: number
                    match_threshold: number
                    query_embedding: string
                    website_url_filter: string
                }
                Returns: {
                    content: string
                    id: number
                    metadata: Json
                    page_url: string
                    similarity: number
                    website_url: string
                }[]
            }
            match_website_embeddings: {
                Args: {
                    match_count: number
                    match_threshold: number
                    p_website_url: string
                    query_embedding: string
                }
                Returns: {
                    content: string
                    id: number
                    metadata: Json
                    page_url: string
                    similarity: number
                    website_url: string
                }[]
            }
        }
        Enums: {
            org_role: "owner" | "admin" | "member" | "viewer"
        }
        CompositeTypes: {
            [_ in never]: never
        }
    }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
    DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
    TableName extends DefaultSchemaTableNameOrOptions extends {
        schema: keyof DatabaseWithoutInternals
    }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
}
    ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
            Row: infer R
        }
    ? R
    : never
    : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
            Row: infer R
        }
    ? R
    : never
    : never

export type TablesInsert<
    DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
    TableName extends DefaultSchemaTableNameOrOptions extends {
        schema: keyof DatabaseWithoutInternals
    }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
}
    ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
        Insert: infer I
    }
    ? I
    : never
    : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
    }
    ? I
    : never
    : never

export type TablesUpdate<
    DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
    TableName extends DefaultSchemaTableNameOrOptions extends {
        schema: keyof DatabaseWithoutInternals
    }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
}
    ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
        Update: infer U
    }
    ? U
    : never
    : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
    }
    ? U
    : never
    : never

export type Enums<
    DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
    EnumName extends DefaultSchemaEnumNameOrOptions extends {
        schema: keyof DatabaseWithoutInternals
    }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
}
    ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
    : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
    PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
    CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
        schema: keyof DatabaseWithoutInternals
    }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
}
    ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
    : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
    public: {
        Enums: {
            org_role: ["owner", "admin", "member", "viewer"],
        },
    },
} as const
