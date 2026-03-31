// @ts-nocheck

import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'

// Manually load .env.local
const envPath = path.resolve(process.cwd(), '.env.local')
if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf-8')
    envContent.split('\n').forEach(line => {
        const [key, ...valueParts] = line.split('=')
        if (key && valueParts.length > 0) {
            let value = valueParts.join('=').trim()
            if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)
            process.env[key.trim()] = value
        }
    })
}

import configPromise from './payload.config'
import { getPayload } from 'payload'

const IMAGES_DIR = 'C:\\Users\\User\\Documents\\Alenta_dumpers\\blog'

const posts = [
    {
        title: "Your Website Is Silent & It’s Costing You Customers",
        slug: "your-website-is-silent-costing-customers",
        excerpt: "Most websites fail to convert because they don’t communicate. Learn why silent, static websites lose customers and how interactive AI changes performance.",
        category: "Website Conversion Optimization",
        seoTitle: "Your Website Is Silent & It’s Costing You Customers | Alenta",
        seoDescription: "Most websites fail to convert because they don’t communicate. Learn why silent, static websites lose customers and how interactive AI changes performance.",
        keywords: "silent website conversions, why websites don’t convert, static website problems, website visitor confusion, interactive websites, AI website representative, website engagement optimization",
        imageFile: "1.jpeg",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "paragraph",
                        children: [{ text: "Most business websites look modern. They load quickly, have clean design, and contain all the “right” information.", type: "text" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ text: "Yet many still fail at their most important job: converting visitors into customers.", type: "text" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ text: "The reason is rarely traffic, design, or even pricing. The real issue is simpler and more costly.", type: "text" }]
                    },
                    {
                        type: "heading",
                        tag: "h2",
                        children: [{ text: "Your website is silent.", type: "text" }]
                    },
                    {
                        type: "heading",
                        tag: "h3",
                        children: [{ text: "The modern visitor problem", type: "text" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ text: "Today’s visitors don’t browse websites the way they used to. They don’t patiently read pages from top to bottom or explore every menu item.", type: "text" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ text: "Instead, they arrive with specific questions:", type: "text" }]
                    },
                    {
                        type: "list",
                        tag: "ul",
                        listType: "bullet",
                        children: [
                            { type: "listitem", children: [{ type: "text", text: "Is this right for my situation?" }] },
                            { type: "listitem", children: [{ type: "text", text: "What exactly do you offer?" }] },
                            { type: "listitem", children: [{ type: "text", text: "How much does it cost?" }] },
                            { type: "listitem", children: [{ type: "text", text: "What should I do next?" }] }
                        ]
                    },
                    {
                        type: "paragraph",
                        children: [{ text: "If those answers aren’t immediately clear, visitors leave. Not because they aren’t interested, but because confusion creates hesitation — and hesitation kills conversions.", type: "text" }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        }
    },
    {
        title: "Why Static Websites No Longer Convert in 2026",
        slug: "why-static-websites-no-longer-convert-2026",
        excerpt: "Static websites fail to convert in 2026 because visitors expect clarity, interaction, and guidance. Learn why interactive websites perform better.",
        category: "Website Optimization",
        seoTitle: "Why Static Websites No Longer Convert in 2026 | Alenta",
        seoDescription: "Static websites fail to convert in 2026 because visitors expect clarity, interaction, and guidance. Learn why interactive websites perform better.",
        keywords: "static websites convert 2026, static website conversion, why static websites fail, website conversion trends 2026, modern website expectations, interactive websites, website engagement optimization",
        imageFile: "2.jpeg",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "paragraph",
                        children: [{ text: "For years, businesses believed that a well-designed website was enough to convert visitors. Clean layouts, polished copy, and fast load times were considered the standard.", type: "text" }]
                    },
                    {
                        type: "heading",
                        tag: "h2",
                        children: [{ text: "In 2026, that standard has changed.", type: "text" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ text: "Today’s visitors don’t want to browse websites. They want answers. They want clarity. And they want it immediately.", type: "text" }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        }
    },
    {
        title: "Interactive Websites Are the Future of Conversions",
        slug: "interactive-websites-future-of-conversions",
        excerpt: "Interactive websites guide visitors, answer questions in real time, and reduce hesitation. Learn why interaction is becoming the new standard for conversions.",
        category: "Website Conversion Optimization",
        seoTitle: "Interactive Websites Are the Future of Conversions | Alenta",
        seoDescription: "Interactive websites guide visitors, answer questions in real time, and reduce hesitation. Learn why interaction is becoming the new standard for conversions.",
        keywords: "interactive websites, AI website interaction, website engagement, conversion optimization, AI website representative",
        imageFile: "3.jpeg",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "paragraph",
                        children: [{ text: "For years, websites have been treated as digital brochures. They display information, describe services, and hope visitors figure out what to do next. That model no longer works.", type: "text" }]
                    },
                    {
                        type: "heading",
                        tag: "h2",
                        children: [{ text: "Why static websites struggle to convert", type: "text" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ text: "Static websites present the same information to every visitor, regardless of intent. They assume people will read, interpret, and navigate on their own.", type: "text" }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        }
    },
    {
        title: "How Visitors Actually Make Decisions on Websites Today",
        slug: "how-visitors-make-decisions-on-websites-today",
        excerpt: "Modern website visitors make fast, intent-driven decisions. Learn how clarity, guidance, and interaction shape how people decide on websites today.",
        category: "Conversion Psychology",
        seoTitle: "How Visitors Actually Make Decisions on Websites Today | Alenta",
        seoDescription: "Modern website visitors make fast, intent-driven decisions. Learn how clarity, guidance, and interaction shape how people decide on websites today.",
        keywords: "website visitor decision making, visitor behavior on websites, how users decide online, website conversion psychology, user intent websites, modern website behavior",
        imageFile: "4.jpeg",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "paragraph",
                        children: [{ text: "Most businesses assume visitors arrive on their website ready to read, explore, and carefully evaluate every detail. In reality, modern visitors behave very differently.", type: "text" }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        }
    },
    {
        title: "How to Turn Website Visitors Into Qualified Conversations",
        slug: "turn-website-visitors-into-qualified-conversations",
        excerpt: "Learn how to convert website visitors into qualified conversations by guiding intent, reducing hesitation, and replacing forms with interaction.",
        category: "Website Conversion Optimization",
        seoTitle: "How to Turn Website Visitors Into Qualified Conversations | Alenta",
        seoDescription: "Learn how to convert website visitors into qualified conversations by guiding intent, reducing hesitation, and replacing forms with interaction.",
        keywords: "qualified website conversations, website visitor engagement, website lead qualification, conversation-based conversion, how to qualify website leads, interactive website strategy",
        imageFile: "5 (2).jpeg",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "paragraph",
                        children: [{ text: "Most websites focus on getting visitors in. Very few focus on what happens next. Traffic alone doesn’t create growth. Conversations do.", type: "text" }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        }
    },
    {
        title: "How Consultants Can Use AI to Explain Complex Offers Clearly",
        slug: "how-consultants-use-ai-to-explain-complex-offers",
        excerpt: "Discover how consultants can use AI to explain complex offers clearly, guide visitor understanding, and improve lead quality without overwhelming prospects.",
        category: "Consulting Marketing",
        seoTitle: "How Consultants Can Use AI to Explain Complex Offers Clearly | Alenta",
        seoDescription: "Discover how consultants can use AI to explain complex offers clearly, guide visitor understanding, and improve lead quality without overwhelming prospects.",
        keywords: "ai for consultants, explain consulting offers, consultant website clarity, ai website assistant for consultants, qualified consulting leads, consultant conversion optimization",
        imageFile: "6.jpeg",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "paragraph",
                        children: [{ text: "Consultants sell expertise, not products. And that makes their websites harder to get right.", type: "text" }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        }
    },
    {
        title: "Why Most Websites Fail to Convert",
        slug: "why-most-websites-fail-to-convert",
        excerpt: "Most websites fail to convert not because of traffic or design, but because they lack clarity. Learn why static websites fall short and what modern visitors expect.",
        category: "Website Conversion Optimization",
        seoTitle: "Why Most Websites Fail to Convert | Alenta",
        seoDescription: "Most websites fail to convert not because of traffic or design, but because they lack clarity. Learn why static websites fall short and what modern visitors expect.",
        keywords: "websites fail to convert 2026, website conversion problems, why websites don’t convert, static website limitations, website visitor behavior 2026, interactive websites, website clarity optimization",
        imageFile: "7(2).jpeg",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "paragraph",
                        children: [{ text: "In 2026, most websites will fail because of poor design, slow load times, or lack of traffic. They fail because they no longer match how people make decisions online.", type: "text" }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        }
    },
    {
        title: "How Alenta Helps Businesses Close More Sales",
        slug: "alenta-close-more-sales-from-website",
        excerpt: "Learn how Alenta helps businesses convert website visitors into sales by answering questions, guiding decisions, and reducing visitor hesitation.",
        category: "Website Conversion Optimization",
        seoTitle: "How Alenta Helps Businesses Close More Sales From Their Website",
        seoDescription: "Learn how Alenta helps businesses convert website visitors into sales by answering questions, guiding decisions, and reducing visitor hesitation.",
        keywords: "close more sales from website, website sales conversion, turn website visitors into customers, increase website sales, AI website representative, website visitor guidance, website conversion optimization, AI for website sales, converting website traffic",
        imageFile: "8 (1).jpeg",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "paragraph",
                        children: [{ text: "Most websites are built to inform, not to sell. They list services, describe features, and explain benefits — but when a visitor arrives with questions or uncertainty, the website stays silent. That silence is where sales are lost.", type: "text" }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        }
    },
    {
        title: "From Browsing to Buying: How Alenta Guides Visitors",
        slug: "from-browsing-to-buying-ai-website-guidance",
        excerpt: "Discover how Alenta helps businesses guide website visitors from browsing to buying by answering questions, reducing hesitation, and driving confident purchases.",
        category: "Customer Journey",
        seoTitle: "From Browsing to Buying: How Alenta Guides Visitors to Purchase",
        seoDescription: "Discover how Alenta helps businesses guide website visitors from browsing to buying by answering questions, reducing hesitation, and driving confident purchases.",
        keywords: "from browsing to buying, guide website visitors to purchase, website visitor journey, increase website purchases, turn visitors into buyers, AI website guidance, website conversion optimization, AI for website sales, visitor decision making",
        imageFile: "911.jpeg",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "paragraph",
                        children: [{ text: "Most website visitors don’t arrive ready to buy. They arrive browsing, comparing, and trying to understand whether a business is right for them.", type: "text" }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        }
    }
]

