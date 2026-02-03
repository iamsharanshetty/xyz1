import { Navbar } from "@/components/Navbar"
import { AnimatedGridPattern } from "@/components/ui/AnimatedGridPattern"
import Link from 'next/link'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic' // Force dynamic rendering
export const revalidate = 0 // Disable static generation

export default async function BlogPage() {
    const supabase = await createClient()

    // Fetch posts directly from Supabase (posts table is in 'payload' schema)
    // @ts-ignore - payload schema not in generated types
    const { data: posts, error } = await supabase
        .schema('payload')
        .from('posts')
        .select('*')
        .order('createdAt', { ascending: false })
        .limit(100)

    if (error) {
        console.error('Error fetching posts:', error)
    }

    const postsData = posts || []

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
                <div className="space-y-4 mb-16 text-center">
                    <h1 className="text-4xl md:text-5xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-foreground to-foreground/70">
                        Alenta Blog
                    </h1>
                    <p className="text-lg text-muted-foreground">
                        Insights on improved conversions, website engagement, and AI agents.
                    </p>
                </div>

                {postsData.length === 0 ? (
                    <div className="text-center py-20 bg-muted/20 rounded-2xl border border-muted/50">
                        <p className="text-muted-foreground">No posts found yet. Check back soon!</p>
                    </div>
                ) : (
                    <div className="grid gap-8 md:grid-cols-2">
                        {postsData.map((post: any) => (
                            <Link
                                key={post.id}
                                href={`/blog/${post.slug}`}
                                className="group relative flex flex-col space-y-3 glass-card p-6 rounded-2xl hover:bg-white/5 dark:hover:bg-white/5 transition-all hover:scale-[1.01] hover:shadow-xl"
                            >
                                <div className="h-48 rounded-xl bg-gradient-to-br from-blue-500/10 to-purple-500/10 mb-2 border border-white/5 overflow-hidden relative">
                                    {post.coverImage && typeof post.coverImage !== 'string' && post.coverImage.url ? (
                                        <Image
                                            src={post.coverImage.url}
                                            alt={post.coverImage.alt || post.title}
                                            fill
                                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-muted-foreground/30 font-medium">
                                            Alenta
                                        </div>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    {post.category && (
                                        <span className="text-xs font-semibold text-blue-500 dark:text-blue-400 bg-blue-500/10 px-2 py-1 rounded-full w-fit">
                                            {post.category}
                                        </span>
                                    )}
                                    <h2 className="text-xl font-bold text-foreground group-hover:text-blue-500 transition-colors line-clamp-2">
                                        {post.title}
                                    </h2>
                                    <p className="text-sm text-muted-foreground line-clamp-3">
                                        {post.excerpt}
                                    </p>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </main>
        </div>
    )
}
