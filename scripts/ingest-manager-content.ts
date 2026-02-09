import { createClient } from "@supabase/supabase-js"
import { OpenAIEmbeddings } from "@langchain/openai"
import * as dotenv from "dotenv"
import * as path from "path"

// Load env vars from .env.local
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
const openaiApiKey = process.env.OPENAI_API_KEY!

if (!supabaseUrl || !supabaseServiceKey || !openaiApiKey) {
    console.error("Missing environment variables. Ensure NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and OPENAI_API_KEY are set in .env.local")
    process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)
const embeddings = new OpenAIEmbeddings({ openAIApiKey: openaiApiKey })

const websiteUrl = "https://alenta.ai/"

const contentChunks = [
    {
        page_url: "https://alenta.ai/",
        content: `Alenta MASTER LANDING PAGE
Turn Your Website Into an AI Sales Representative That Never Misses a Lead
You Need More Than a Chatbot. You Need a Website That Can Think.
Most AI tools are built for support. Alenta is built for conversions.
Alenta transforms your static website into a fully trained AI representative that welcomes visitors, explains your offer, answers questions, handles objections, and drives conversions automatically.
Your visitors shouldn’t have to figure out your website. Alenta guides them from confusion to clarity in seconds.
Trusted by Forward-Thinking Businesses Adopting the Future of Websites.`
    },
    {
        page_url: "https://alenta.ai/",
        content: `The First AI Website Representative Designed to Understand, Guide, and Convert
● Deep Understanding: Most chatbots need long setup times and constant prompt updates. Alenta learns your entire website - every page, service, product, FAQ, and blog - and delivers accurate, contextual answers that feel like speaking with a real team member.
● Brand-Aligned Communication: Alenta adapts to your tone of voice, follows your guidelines, and communicates naturally. It speaks like your business, not like a bot.
● Conversion-Focused Behavior: Static chat widgets provide responses. Alenta provides direction. It qualifies leads, recommends services, takes booking actions, and removes friction so visitors can take the next step immediately.`
    },
    {
        page_url: "https://alenta.ai/",
        content: `Action-Driven AI
Alenta doesn’t just answer questions. It helps visitors complete actions:
■ Book a consultation
■ Submit a lead
■ Explore pricing
■ Understand your offer
■ Compare solutions
It becomes the most helpful “employee” on your website.
● Intelligent Insights: Alenta reveals exactly what your visitors want, where they are confused, and what questions block their decisions. You gain clarity that improves your entire marketing strategy.`
    },
    {
        page_url: "https://alenta.ai/",
        content: `Alenta Performance & Statistics
The top performing AI Agent for website conversions.
CONVERSION IMPROVEMENT RATE: 42%
Alenta users see an average lift of up to 42 percent in conversions after adding an AI Website Representative that guides visitors in real time.
ACCURACY RATE: 99.4%
Alenta delivers highly accurate, context-aware responses powered directly by your website’s content, making it one of the most reliable AI website agents available.`
    },
    {
        page_url: "https://alenta.ai/",
        content: `Use Alenta on Any Website - No Redesign Required
Install one script. Alenta instantly becomes the smartest part of your website.
● Works on any platform
● No migration
● No maintenance
● No complicated training
● No technical background required
Resolve visitor confusion and drive conversions for a fraction of the cost of hiring a sales team.`
    },
    {
        page_url: "https://alenta.ai/",
        content: `Alenta vs Other AI Solutions: The Conversion Advantage
Alenta Score: 92
Traditional Chatbots: 54
AI Widgets: 49
Generic Support AI: 40
Alenta leads because it is trained for one purpose: turning visitors into customers.
Testimonials:
“Alenta explains our services better than our existing website. Lead quality doubled in the first week.” — Founder, Digital Consultancy
“Our visitors understand our offer immediately now. Bookings increased without changing our site layout.” — Marketing Director, Service Business
“It feels like having a smart employee on the website 24/7.” — Agency Owner`
    },
    {
        page_url: "https://alenta.ai/features",
        content: `A Modern AI Website Representative Built to Clarify, Guide, and Convert
Feature 1: Learns Your Entire Website Automatically
Alenta reads and interprets your website content including service pages, product descriptions, pricing, FAQs, blogs, and support information. It transforms this data into a structured, internal knowledge model.
Feature 2: Responds Instantly With High-Quality Information
Alenta eliminates lag and uncertainty by providing clear, accurate responses the moment visitors ask questions.
Feature 3: Guides Visitors Through Your Website With Purpose
Instead of leaving visitors to navigate alone, Alenta directs them toward the most relevant pages or actions based on their interests.
Feature 4: Converts Conversations Into Actions
More than a chatbot, Alenta is engineered to drive decisions. It can book consultations, collect leads, surface pricing.`
    },
    {
        page_url: "https://alenta.ai/features",
        content: `Feature 5: Handles Objections and Clarifies Complex Topics
Alenta explains pricing, justifies value, differentiates your offerings, and resolves common objections in real time.
Feature 6: Maintains Your Brand Voice and Standards
Alenta mirrors your brand’s tone whether professional, friendly, authoritative, or conversational.
Feature 7: Deploys Instantly With One Script
Supports WordPress, Webflow, Shopify, Squarespace, custom builds, and enterprise CMS platforms.
Feature 8: Delivers Actionable Visitor Insights
Analyzes real visitor questions, confusion points, high-intent signals, and content gaps.
Feature 9: Operates Continuously and at Scale
Provides consistent, reliable interactions 24/7, handling unlimited visitor inquiries simultaneously.`
    },
    {
        page_url: "https://alenta.ai/how-it-works",
        content: `How Alenta Works Behind the Scenes
Step 1: Alenta Analyzes Your Website. You provide your website URL. Alenta automatically scans your site (Content indexing, Semantic understanding, Intent mapping).
Step 2: Alenta Builds Its Knowledge Base. organizes extracted information into a logical reasoning framework (Knowledge clustering, Topic relationships, Precision tuning).
Step 3: Configure Tone, Behavior, and Business Goals. Define tone, escalation boundaries, lead qualification rules, and booking preferences.
Step 4: Install One Line of Code. place a single script into your website.
Step 5: Alenta Begins Engaging and Converting Visitors. Answers questions, guides decisions, handles objections, books calls, captures leads.`
    },
    {
        page_url: "https://alenta.ai/pricing",
        content: `Alenta AI Pricing Plans Details:
1. Starter Plan: Solo founders & small sites. $29/month ($29 billed monthly/annually?). Includes 1 website, 2,000 conversations, Core page training, Lead Capture, Basic Objection Handling.
2. Growth Plan: Growing businesses. $149/month ($119 billed annually). Includes 5 websites, 6,000 conversations, Full website training, Advanced Objection Handling, Priority support.
3. Scale Plan: Agencies & high-traffic sites. $499/month ($419 billed annually). Includes 10 websites, 30,000 conversations, Full site + assets training, Custom Logic, Unlimited users, Dedicated onboarding.
4. Agents for Existing Websites: $99/month ($79 billed annually). Usage-based conversations, Full website training, Lead capture.`
    },
    {
        page_url: "https://alenta.ai/pricing",
        content: `Additional Pricing Information:
Add-ons:
- Advanced Conversion Insights: $99/mo (Deeper visibility into visitor behavior).
- Team Copilot: $29 per user/mo (AI-generated summaries, suggested responses).
Performance Assurance:
All plans include unlimited AI-powered website conversations, real-time visitor guidance, lead capture, booking flows, and on-site actions. No setup or maintenance fees.`
    },
    {
        page_url: "https://alenta.ai/faq",
        content: `Pricing Page FAQs:
FAQ 1: What determines the right plan for me? Choose based on traffic volume, lead qualification importance, and multi-site needs.
FAQ 2: Do I need to redesign my website? No. Alenta installs with one script.
FAQ 3: Is Alenta a chatbot? Alenta is an AI website representative trained on your business content, designed to guide visitors and drive conversions.
FAQ 4: How fast can we go live? Most sites live same day.
FAQ 5: Can I control what Alenta says? Yes, set tone, boundaries, FAQs, and conversion goals.`
    }
]

async function ingest() {
    console.log(`Starting ingestion of ${contentChunks.length} chunks for ${websiteUrl}...`)

    for (const chunk of contentChunks) {
        console.log(`Embedding chunk for ${chunk.page_url}...`)

        try {
            const [embedding] = await embeddings.embedDocuments([chunk.content])

            const { error } = await supabase
                .from("website_embeddings")
                .insert({
                    website_url: websiteUrl,
                    page_url: chunk.page_url,
                    content: chunk.content,
                    embedding,
                    metadata: {
                        source: "manager_provided_copy",
                        ingested_at: new Date().toISOString()
                    }
                })

            if (error) {
                console.error(`Error inserting chunk for ${chunk.page_url}:`, error.message)
            } else {
                console.log(`Successfully ingested chunk for ${chunk.page_url}`)
            }
        } catch (e) {
            console.error(`Failed to embed/insert chunk for ${chunk.page_url}:`, e)
        }
    }

    console.log("Ingestion complete.")
}

ingest()
