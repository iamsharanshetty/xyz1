# Alenta AI - Project Structure

This document provides a high-level overview of the project's directory structure, useful for context in future prompts.

```
alenta/
├── app/                          # Next.js App Router (Pages & API Routes)
│   ├── (auth)/                   # Authentication pages (login, onboarding)
│   ├── api/                      # Backend API logic
│   │   ├── chat/                 # AI Chat endpoints
│   │   ├── seed-v2/              # Blog seeding utility
│   │   └── v2/                   # Version 2 core APIs
│   ├── blog/                     # Blog front-end (Payload-driven)
│   ├── dashboard/                # User dashboard
│   ├── embed/                    # Embeddable chat widget logic
│   └── layout.tsx                # Main application layout
│
├── components/                   # React Components
│   ├── agents/                   # Agent management components
│   ├── analytics/                # Data visualization
│   ├── chat/                     # Chat interface components
│   ├── dashboard/                # Admin panels and sidebars
│   ├── marketing/                # Landing page sections
│   └── ui/                       # Shadcn/UI primitives
│
├── lib/                          # Core Business Logic & Services
│   ├── actions/                  # Next.js Server Actions (Database mutations)
│   ├── services/                 # External services (OpenAI, HubSpot, Supabase)
│   │   ├── aiAgent.ts            # Main AI conversation logic
│   │   ├── embeddings.ts         # Vector search and storage
│   │   └── scraper.ts            # Website content extraction
│   ├── utils/                    # Shared helper functions
│   └── supabase/                 # Database clients and types
│
├── supabase/                     # Supabase-specific files
│   └── migrations/               # PostgreSQL schema definitions
│
├── jobs/                         # Background processing
│   └── ingest-website.ts         # Trigger.dev ingestion job
│
├── public/                       # Static assets (logos, icons)
├── types/                        # Global TypeScript definitions
├── payload.config.ts             # Payload CMS configuration
├── next.config.mjs               # Next.js configuration
├── package.json                  # Dependencies and scripts
└── .env.local                    # Environment variables (Secrets)
```

## Key Modules
- **AI Agent**: `lib/services/aiAgent.ts` (The "brain" of the representative)
- **Scraper**: `lib/services/scraper.ts` (Website data harvesting)
- **Database**: Supabase + pgvector (Vector storage for RAG)
- **CMS**: Payload (Handles blog content and media)
