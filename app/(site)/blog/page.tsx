import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { Navbar } from "@/components/Navbar"
import { AnimatedGridPattern } from "@/components/ui/AnimatedGridPattern"
import { cn } from "@/lib/utils"
import Link from 'next/link'
import Image from 'next/image'
import { Post } from '@/payload-types'
import { Calendar, ArrowRight } from 'lucide-react'
import { Footer } from "@/components/Footer"

export const dynamic = 'force-dynamic';

export default async function BlogPage() {
    let posts: Post[] = [];
    let errorMsg: string | null = null;
    try {
        const payload = await getPayload({ config: configPromise })
        const { docs: fetchedPosts } = await payload.find({
            collection: 'posts',
            sort: '-publishedAt',
        })
        posts = fetchedPosts;
    } catch (error: any) {
        console.error("Error fetching posts:", error);
        errorMsg = error.message || String(error);
    }

    return (
        <div className="relative min-h-screen bg-background text-foreground font-sans selection:bg-blue-500/30">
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

                <main className="flex-1 w-full max-w-7xl mx-auto px-6 py-32 md:py-40">
                    {/* Hero Section */}
                    <div className="text-center mb-20 md:mb-24 space-y-4">
                        <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground leading-tight">
                            Alenta Blog
                        </h1>
                        <p className="text-base md:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                            Insights on improved conversions, website engagement, and AI agents.
                        </p>
                    </div>

                    {posts.length === 0 ? (
                        <div className="text-center py-20 bg-secondary/30 rounded-3xl border border-border/40 backdrop-blur-sm">
                            <p className="text-muted-foreground text-lg">No posts found yet. Check back soon!</p>
                            {errorMsg && (
                                <p className="text-xs text-red-500/50 mt-4 tabular-nums">
                                    Debug Info: {errorMsg}
                                </p>
                            )}
                        </div>
                    ) : (
                        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
                            {posts.map((post: any) => (
                                <Link
                                    key={post.id}
                                    href={`/blog/${post.slug}`}
                                    className="group relative bg-card/40 backdrop-blur-xl border border-white/10 rounded-3xl overflow-hidden hover:border-purple-500/50 transition-all duration-500 hover:shadow-2xl hover:shadow-purple-500/20 flex flex-col h-full hover:-translate-y-1"
                                >
                                    {/* Featured Image */}
                                    <div className="relative h-56 w-full overflow-hidden bg-secondary/30">
                                        {post.image && typeof post.image !== 'string' && post.image.url ? (
                                            <Image
                                                src={post.image.url}
                                                alt={post.image.alt || post.title}
                                                fill
                                                className="object-cover transition-transform duration-700 group-hover:scale-110"
                                            />
                                        ) : (
                                            <div className="absolute inset-0 bg-gradient-to-br from-purple-500/20 via-blue-500/20 to-pink-500/20" />
                                        )}
                                        <div className="absolute inset-0 bg-gradient-to-t from-card/80 via-card/20 to-transparent opacity-60" />
                                    </div>

                                    {/* Content */}
                                    <div className="flex flex-col flex-grow p-6 md:p-7">
                                        {/* Meta */}
                                        <div className="flex items-center gap-3 mb-4">
                                            <span className="px-3 py-1 rounded-full text-xs font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">
                                                {post.category || 'Article'}
                                            </span>
                                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                <Calendar className="w-3.5 h-3.5" />
                                                <time suppressHydrationWarning>
                                                    {new Date(post.publishedAt).toLocaleDateString(undefined, {
                                                        month: 'short',
                                                        day: 'numeric',
                                                        year: 'numeric'
                                                    })}
                                                </time>
                                            </div>
                                        </div>

                                        {/* Title */}
                                        <h2 className="text-xl md:text-2xl font-bold mb-3 text-foreground group-hover:text-purple-400 transition-colors line-clamp-2 leading-tight">
                                            {post.title}
                                        </h2>

                                        {/* Excerpt */}
                                        {post.excerpt && (
                                            <p className="text-muted-foreground/90 line-clamp-3 text-sm md:text-base mb-6 flex-grow leading-relaxed">
                                                {post.excerpt}
                                            </p>
                                        )}

                                        {/* Read More Link */}
                                        <div className="flex items-center text-sm font-medium text-purple-400 group-hover:gap-3 gap-2 transition-all">
                                            <span>Read Article</span>
                                            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                                        </div>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}

                </main>
                <Footer />
            </div>
        </div >
    )
}
