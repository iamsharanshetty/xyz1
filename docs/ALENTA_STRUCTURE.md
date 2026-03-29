# Alenta AI - Complete Codebase Flow Walkthrough

**Author**: Arjun  
**Date**: February 1, 2026  
**Version**: 1.0  
**Project**: Alenta AI - AI-Powered Conversational Representatives

---

## 📋 Project Overview

**Alenta AI** is a SaaS platform that converts static websites into AI-powered conversational representatives. It scrapes website content, generates embeddings, and provides intelligent chat agents that can answer questions about the website while capturing leads.

### Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript
- **Database**: Supabase (PostgreSQL + Vector Store)
- **AI/ML**: OpenAI (GPT-4 + Embeddings API)
- **Web Scraping**: Axios + Cheerio + Puppeteer
- **Payments**: Stripe
- **Background Jobs**: Trigger.dev
- **Email**: Resend + Nodemailer
- **CRM Integration**: HubSpot
- **Caching**: Redis (Upstash)
- **Package Manager**: pnpm

---

## 🏗️ Architecture Overview

```mermaid
graph TB
    User[User/Visitor] --> Frontend[Next.js Frontend]
    Frontend --> Auth[Authentication Layer]
    Frontend --> API[API Routes]
    
    Auth --> Supabase[Supabase Auth]
    API --> Services[Core Services]
    
    Services --> AIAgent[AI Agent Service]
    Services --> Scraper[Web Scraper]
    Services --> Embeddings[Embedding Service]
    Services --> CRM[CRM Service]
    Services --> Email[Email Service]
    Services --> Analytics[Analytics Service]
    
    AIAgent --> OpenAI[OpenAI API]
    Scraper --> Puppeteer[Puppeteer Browser]
    Embeddings --> VectorDB[(Vector Database)]
    
    VectorDB --> Supabase
    CRM --> HubSpot[HubSpot API]
    Email --> Resend[Resend API]
    
    API --> Cache[Redis Cache]
    API --> Jobs[Trigger.dev Jobs]
```

---

## 📁 Project Structure

```
alenta/
├── app/                          # Next.js App Router
│   ├── api/                      # API Routes
│   │   ├── v2/                   # Version 2 APIs
│   │   │   ├── chat/             # Chat endpoint (streaming + non-streaming)
│   │   │   ├── agents/           # Agent CRUD operations
│   │   │   ├── analytics/        # Analytics data
│   │   │   ├── leads/            # Lead management
│   │   │   ├── ingest/           # Website ingestion
│   │   │   └── webhooks/         # Webhook handlers
│   │   ├── analyze/              # Legacy analysis endpoint
│   │   ├── checkout/             # Stripe checkout
│   │   └── stripe/               # Stripe webhooks
│   ├── dashboard/                # Dashboard pages
│   ├── auth/                     # Auth pages (login, callback)
│   ├── embed/                    # Embeddable chat widget
│   └── page.tsx                  # Landing page
│
├── lib/                          # Core business logic
│   ├── actions/                  # Server Actions
│   │   ├── agents.ts             # Agent management
│   │   ├── auth.ts               # Authentication
│   │   ├── organization.ts       # Organization management
│   │   ├── settings.ts           # Settings management
│   │   └── user.ts               # User profile
│   │
│   ├── services/                 # Core Services
│   │   ├── aiAgent.ts            # AI chat logic (1509 lines)
│   │   ├── embeddings.ts         # Vector embeddings
│   │   ├── scraper.ts            # HTTP scraping
│   │   ├── browserScraper.ts     # Puppeteer scraping
│   │   ├── contentParser.ts      # HTML parsing
│   │   ├── crmService.ts         # HubSpot integration
│   │   ├── emailService.ts       # Email notifications
│   │   ├── analytics.ts          # Analytics tracking
│   │   ├── cache.ts              # Redis caching
│   │   └── rateLimiter.ts        # Rate limiting
│   │
│   ├── supabase/                 # Supabase clients
│   │   ├── server.ts             # Server-side client
│   │   ├── client.ts             # Client-side client
│   │   └── service.ts            # Service role client
│   │
│   ├── errors/                   # Error handling
│   ├── middleware/               # Middleware
│   ├── utils/                    # Utilities
│   ├── config.ts                 # Configuration
│   └── database.types.ts         # Database types
│
├── components/                   # React Components
│   ├── agents/                   # Agent components
│   ├── analytics/                # Analytics components
│   ├── chat/                     # Chat components
│   ├── dashboard/                # Dashboard components
│   └── ui/                       # UI primitives (shadcn/ui)
│
├── supabase/                     # Database
│   └── migrations/               # SQL migrations
│
├── jobs/                         # Background jobs
│   └── ingest-website.ts         # Website ingestion job
│
└── middleware.ts                 # Next.js middleware (auth)
```

