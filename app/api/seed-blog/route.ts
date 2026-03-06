// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@payload-config';

// Seed endpoints must never run in production
const IS_DEVELOPMENT = process.env.NODE_ENV === 'development'
const SEED_SECRET = process.env.SEED_SECRET

export async function POST(req: NextRequest) {
    // Guard: block in production
    if (!IS_DEVELOPMENT) {
        return NextResponse.json(
            { success: false, error: "Seed endpoint is disabled in production" },
            { status: 403 }
        )
    }

    // Optional extra protection via secret header
    if (SEED_SECRET) {
        const providedSecret = req.headers.get('x-seed-secret')
        if (providedSecret !== SEED_SECRET) {
            return NextResponse.json(
                { success: false, error: "Invalid or missing x-seed-secret header" },
                { status: 401 }
            )
        }
    }

    try {
        const payload = await getPayload({ config });


        const posts = [
            {
                title: 'Getting Started with AI-Powered Customer Support',
                slug: 'getting-started-ai-customer-support',
                excerpt: 'Learn how AI can transform your customer support experience and boost satisfaction rates.',
                content: `
# Getting Started with AI-Powered Customer Support

AI-powered customer support is revolutionizing how businesses interact with their customers. In this guide, we'll explore the fundamentals of implementing AI chatbots and virtual assistants.

## Why AI Customer Support?

Traditional customer support can be costly and time-consuming. AI offers:

- **24/7 Availability**: Never miss a customer query
- **Instant Responses**: Reduce wait times dramatically
- **Scalability**: Handle thousands of conversations simultaneously
- **Cost Efficiency**: Reduce support costs by up to 30%

## Getting Started

1. Define your use cases
2. Choose the right AI platform
3. Train your AI with quality data
4. Monitor and optimize performance

Start small, measure results, and scale gradually for best results.
        `,
                author: 'Sarah Johnson',
                publishedAt: new Date('2024-01-15').toISOString(),
                status: 'published' as const,
            },
            {
                title: 'Top 10 Benefits of Website Chatbots in 2024',
                slug: 'top-10-benefits-website-chatbots-2024',
                excerpt: 'Discover the key advantages of implementing chatbots on your website this year.',
                content: `
# Top 10 Benefits of Website Chatbots in 2024

Website chatbots have become essential tools for modern businesses. Here are the top 10 benefits you should know about.

## 1. Improved Customer Engagement

Chatbots provide instant, personalized interactions that keep visitors engaged.

## 2. Lead Generation

Qualify leads automatically and capture contact information 24/7.

## 3. Reduced Support Costs

Automate up to 80% of routine customer queries.

## 4. Better Customer Insights

Collect valuable data about customer preferences and pain points.

## 5. Multilingual Support

Serve customers in their preferred language without hiring multilingual staff.

## 6-10: And More!

From appointment scheduling to product recommendations, chatbots offer endless possibilities for enhancing your website's functionality.
        `,
                author: 'Michael Chen',
                publishedAt: new Date('2024-01-20').toISOString(),
                status: 'published' as const,
            },
            {
                title: 'How to Train Your AI Chatbot for Better Conversations',
                slug: 'train-ai-chatbot-better-conversations',
                excerpt: 'Best practices for training your AI chatbot to deliver exceptional customer experiences.',
                content: `
# How to Train Your AI Chatbot for Better Conversations

Training your AI chatbot effectively is crucial for delivering great customer experiences. Follow these proven strategies.

## Data Quality Matters

Your chatbot is only as good as the data it's trained on. Focus on:

- **Real Conversations**: Use actual customer interactions
- **Diverse Scenarios**: Cover edge cases and common queries
- **Regular Updates**: Keep training data current

## Continuous Improvement

1. Monitor conversations regularly
2. Identify gaps in knowledge
3. Update training data
4. Test new responses
5. Gather user feedback

## Best Practices

- Start with a focused scope
- Use clear, conversational language
- Include personality and brand voice
- Test extensively before launch

Remember: training is an ongoing process, not a one-time task.
        `,
                author: 'Emily Rodriguez',
                publishedAt: new Date('2024-01-25').toISOString(),
                status: 'published' as const,
            },
            {
                title: 'AI vs Human Support: Finding the Right Balance',
                slug: 'ai-vs-human-support-right-balance',
                excerpt: 'Understanding when to use AI and when human touch is essential for customer support.',
                content: `
# AI vs Human Support: Finding the Right Balance

The future of customer support isn't AI replacing humans—it's AI and humans working together.

## When AI Excels

- Routine queries and FAQs
- After-hours support
- Initial triage and routing
- Data collection and qualification

## When Humans Are Essential

- Complex problem-solving
- Emotional situations
- High-value customers
- Escalated issues

## The Hybrid Approach

The most successful companies use AI to handle routine tasks, freeing human agents to focus on complex, high-value interactions.

### Implementation Strategy

1. Start with AI for simple queries
2. Create clear escalation paths
3. Train staff to work alongside AI
4. Monitor satisfaction metrics
5. Adjust the balance based on results

The goal is seamless handoffs between AI and human agents.
        `,
                author: 'David Park',
                publishedAt: new Date('2024-02-01').toISOString(),
                status: 'published' as const,
            },
            {
                title: 'Measuring ROI of Your AI Chatbot Implementation',
                slug: 'measuring-roi-ai-chatbot-implementation',
                excerpt: 'Key metrics and strategies to measure the return on investment of your chatbot.',
                content: `
# Measuring ROI of Your AI Chatbot Implementation

Understanding the ROI of your chatbot is crucial for justifying investment and optimizing performance.

## Key Metrics to Track

### Cost Savings
- Reduction in support tickets
- Decreased average handling time
- Lower staffing requirements

### Revenue Impact
- Lead generation volume
- Conversion rate improvements
- Upsell and cross-sell success

### Customer Satisfaction
- CSAT scores
- Response time improvements
- Resolution rates

## Calculating ROI

**ROI = (Gains - Costs) / Costs × 100**

### Typical Gains
- 30% reduction in support costs
- 25% increase in lead capture
- 40% improvement in response times

### Costs to Consider
- Platform fees
- Implementation costs
- Ongoing maintenance
- Training and optimization

Most businesses see positive ROI within 6-12 months.
        `,
                author: 'Lisa Thompson',
                publishedAt: new Date('2024-02-05').toISOString(),
                status: 'published' as const,
            },
            {
                title: 'Common Chatbot Mistakes and How to Avoid Them',
                slug: 'common-chatbot-mistakes-avoid',
                excerpt: 'Learn from others\' mistakes and build a better chatbot from day one.',
                content: `
# Common Chatbot Mistakes and How to Avoid Them

Building a successful chatbot requires avoiding common pitfalls. Here's what to watch out for.

## Mistake #1: Trying to Do Too Much

**Problem**: Overambitious scope leads to poor performance.

**Solution**: Start with 3-5 core use cases and expand gradually.

## Mistake #2: Poor Conversation Design

**Problem**: Robotic, unnatural interactions frustrate users.

**Solution**: Write conversational, branded responses with personality.

## Mistake #3: No Clear Escalation Path

**Problem**: Users get stuck when the bot can't help.

**Solution**: Always provide easy access to human support.

## Mistake #4: Ignoring Analytics

**Problem**: Missing opportunities for improvement.

**Solution**: Review conversation logs weekly and optimize continuously.

## Mistake #5: Set and Forget

**Problem**: Outdated information and declining performance.

**Solution**: Schedule regular updates and maintenance.

Avoid these mistakes and your chatbot will deliver better results faster.
        `,
                author: 'James Wilson',
                publishedAt: new Date('2024-02-10').toISOString(),
                status: 'published' as const,
            },
            {
                title: 'The Future of Conversational AI in Business',
                slug: 'future-conversational-ai-business',
                excerpt: 'Exploring emerging trends and technologies shaping the future of AI-powered conversations.',
                content: `
# The Future of Conversational AI in Business

Conversational AI is evolving rapidly. Here's what the future holds.

## Emerging Trends

### Multimodal Interactions
Combining text, voice, and visual elements for richer experiences.

### Emotional Intelligence
AI that recognizes and responds to customer emotions appropriately.

### Hyper-Personalization
Leveraging customer data for truly individualized conversations.

### Predictive Assistance
Anticipating customer needs before they ask.

## Technology Advances

- **Better NLP**: More accurate understanding of intent and context
- **Voice AI**: Natural speech recognition and generation
- **Integration**: Seamless connection with business systems
- **Automation**: End-to-end process automation

## Preparing for the Future

1. Invest in flexible, scalable platforms
2. Build strong data foundations
3. Focus on customer experience
4. Stay informed about AI developments
5. Experiment with new capabilities

The businesses that embrace conversational AI now will lead their industries tomorrow.
        `,
                author: 'Rachel Kim',
                publishedAt: new Date('2024-02-15').toISOString(),
                status: 'published' as const,
            },
            {
                title: 'Integrating Chatbots with Your Existing Tech Stack',
                slug: 'integrating-chatbots-existing-tech-stack',
                excerpt: 'A practical guide to connecting your chatbot with CRM, helpdesk, and other business tools.',
                content: `
# Integrating Chatbots with Your Existing Tech Stack

Successful chatbot implementation requires seamless integration with your existing tools.

## Essential Integrations

### CRM Systems
- Sync customer data automatically
- Update records in real-time
- Access customer history during conversations

### Helpdesk Software
- Create tickets from chatbot conversations
- Track resolution status
- Provide agents with full context

### Analytics Platforms
- Track user behavior
- Measure conversion funnels
- Optimize based on data

## Integration Approaches

### API-Based Integration
Most flexible but requires technical expertise.

### Native Integrations
Pre-built connectors for popular platforms.

### Middleware Solutions
Tools like Zapier for no-code integration.

## Best Practices

1. Map out data flows before starting
2. Ensure data security and compliance
3. Test integrations thoroughly
4. Monitor for errors and failures
5. Document integration architecture

Proper integration transforms your chatbot from a standalone tool into a powerful part of your business ecosystem.
        `,
                author: 'Tom Anderson',
                publishedAt: new Date('2024-02-20').toISOString(),
                status: 'published' as const,
            },
            {
                title: 'Building Trust with AI-Powered Customer Interactions',
                slug: 'building-trust-ai-customer-interactions',
                excerpt: 'Strategies for creating trustworthy and transparent AI experiences that customers love.',
                content: `
# Building Trust with AI-Powered Customer Interactions

Trust is essential for successful AI customer interactions. Here's how to build it.

## Transparency is Key

### Be Upfront About AI
- Clearly identify when customers are talking to a bot
- Explain what the AI can and cannot do
- Provide easy access to human support

### Data Privacy
- Communicate how data is used
- Comply with privacy regulations
- Give customers control over their information

## Reliability Matters

### Consistent Performance
- Ensure accurate responses
- Maintain uptime and availability
- Handle errors gracefully

### Continuous Improvement
- Act on customer feedback
- Fix issues quickly
- Update capabilities regularly

## Human Touch

### Empathy and Understanding
- Use warm, conversational language
- Acknowledge customer emotions
- Show genuine care for their concerns

### Seamless Handoffs
- Transfer to humans when needed
- Provide context to human agents
- Follow up on resolutions

## Building Confidence

1. Start with simple, low-risk interactions
2. Demonstrate value quickly
3. Be consistent and reliable
4. Listen to feedback
5. Evolve based on customer needs

Trust takes time to build but is essential for long-term success.
        `,
                author: 'Amanda Foster',
                publishedAt: new Date('2024-02-25').toISOString(),
                status: 'published' as const,
            },
        ];

        const createdPosts = [];

        for (const post of posts) {
            const created = await payload.create({
                collection: 'posts',
                data: post as any,
            });
            createdPosts.push(created);
        }

        return NextResponse.json({
            success: true,
            message: `Successfully created ${createdPosts.length} blog posts`,
            posts: createdPosts.map(p => ({ id: p.id, title: p.title, slug: p.slug })),
        });
    } catch (error) {
        console.error('Error seeding blog:', error);
        return NextResponse.json(
            {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            },
            { status: 500 }
        );
    }
}

