import { Navbar } from "@/components/Navbar"
import { AnimatedGridPattern } from "@/components/ui/AnimatedGridPattern"
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { notFound } from 'next/navigation'
import Image from 'next/image'
import { RichText } from '@payloadcms/richtext-lexical/react'
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

export const dynamic = 'force-dynamic' // Force dynamic rendering
export const revalidate = 0 // Disable static generation

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
    const slug = (await params).slug
    const payload = await getPayload({ config: configPromise })
    const posts = await payload.find({
        collection: 'posts',
        where: {
            slug: {
                equals: slug,
            },
        },
    })
    const post = posts.docs[0]

    if (!post) return { title: 'Post Not Found' }

    return {
        title: post.seoTitle || post.title,
        description: post.seoDescription || post.excerpt,
        keywords: post.keywords,
    }
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
    const slug = (await params).slug
    const payload = await getPayload({ config: configPromise })
    const posts = await payload.find({
        collection: 'posts',
        where: {
            slug: {
                equals: slug,
            },
        },
    })

    const post = posts.docs[0]

    if (!post) {
        notFound()
    }

    return (
        <div className="relative min-h-screen bg-background overflow-hidden selection:bg-blue-500/30">
            <Navbar />
            <AnimatedGridPattern
                numSquares={60}
                maxOpacity={0.05}
                duration={3}
                repeatDelay={1}
                className="z-0 opacity-30 sticky top-0"
            />

            <main className="relative z-10 container mx-auto px-6 py-32 max-w-4xl">
                <Link
                    href="/blog"
                    className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8 transition-colors"
                >
                    <ArrowLeft className="w-4 h-4" /> Back to Blog
                </Link>

                <article className="prose prose-slate dark:prose-invert max-w-none">
                    <header className="mb-10 text-center not-prose">
                        {post.category && (
                            <span className="inline-block px-3 py-1 mb-4 text-xs font-semibold text-blue-500 bg-blue-500/10 rounded-full">
                                {post.category}
                            </span>
                        )}
                        <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6">
                            {post.title}
                        </h1>
                        <div className="flex items-center justify-center gap-4 text-sm text-muted-foreground">
                            <span>Alenta Team</span>
                            <span>•</span>
                            <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                        </div>
                    </header>

                    {post.coverImage && typeof post.coverImage !== 'string' && post.coverImage.url && (
                        <div className="relative w-full aspect-video rounded-2xl overflow-hidden mb-12 border border-white/10 shadow-2xl">
                            <Image
                                src={post.coverImage.url}
                                alt={post.coverImage.alt || post.title}
                                fill
                                className="object-cover"
                            />
                        </div>
                    )}

                    <div className="glass-card p-8 md:p-12 rounded-3xl border border-white/5">
                        <RichText data={post.content} />
                    </div>
                </article>

                <div className="mt-20 border-t border-white/10 pt-10 text-center">
                    <h3 className="text-2xl font-bold mb-4">Ready to convert more visitors?</h3>
                    <p className="text-muted-foreground mb-8">
                        Let Alenta AI guide your visitors from browsing to buying.
                    </p>
                    <Link
                        href="/onboarding"
                        className="px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-lg transition-all shadow-lg shadow-blue-500/25 inline-block"
                    >
                        Start Free Trial
                    </Link>
                </div>
            </main>
        </div>
    )
}