---

## 🔐 Authentication Flow

### 1. Middleware Protection

[middleware.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/middleware.ts) runs on every request:

```typescript
// Protected paths
const protectedPaths = ["/dashboard", "/onboarding", "/agent-setup"];

// If user not authenticated → redirect to /login
// If authenticated → allow access
```

### 2. Supabase Auth Integration

- **Server-side**: Uses `createServerClient` with cookie handling
- **Client-side**: Uses `createBrowserClient`
- **Service role**: Uses `createServiceClient` for admin operations

### 3. Row Level Security (RLS)

All database tables have RLS policies:
- Users can only access their own data
- Organization-based access control
- Public access for chat widget (conversation ID based)

---

## 🤖 Core Flow: Creating an AI Agent

### Step 1: User Creates Agent

**File**: [lib/actions/agents.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/actions/agents.ts#L209-L304)

```typescript
createAgent({
  name: "Sales Agent",
  websiteUrl: "https://example.com",
  role: "sales",
  settings: { tone: "professional", temperature: 0.7 }
})
```

**What happens**:
1. Validates user is authenticated
2. Gets user's active organization
3. Creates agent record in `agents` table
4. Triggers background job to ingest website

### Step 2: Website Ingestion (Background Job)

**File**: [jobs/ingest-website.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/jobs/ingest-website.ts)

**Process**:
1. **Scrape website** using `BrowserScraper` or `WebScraper`
2. **Parse content** using `ContentParser`
3. **Generate embeddings** using `EmbeddingService`
4. **Store in vector database**

#### 2a. Web Scraping

**Files**: 
- [lib/services/scraper.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/scraper.ts) - HTTP scraping
- [lib/services/browserScraper.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/browserScraper.ts) - Puppeteer scraping

**Strategy**:
- Try HTTP scraping first (faster, cheaper)
- Fallback to Puppeteer for JavaScript-heavy sites
- Extract links and crawl up to `MAX_PAGES_TO_SCRAPE` (50)

#### 2b. Content Parsing

**File**: [lib/services/contentParser.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/contentParser.ts)

**What it does**:
- Removes junk (nav, footer, ads, scripts)
- Extracts main content, headings, paragraphs
- Calculates quality score
- Detects boilerplate content

#### 2c. Embedding Generation

**File**: [lib/services/embeddings.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/embeddings.ts)

**Process**:
1. Split content into chunks (smart chunking by paragraphs)
2. Deduplicate chunks (saves 30-50% on costs)
3. Generate embeddings using OpenAI `text-embedding-ada-002`
4. Store in `website_embeddings` table with vector index

**Optimizations**:
- Embedding cache (24hr TTL)
- Batch processing (parallel)
- Low-value chunk filtering
- Deduplication by content hash

---

## 💬 Chat Flow: User Interacts with Agent

### Public Chat Widget Flow

**Endpoint**: [app/api/v2/chat/route.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/app/api/v2/chat/route.ts)

#### Request

```typescript
POST /api/v2/chat
{
  "agentId": "uuid",
  "message": "What are your pricing plans?",
  "conversationId": "uuid", // optional
  "stream": true // optional
}
```

#### Response Flow

```mermaid
sequenceDiagram
    participant User
    participant API
    participant AIAgent
    participant VectorDB
    participant OpenAI
    participant Database

    User->>API: POST /api/v2/chat
    API->>Database: Validate agent exists & active
    API->>AIAgent: Process message
    
    AIAgent->>AIAgent: Extract lead data
    AIAgent->>AIAgent: Detect interest signal
    AIAgent->>VectorDB: Search relevant content
    VectorDB-->>AIAgent: Return top matches
    
    AIAgent->>OpenAI: Generate response (streaming)
    OpenAI-->>AIAgent: Stream tokens
    AIAgent-->>User: Stream response
    
    AIAgent->>Database: Save conversation
    AIAgent->>Database: Save lead (if detected)
    AIAgent->>CRM: Sync to HubSpot
    AIAgent->>Email: Send notification
```

### Detailed Chat Processing

**File**: [lib/services/aiAgent.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/aiAgent.ts)

#### 1. Context Search

```typescript
searchContext(websiteUrl, query, settings)
```

**What it does**:
1. Enhance query with context
2. Generate query embedding
3. Perform vector similarity search
4. Return top N relevant chunks (default: 5)

**SQL Function**: `match_website_content()`
- Uses pgvector for similarity search
- Threshold: 0.5 (configurable)
- Returns content + similarity score

#### 2. Lead Detection (Hybrid Approach)

**3-Tier Detection System**:

**Tier 1: Strong Keywords** (instant, 0 API calls)
```typescript
const strongKeywords = [
  "book a demo", "schedule a call", "get started",
  "contact sales", "request pricing", "sign up"
];
```

**Tier 2: Negative Keywords** (instant, 0 API calls)
```typescript
const negativeKeywords = [
  "just browsing", "just looking", "not interested"
];
```

**Tier 3: Cache Check** (instant, 0 API calls)
- Checks if similar message was analyzed before

**Tier 4: Moderate Keywords** (instant, 0 API calls)
```typescript
const moderateKeywords = [
  "interested", "pricing", "cost", "trial"
];
```

**Tier 5: LLM Fallback** (slow, costs money)
- Only when necessary
- Uses GPT-4 to analyze intent
- Caches result for 1 hour

**Result**: 70-80% reduction in LLM calls

#### 3. Lead Data Extraction

```typescript
extractLeadData(message)
```

**Extracts**:
- Name
- Email (regex validation)
- Phone (libphonenumber-js validation)
- Company
- Interest/intent

#### 4. Response Generation

**Streaming Mode** (default):
```typescript
langChainService.streamResponse(context, message, relevantContent, callback)
```

**Non-Streaming Mode**:
```typescript
aiAgent.chat(context, message, conversationId)
```

**System Prompt Construction**:
```typescript
You are a ${role} representative for ${websiteUrl}.
Tone: ${tone}
Persona: ${persona}

Context from website:
${relevantContent.join('\n\n')}

Conversation history:
${conversationHistory}

User: ${message}
```

#### 5. Save Conversation & Lead

```typescript
// Save conversation
saveConversation(conversationId, agentId, userMessage, assistantResponse)

// Save lead if detected
if (leadDetected) {
  const leadId = await saveLead(conversationId, agentId, leadData)
  await sendLeadNotifications(leadId, agentId, leadData, conversationId)
}
```

#### 6. Lead Notifications

**File**: [lib/services/aiAgent.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/aiAgent.ts#L976-L1057)

**Parallel notifications**:
1. **Webhook**: POST to configured webhook URL
2. **Email**: Send to agent owner
3. **CRM**: Sync to HubSpot (if enabled)

---

## 📊 Database Schema

### Core Tables

#### `profiles`
```sql
- id: uuid (PK, references auth.users)
- email: text
- full_name: text
- company: text
- plan_tier: text (free, starter, growth, scale)
- subscription_status: text
- stripe_customer_id: text
- onboarding_completed: boolean
```

#### `organizations`
```sql
- id: uuid (PK)
- name: text
- owner_id: uuid (FK → profiles)
- settings: jsonb
- plan_tier: text
- subscription_status: text
```

#### `agents`
```sql
- id: uuid (PK)
- user_id: uuid (FK → profiles)
- organization_id: uuid (FK → organizations)
- name: text
- role: text (sales, support, training, custom)
- status: text (active, inactive, training)
- website_url: text
- settings: jsonb {
    url: string
    tone: string
    persona: string
    temperature: number
    maxTokens: number
    threshold: number
    matchCount: number
    webhookUrl: string
    emailNotifications: boolean
    crmIntegration: {
      enabled: boolean
      provider: 'hubspot'
      settings: object
    }
  }
```

#### `website_embeddings`
```sql
- id: uuid (PK)
- website_url: text
- page_url: text
- content: text
- embedding: vector(1536)  -- pgvector
- metadata: jsonb {
    title: string
    scrapedAt: string
    contentLength: number
    chunkIndex: number
  }
```

#### `conversations`
```sql
- id: uuid (PK)
- agent_id: uuid (FK → agents)
- user_message: text
- assistant_response: text
- metadata: jsonb
- feedback_rating: integer (-1 or 1)
- feedback_comment: text
- created_at: timestamp
```

#### `leads`
```sql
- id: uuid (PK)
- agent_id: uuid (FK → agents)
- conversation_id: uuid (FK → conversations)
- name: text
- email: text
- phone: text
- company: text
- interest: text
- status: text (new, contacted, qualified, converted)
- sent_to_webhook: boolean
- email_sent: boolean
- crm_synced: boolean
- crm_sync_id: text
```

#### `analytics_events`
```sql
- id: uuid (PK)
- event_type: text
- session_id: uuid
- user_id: uuid
- agent_id: uuid
- website_url: text
- metadata: jsonb
- created_at: timestamp
```

### Vector Search Function

```sql
CREATE FUNCTION match_website_content(
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  website_url_filter text
)
RETURNS TABLE (
  id uuid,
  content text,
  page_url text,
  similarity float,
  metadata jsonb
)
```

---

## 🔌 Integration Points

### 1. Stripe Integration

**File**: [lib/stripe.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/stripe.ts)

**Endpoints**:
- `/api/checkout` - Create checkout session
- `/api/stripe/webhook` - Handle Stripe events

**Events handled**:
- `checkout.session.completed` - Activate subscription
- `customer.subscription.updated` - Update plan
- `customer.subscription.deleted` - Cancel subscription

### 2. HubSpot CRM

**File**: [lib/services/crmService.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/crmService.ts)

**Features**:
- Create/update contacts
- Create deals
- Add notes to timeline
- Custom properties mapping

### 3. Email Service

**File**: [lib/services/emailService.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/emailService.ts)

**Providers**:
- Resend (primary)
- Nodemailer (fallback)

**Email types**:
- Lead notifications
- Welcome emails
- Invitation emails

### 4. Trigger.dev Jobs

**File**: [jobs/ingest-website.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/jobs/ingest-website.ts)

**Background jobs**:
- Website ingestion (long-running)
- Embedding generation
- CRM sync (batch)

---

## 🎨 Frontend Components

### Dashboard Structure

```
/dashboard
├── /                    # Overview (stats, recent activity)
├── /agent/[id]          # Agent details & settings
├── /analytics           # Analytics dashboard
├── /billing             # Subscription & billing
├── /integrations        # CRM & webhook setup
├── /team                # Team management
└── /settings            # User settings
```

### Key Components

#### Agent Card
**File**: [components/agents/AgentCard.tsx](file:///Users/arjun/Desktop/final%20alenta/alenta/components/agents/AgentCard.tsx)
- Display agent info
- Quick actions (edit, duplicate, delete)
- Status indicator

#### Chat Widget
**File**: [components/chat/ChatWidget.tsx](file:///Users/arjun/Desktop/final%20alenta/alenta/components/chat/ChatWidget.tsx)
- Embeddable chat interface
- Streaming responses
- Conversation history
- Lead capture form

#### Analytics Charts
**File**: [components/analytics/](file:///Users/arjun/Desktop/final%20alenta/alenta/components/analytics/)
- Conversation trends
- Lead conversion funnel
- Response time metrics
- User engagement

---

## 🔄 Data Flow Examples

### Example 1: New User Onboarding

```mermaid
graph LR
    A[User Signs Up] --> B[Create Profile]
    B --> C[Create Organization]
    C --> D[Redirect to Onboarding]
    D --> E[Complete Onboarding Form]
    E --> F[Update Profile]
    F --> G[Redirect to Dashboard]
```

### Example 2: Agent Creation & First Chat

```mermaid
graph TB
    A[Create Agent] --> B[Trigger Ingestion Job]
    B --> C[Scrape Website]
    C --> D[Parse Content]
    D --> E[Generate Embeddings]
    E --> F[Store in Vector DB]
    F --> G[Agent Status: Active]
    
    G --> H[User Sends Message]
    H --> I[Search Vector DB]
    I --> J[Generate Response]
    J --> K[Detect Lead]
    K --> L[Save Conversation]
    L --> M[Send Notifications]
```

### Example 3: Lead Capture Flow

```mermaid
graph LR
    A[User Message] --> B{Contains Contact Info?}
    B -->|Yes| C[Extract Data]
    B -->|No| D{Interest Signal?}
    D -->|Yes| E[Mark as Lead]
    D -->|No| F[Continue Chat]
    
    C --> G[Save Lead]
    E --> G
    G --> H[Send Webhook]
    G --> I[Send Email]
    G --> J[Sync to CRM]
```

---

## 🔒 Security Features

### 1. Row Level Security (RLS)

All tables have RLS policies:
```sql
-- Users can only see their own agents
CREATE POLICY "Users can view own agents"
ON agents FOR SELECT
USING (auth.uid() = user_id);

-- Organization-based access
CREATE POLICY "Organization members can view agents"
ON agents FOR SELECT
USING (organization_id IN (
  SELECT organization_id FROM organization_members
  WHERE user_id = auth.uid()
));
```

### 2. Rate Limiting

**File**: [lib/middleware/rateLimiter.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/middleware/rateLimiter.ts)

```typescript
// Chat endpoint: 20 requests/minute
export const chatRateLimiter = createRateLimiter({
  interval: 60 * 1000,
  uniqueTokenPerInterval: 500,
  limit: 20,
});
```

### 3. Input Validation

**File**: [lib/validation.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/validation.ts)

- URL validation
- Email validation
- Phone validation (libphonenumber-js)
- Message length limits (2000 chars)

### 4. CORS Configuration

**File**: [app/api/v2/chat/route.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/app/api/v2/chat/route.ts#L50-L67)

```typescript
const ALLOWED_ORIGINS = process.env.ALLOWED_EMBED_ORIGINS?.split(",") || ["*"];
```

---

## 🚀 Performance Optimizations

### 1. Caching Strategy

**Redis Cache** ([lib/services/cache.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/cache.ts)):
- Embedding cache (24hr TTL)
- Intent detection cache (1hr TTL)
- Website analysis cache (24hr TTL)

### 2. Embedding Optimizations

- **Smart chunking**: By paragraphs/sentences
- **Deduplication**: 30-50% cost savings
- **Batch processing**: Parallel embedding generation
- **Low-value filtering**: Skip boilerplate content

### 3. Database Optimizations

- **Vector indexes**: Fast similarity search
- **Composite indexes**: On frequently queried columns
- **Materialized views**: For analytics

### 4. Streaming Responses

- Server-Sent Events (SSE)
- Vercel AI SDK format
- Partial response recovery

---

## 🧪 Testing Strategy

### Unit Tests

**Location**: [tests/unit/](file:///Users/arjun/Desktop/final%20alenta/alenta/tests/unit/)

```bash
pnpm test
```

**Coverage**:
- Content parser logic
- Input validation
- Cache operations
- Deduplication

### Integration Tests

**Location**: [tests/integration/](file:///Users/arjun/Desktop/final%20alenta/alenta/tests/integration/)

**Tests**:
- API endpoint tests
- Database operations
- Authentication flows

---

## 🌐 Environment Variables

```bash
# OpenAI
OPENAI_API_KEY=sk-...
ALENTA_OPENAI_KEY=sk-...

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...

# Stripe
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_...
STRIPE_SECRET_KEY=sk_...
NEXT_PUBLIC_STRIPE_PRICE_ID_STARTER_MONTHLY=price_...

# Trigger.dev
TRIGGER_SECRET_KEY=tr_...
NEXT_PUBLIC_TRIGGER_API_URL=https://api.trigger.dev

# HubSpot
HUBSPOT_API_KEY=pat-...

# Redis
REDIS_URL=rediss://...

# Email
RESEND_API_KEY=re_...
FROM_EMAIL=...

# App
NEXT_PUBLIC_APP_URL=https://alenta.ai
LOG_LEVEL=development
MAX_PAGES_TO_SCRAPE=50
```

---

## 📝 Key Takeaways

### Architecture Highlights

1. **Hybrid Security Model**: Supports both authenticated dashboard access and public widget access
2. **Optimized AI Pipeline**: 70-80% reduction in LLM calls through smart caching and keyword detection
3. **Scalable Embedding System**: Smart chunking, deduplication, and batch processing
4. **Multi-tenant Architecture**: Organization-based access control with RLS
5. **Real-time Streaming**: Server-Sent Events for responsive chat experience

### Data Flow Summary

```
User → Frontend → API → Services → Database
                    ↓
                  OpenAI
                    ↓
              Vector Search
                    ↓
            Response Generation
                    ↓
         Lead Detection & CRM Sync
```

### Critical Files to Understand

1. **[lib/services/aiAgent.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/aiAgent.ts)** - Core AI logic (1509 lines)
2. **[app/api/v2/chat/route.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/app/api/v2/chat/route.ts)** - Chat API endpoint
3. **[lib/services/embeddings.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/services/embeddings.ts)** - Vector embeddings
4. **[lib/actions/agents.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/lib/actions/agents.ts)** - Agent management
5. **[middleware.ts](file:///Users/arjun/Desktop/final%20alenta/alenta/middleware.ts)** - Authentication guard

---

## 🎯 Next Steps for Development

1. **Review the architecture** - Understand the overall system design
2. **Explore key services** - Deep dive into AI agent, embeddings, and scraping
3. **Study the database schema** - Understand data relationships
4. **Test the chat flow** - See how messages are processed end-to-end
5. **Examine integrations** - Learn how Stripe, HubSpot, and email work together
