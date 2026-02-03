import { Navbar } from "@/components/Navbar"
import { AnimatedGridPattern } from "@/components/ui/AnimatedGridPattern"
import Link from 'next/link'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import Image from 'next/image'

export const dynamic = 'force-dynamic' // Force dynamic rendering
export const revalidate = 0 // Disable static generation

export default async function BlogPage() {
    try {
        const payload = await getPayload({ config: configPromise })

        // Fetch posts from Payload
        const posts = await payload.find({
            collection: 'posts',
            limit: 100,
            sort: '-createdAt',
        })

        return renderBlogPage(posts.docs)
    } catch (error) {
        console.error('Error loading blog:', error)
        return renderBlogPage([])
    }
}

function renderBlogPage(posts: any[]) {

    return (
        <div className="relative min-h-screen bg-background overflow-hidden selection:bg-blue-500/30">
            <AnimatedGridPattern
                numSquares={30}
                maxOpacity={0.1}
                duration={3}
                repeatDelay={1}
                className="fixed inset-0 z-0"
            />

            <div className="relative z-10">
                <Navbar />

                <div className="container mx-auto px-6 py-20">
                    <div className="text-center mb-16 space-y-4">
                        <h1 className="text-5xl md:text-6xl font-bold bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
                            Alenta Blog
                        </h1>
                        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                            Insights on improved conversions, website engagement, and AI agents.
                        </p>
                    </div>

                    {posts.length === 0 ? (
                        <div className="text-center py-20 bg-muted/20 rounded-2xl border border-muted/50">
                            <p className="text-muted-foreground">No posts found yet. Check back soon!</p>
                        </div>
                    ) : (
                        <div className="grid gap-8 md:grid-cols-2">
                            {posts.map((post: any) => (
                                <Link
                                    key={post.id}
                                    href={`/blog/${post.slug}`}
                                    className="group relative bg-card/50 backdrop-blur-sm border border-muted/50 rounded-2xl p-8 hover:border-blue-500/50 transition-all duration-300 hover:shadow-xl hover:shadow-blue-500/10"
                                >
                                    {post.featuredImage && typeof post.featuredImage === 'object' && 'url' in post.featuredImage && (
                                        <div className="relative w-full h-48 mb-6 rounded-xl overflow-hidden">
                                            <Image
                                                src={post.featuredImage.url}
                                                alt={post.title}
                                                fill
                                                className="object-cover group-hover:scale-105 transition-transform duration-300"
                                            />
                                        </div>
                                    )}

                                    <div className="space-y-4">
                                        <h2 className="text-2xl font-bold group-hover:text-blue-400 transition-colors">
                                            {post.title}
                                        </h2>

                                        {post.excerpt && (
                                            <p className="text-muted-foreground line-clamp-3">
                                                {post.excerpt}
                                            </p>
                                        )}

                                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                            {post.author && typeof post.author === 'object' && 'name' in post.author && (
                                                <span>By {post.author.name}</span>
                                            )}
                                            {post.publishedAt && (
                                                <span>
                                                    {new Date(post.publishedAt).toLocaleDateString('en-US', {
                                                        year: 'numeric',
                                                        month: 'long',
                                                        day: 'numeric'
                                                    })}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 text-blue-400 font-medium">
                                            Read more
                                            <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                            </svg>
                                        </div>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
