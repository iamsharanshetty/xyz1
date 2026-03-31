
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { notFound } from 'next/navigation'
import Image from 'next/image'
import { Navbar } from "@/components/Navbar"
import { AnimatedGridPattern } from "@/components/ui/AnimatedGridPattern"
import { cn } from "@/lib/utils"
import { Metadata } from 'next'
import { Post } from '@/payload-types'

export const revalidate = 3600;

export async function generateStaticParams() {
    try {
        const payload = await getPayload({ config: configPromise })
        const { docs: posts } = await payload.find({
            collection: 'posts',
            limit: 100, // Pre-render up to 100 posts
            select: {
                slug: true,
            },
        })

        return posts.map((post) => ({
            slug: post.slug,
        }))
    } catch (error) {
        console.error("Error generating static params:", error);
        return []
    }
}

interface PageProps {
    params: Promise<{
        slug: string
    }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { slug } = await params
    let post: Post | null = null;
    try {
        const payload = await getPayload({ config: configPromise })
        const { docs: posts } = await payload.find({
            collection: 'posts',
            where: {
                slug: {
                    equals: slug,
                },
            },
        })
        post = posts[0]
    } catch (error) {
        console.error("Error fetching post metadata:", error);
    }

    if (!post) {
        return {
            title: '404 - Post Not Found',
        }
    }

    return {
        title: post.meta?.title || post.title,
        description: post.meta?.description || post.excerpt,
        alternates: {
            canonical: post.meta?.canonicalUrl,
        },
    }
}

import Link from 'next/link'
import { ArrowLeft, Calendar, User } from 'lucide-react'

// ... existing meta logic (generateMetadata) ...

export default async function BlogPost({ params }: PageProps) {
    const { slug } = await params
    let post: Post | null = null;
    try {
        const payload = await getPayload({ config: configPromise })
        const { docs: posts } = await payload.find({
            collection: 'posts',
            where: {
                slug: {
                    equals: slug,
                },
            },
        })
        post = posts[0]
    } catch (error) {
        console.error("Error fetching post content:", error);
    }

    if (!post) {
        notFound()
    }

    // Calculate read time (rough estimate: 200 words per minute)
    // Extract text from Lexical JSON nodes if possible, or just rough estimate based on JSON size
    // For now, hardcode or basic checks
    const _readTime = "5 min read" // Placeholder or implement a util

    return (
        <div className="relative min-h-screen bg-background text-foreground font-sans selection:bg-purple-500/30">
            {/* Background Effects */}
            {/* Background Effects */}
            <AnimatedGridPattern
                numSquares={60}
                maxOpacity={0.1}
                duration={3}
                repeatDelay={1}
                className={cn(
                    "z-0 fixed blur-[3px]",
                    "[mask-image:radial-gradient(600px_circle_at_center,white,transparent)]",
                    "inset-x-0 inset-y-[-20%] h-[140%] skew-y-12 opacity-40 dark:opacity-20"
                )}
            />

            <div className="relative z-10 flex flex-col min-h-screen">
                <Navbar />

                <main className="flex-1 w-full max-w-5xl mx-auto px-6 py-32 md:py-40">
                    {/* Back Link */}
                    <div className="mb-8 md:mb-12">
                        <Link
                            href="/blog"
                            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors group"
                        >
                            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
                            Back to Blog
                        </Link>
                    </div>

                    <article>
                        {/* Header / Hero */}
                        <header className="mb-12 md:mb-16 text-center space-y-6 md:space-y-8">
                            <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight text-foreground leading-[1.15] md:leading-tight">
                                {post.title}
                            </h1>

                            {post.excerpt && (
                                <p className="text-lg md:text-xl text-zinc-600 dark:text-zinc-400 max-w-3xl mx-auto leading-relaxed">
                                    {post.excerpt}
                                </p>
                            )}

                            {/* Meta Row */}
                            <div className="flex flex-wrap items-center justify-center gap-4 md:gap-8 text-sm text-muted-foreground pt-4">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 rounded-full bg-secondary">
                                        <User className="w-4 h-4 text-foreground/70" />
                                    </div>
                                    <span className="font-medium text-foreground/80">Alenta Team</span>
                                    {/* Replace with post.author if available */}
                                </div>
                                <div className="w-px h-4 bg-border" />
                                {post.publishedAt && (
                                    <div className="flex items-center gap-2">
                                        <Calendar className="w-4 h-4" />
                                        <time dateTime={post.publishedAt} suppressHydrationWarning>
                                            {new Date(post.publishedAt).toLocaleDateString(undefined, {
                                                year: 'numeric',
                                                month: 'long',
                                                day: 'numeric'
                                            })}
                                        </time>
                                    </div>
                                )}
                                {/* <div className="w-px h-4 bg-border hidden sm:block" />
                                <div className="flex items-center gap-2 hidden sm:flex">
                                     <Clock className="w-4 h-4" />
                                     <span>{readTime}</span>
                                </div> */}
                            </div>
                        </header>

                        {/* Featured Image - Wide & Cinematic */}
                        {post.image && typeof post.image === 'object' && post.image.url && (
                            <div className="mb-16 md:mb-24 w-full">
                                <div className="relative aspect-[21/9] md:aspect-[2.4/1] w-full rounded-2xl md:rounded-3xl overflow-hidden border border-white/10 shadow-2xl group">
                                    <Image
                                        src={post.image.url}
                                        alt={post.image.alt || post.title}
                                        fill
                                        priority
                                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 ring-1 ring-inset ring-white/10 rounded-2xl md:rounded-3xl" />
                                </div>
                            </div>
                        )}

                        {/* Content Body */}
                        <div className="prose prose-lg prose-neutral dark:prose-invert mx-auto max-w-3xl
                            prose-headings:font-bold prose-headings:tracking-tight prose-h1:text-4xl prose-h2:text-3xl prose-h3:text-2xl
                            prose-a:text-primary prose-a:no-underline hover:prose-a:text-primary/80 hover:prose-a:underline
                            prose-img:rounded-xl prose-img:shadow-lg
                            prose-blockquote:border-l-primary prose-blockquote:bg-secondary/30 prose-blockquote:py-1 prose-blockquote:px-6 prose-blockquote:rounded-r-lg
                        ">
                            <RichText content={post.content} />
                        </div>
                    </article>

                    {/* Footer / CTA (Optional) */}
                    <div className="mt-24 pt-12 border-t border-border/40 text-center">
                        <p className="text-muted-foreground mb-6">Found this helpful? Share it with your team.</p>
                        {/* Social Share Buttons could go here */}
                        <div className="flex justify-center gap-4">
                            <Link href="/blog">
                                <button className="px-6 py-2.5 rounded-full bg-secondary text-secondary-foreground hover:bg-secondary/80 font-medium transition-colors">
                                    Read More Articles
                                </button>
                            </Link>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    )
}

