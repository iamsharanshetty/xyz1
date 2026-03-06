// @ts-nocheck
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config({ path: path.resolve(__dirname, '../.env.local') })

import configPromise from '../payload.config'
import { getPayload } from 'payload'
import fs from 'fs'

const SOURCE_DIR = 'C:\\Users\\User\\Documents\\Alenta_dumpers\\blog'

const BLOG_POSTS = [
    {
        title: "Your Website Is Silent & It’s Costing You Customers",
        slug: "your-website-is-silent-costing-customers",
        imageName: "YOUR WEBSITE IS SILENT & IT'S COSTING YOU CUSTOMERS.jpeg",
        excerpt: "Most websites fail to convert because they don’t communicate. Learn why silent, static websites lose customers and how interactive AI changes performance.",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "heading",
                        tag: "h1",
                        children: [{ type: "text", text: "Your Website Is Silent & It’s Costing You Customers" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ type: "text", text: "Most websites operate like a digital brochure—static, silent, and waiting for the visitor to do all the work. If a potential customer lands on your site and has a question, they have to dig through pages, fill out a form, and wait. In the age of instant gratification, that silence is costing you revenue." }]
                    },
                    {
                        type: "heading",
                        tag: "h2",
                        children: [{ type: "text", text: "The Problem with Static Websites" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ type: "text", text: "Static websites were fine in 2010. Today, they are conversion killers. Visitors leave because they can't find what they need instantly. A silent website is like a physical store with no employees—customers walk in, look around, get confused, and walk out." }]
                    },
                    {
                        type: "heading",
                        tag: "h2",
                        children: [{ type: "text", text: "The Interactive Solution" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ type: "text", text: "Adding an AI website representative changes the dynamic entirely. Instead of a passive experience, your website becomes an active sales agent, greeting visitors, answering questions, and guiding them to the checkout or booking page." }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        },
        meta: {
            title: "Your Website Is Silent — And It’s Costing You Customers | Alenta",
            description: "Most websites fail to convert because they don’t communicate. Learn why silent, static websites lose customers and how interactive AI changes performance.",
            canonicalUrl: "https://alenta.ai/your-website-is-silent-costing-customers"
        }
    },
    {
        title: "Why Static Websites No Longer Convert in 2026",
        slug: "why-static-websites-no-longer-convert-2026",
        imageName: "Why Static Websites No Longer Convert in 2026.jpeg",
        excerpt: "Static websites fail to convert in 2026 because visitors expect clarity, interaction, and guidance. Learn why interactive websites perform better.",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "heading",
                        tag: "h1",
                        children: [{ type: "text", text: "Why Static Websites No Longer Convert in 2026" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ type: "text", text: "The internet has evolved. User behavior has shifted from passive consumption to active engagement. Verification of this trend is everywhere: social media feeds are algorithmic, support is instant, and apps are predictive. Yet, most business websites are stuck in the past." }]
                    },
                    {
                        type: "heading",
                        tag: "h2",
                        children: [{ type: "text", text: "What Today’s Visitors Expect" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ type: "text", text: "Visitors in 2026 expect immediate value. They don't want to read dense paragraphs; they want answers. If your site doesn't engage them within seconds, they bounce to a competitor who does." }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        },
        meta: {
            title: "Why Static Websites No Longer Convert in 2026 | Alenta",
            description: "Static websites fail to convert in 2026 because visitors expect clarity, interaction, and guidance. Learn why interactive websites perform better.",
            canonicalUrl: "https://alenta.ai/why-static-websites-no-longer-convert-2026"
        }
    },
    {
        title: "Interactive Websites Are the Future of Conversions",
        slug: "interactive-websites-future-of-conversions",
        imageName: "Websites Are the Future of Conversions.jpeg",
        excerpt: "Interactive websites guide visitors, answer questions, and reduce hesitation. Learn why interaction is becoming the new standard for conversions.",
        content: {
            root: {
                type: "root",
                children: [
                    {
                        type: "heading",
                        tag: "h1",
                        children: [{ type: "text", text: "Interactive Websites Are the Future of Conversions" }]
                    },
                    {
                        type: "paragraph",
                        children: [{ type: "text", text: "Interaction builds trust. When a website responds to a user's input—whether through a conversational agent, a dynamic form, or personalized content—it creates a connection. That connection is the foundation of conversion." }]
                    }
                ],
                direction: "ltr",
                format: "",
                indent: 0,
                version: 1
            }
        },
        meta: {
            title: "Interactive Websites Are the Future of Conversions | Alenta",
            description: "Interactive websites guide visitors, answer questions, and reduce hesitation. Learn why interaction is becoming the new standard for conversions.",
            canonicalUrl: "https://alenta.ai/interactive-websites-future-of-conversions"
        }
    }
]

const seed = async () => {
    console.log("Loading config...")
    console.log("DATABASE_URL present:", !!process.env.DATABASE_URL)
    console.log("PAYLOAD_SECRET present:", !!process.env.PAYLOAD_SECRET)

    try {
        console.log("Initializing Payload...")
        const payload = await getPayload({ config: configPromise })
        console.log("Payload initialized.")

        for (const post of BLOG_POSTS) {

            // Check if exists
            const existing = await payload.find({
                collection: 'posts',
                where: {
                    slug: { equals: post.slug }
                }
            })

            let postId = null
            if (existing.totalDocs > 0) {
                console.log(`Updating ${post.title}...`)
                postId = existing.docs[0].id
            } else {
                console.log(`Creating ${post.title}...`)
            }

            // Upload Image
            let imageId = null
            const imagePath = path.join(SOURCE_DIR, post.imageName)
            if (fs.existsSync(imagePath)) {
                console.log(`Uploading image: ${post.imageName}`)
                const data = fs.readFileSync(imagePath)
                const media = await payload.create({
                    collection: 'media',
                    data: {
                        alt: post.title
                    },
                    file: {
                        data,
                        name: post.imageName,
                        mimetype: 'image/jpeg',
                        size: data.length
                    }
                })
                imageId = media.id
            } else {
                console.warn(`Image not found: ${imagePath}`)
            }

            // Create or Update Post
            if (postId) {
                await payload.update({
                    collection: 'posts',
                    id: postId,
                    data: {
                        title: post.title, // Ensure title is updated if needed
                        slug: post.slug,
                        excerpt: post.excerpt,
                        content: post.content,
                        image: imageId,
                        meta: post.meta
                    }
                })
                console.log(`Updated post: ${post.title}`)
            } else {
                await payload.create({
                    collection: 'posts',
                    data: {
                        title: post.title,
                        slug: post.slug,
                        excerpt: post.excerpt,
                        content: post.content,
                        publishedAt: new Date().toISOString(),
                        image: imageId,
                        meta: post.meta
                    }
                })
                console.log(`Created post: ${post.title}`)
            }
        }

        process.exit(0)
    } catch (e) {
        console.error("Seed failed:", e)
        process.exit(1)
    }
}

seed()