const seed = async () => {
    // Force allow self-signed certificates for local development
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

    const payload = await getPayload({ config: configPromise })

    console.log("Cleaning up existing posts and media...")
    await payload.delete({
        collection: 'posts',
        where: { id: { exists: true } }
    })
    await payload.delete({
        collection: 'media',
        where: { id: { exists: true } }
    })

    console.log("Seeding blog posts and media...")

    for (const post of posts) {
        try {
            const imagePath = path.join(IMAGES_DIR, post.imageFile)
            let mediaId = null

            if (fs.existsSync(imagePath)) {
                console.log(`Uploading image: ${post.imageFile}`)
                const media = await payload.create({
                    collection: 'media',
                    data: {
                        alt: post.title,
                    },
                    file: {
                        data: fs.readFileSync(imagePath),
                        name: post.imageFile,
                        mimetype: 'image/jpeg',
                        size: fs.statSync(imagePath).size,
                    },
                })
                mediaId = media.id
            } else {
                console.warn(`File not found: ${imagePath}`)
            }

            await payload.create({
                collection: 'posts',
                data: {
                    ...post,
                    coverImage: mediaId,
                },
            })
            console.log(`Created: ${post.title}`)
        } catch (e) {
            console.error(`Failed to create ${post.title}:`, e)
        }
    }

    console.log("Done!")
    process.exit(0)
}

seed()