// Improved RichText renderer
function RichText({ content }: { content: any }) {
    if (!content?.root?.children) return null

    return content.root.children.map((node: any, i: number) => {
        if (node.type === 'heading') {
            const Component = node.tag as any
            const sizeClass =
                node.tag === 'h1' ? 'text-4xl md:text-5xl mt-12 mb-6' :
                    node.tag === 'h2' ? 'text-3xl md:text-4xl mt-10 mb-5' :
                        node.tag === 'h3' ? 'text-2xl md:text-3xl mt-8 mb-4' :
                            'text-xl font-bold mt-6 mb-3';

            return <Component key={i} className={cn("font-bold tracking-tight text-foreground", sizeClass)}>
                {node.children.map((child: any) => child.text).join('')}
            </Component>
        }
        if (node.type === 'paragraph') {
            // Check if empty paragraph
            if (node.children.length === 0) return <br key={i} />
            return (
                <p key={i} className="mb-8 leading-loose text-zinc-800 dark:text-zinc-200 md:text-lg">
                    {node.children.map((child: any, j: number) => {
                        if (child.detail === 1 || child.format === 1) { // Bold logic check (simplified)
                            // Lexical formats are bitmasks, need robust check if possible, or just simpler text rendering for now
                        }
                        // Simple text rendering
                        // Ideally checking for bold/italic/link formats
                        let content = child.text;
                        if (child.format & 1) content = <strong>{content}</strong> // Bold
                        if (child.format & 2) content = <em>{content}</em> // Italic
                        if (child.format & 8) content = <u>{content}</u> // Underline
                        // Links are separate node types usually
                        return <span key={j}>{content}</span>
                    })}
                </p>
            )
        }
        if (node.type === 'list') {
            const ListTag = node.tag === 'ol' ? 'ol' : 'ul';
            return (
                <ListTag key={i} className={cn("my-6 pl-6 space-y-2 marker:text-primary", node.tag === 'ol' ? 'list-decimal' : 'list-disc')}>
                    {node.children.map((li: any, j: number) => (
                        <li key={j} className="text-zinc-800 dark:text-zinc-200 md:text-lg pl-2">
                            {li.children.map((child: any) => child.text).join('')}
                        </li>
                    ))}
                </ListTag>
            )
        }
        if (node.type === 'quote') {
            return (
                <blockquote key={i} className="my-8 border-l-4 border-primary pl-6 py-2 italic text-xl text-foreground/80 bg-primary/5 rounded-r-lg">
                    "{node.children.map((child: any) => child.text).join('')}"
                </blockquote>
            )
        }
        // Fallback for code blocks etc.
        return null
    })
}
