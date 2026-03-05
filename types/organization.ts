export type OrgRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface Organization {
    id: string;
    name: string;
    slug?: string;
    created_at: string;
    updated_at: string;
    agent_count?: number;
    logo_url?: string;
    website_url?: string;
    is_personal?: boolean;
    settings?: any;
}

export interface OrganizationMember {
    id: string;
    organization_id: string;
    user_id: string;
    role: OrgRole;
    created_at: string;
    updated_at: string;

    // Joined fields (optional)
    profile?: {
        email: string;
        full_name: string;
        avatar_url?: string;
    };
}

export interface Invitation {
    id: string;
    organization_id: string;
    email: string;
    role: OrgRole;
    token: string;
    invited_by: string;
    status: 'pending' | 'accepted' | 'expired';
    created_at: string;
    expires_at: string;
}
