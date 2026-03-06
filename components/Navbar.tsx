"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { Menu, X, Sparkles } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/Button"
import { NeonButton } from "@/components/ui/NeonButton"
import { ThemeToggle } from "@/components/ThemeToggle"
import { createClient } from "@/lib/supabase/client"
import { UserNav } from "@/components/dashboard/UserNav"

export function Navbar({ forceScrolled }: { forceScrolled?: boolean }) {
    const [isMenuOpen, setIsMenuOpen] = React.useState(false)
    const [scrolled, setScrolled] = React.useState(false)
    const [user, setUser] = React.useState<any>(null)
    const [loading, setLoading] = React.useState(true)
    const router = useRouter()

    const handleCreateAgent = () => {
        if (user) {
            router.push('/dashboard/create')
        } else {
            router.push('/login?next=/dashboard/create')
        }
    }

    React.useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 20)
        }
        window.addEventListener("scroll", handleScroll)

        const checkUser = async () => {
            try {
                const supabase = createClient()
                const { data: { user } } = await supabase.auth.getUser()
                if (user) {
                    setUser({
                        email: user.email,
                        full_name: user.user_metadata?.full_name,
                        avatar_url: user.user_metadata?.avatar_url
                    })
                }
            } catch (e) {
                console.error(e)
            } finally {
                setLoading(false)
            }
        }
        checkUser()

        return () => window.removeEventListener("scroll", handleScroll)
    }, [])

    return (
        <>
            <motion.header
                className={cn(
                    "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
                    (scrolled || forceScrolled) ? "py-4" : "py-6"
                )}
                initial={{ y: -100 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.5 }}
            >
                <div className="container mx-auto px-4">
                    <nav className={cn(
                        "rounded-full border transition-all duration-300 flex items-center justify-between px-6 py-3",
                        (scrolled || forceScrolled)
                            ? "glass border-white/20 shadow-md"
                            : "bg-transparent border-transparent"
                    )}>
                        {/* Logo */}
                        <Link href="/" className="flex items-center gap-2 group">
                            <div className="relative h-8 w-32 transition-all duration-300">
                                <Image
                                    src="/logo-black.png"
                                    alt="Alenta AI"
                                    fill
                                    className="object-contain dark:hidden"
                                    priority
                                />
                                <Image
                                    src="/logo-white.png"
                                    alt="Alenta AI"
                                    fill
                                    className="object-contain hidden dark:block"
                                    priority
                                />
                            </div>
                        </Link>

                        {/* Desktop Nav & Actions */}
                        <div className="hidden md:flex items-center gap-8">
                            <div className="flex items-center gap-8">
                                {['Pricing', 'Blog'].map((item) => (
                                    <Link
                                        key={item}
                                        href={`/${item.toLowerCase()}`}
                                        className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors relative group"
                                    >
                                        {item}
                                        <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-foreground transition-all duration-300 group-hover:w-full opacity-0 group-hover:opacity-100" />
                                    </Link>
                                ))}
                            </div>

                            <div className="flex items-center gap-4">
                                <ThemeToggle />
                                <div className="w-px h-4 bg-border" />
                                {loading ? (
                                    <div className="h-9 w-20 bg-slate-100 dark:bg-slate-800 animate-pulse rounded-md" />
                                ) : user ? (
                                    <div className="flex items-center gap-4">
                                        <Link href="/dashboard">
                                            <NeonButton variant="ghost" size="sm" className="font-medium">
                                                Dashboard
                                            </NeonButton>
                                        </Link>
                                        <UserNav user={user} />
                                    </div>
                                ) : (
                                    <>
                                        <Link href="/login">
                                            <NeonButton variant="ghost" size="sm" className="font-medium">
                                                Log in
                                            </NeonButton>
                                        </Link>
                                        <button
                                            onClick={handleCreateAgent}
                                            className={cn(
                                                "relative px-5 py-2.5 rounded-full overflow-hidden",
                                                "bg-gradient-to-r from-primary via-primary to-purple-600 text-white font-semibold text-sm",
                                                "transition-all duration-300 hover:scale-105 active:scale-95",
                                                "flex items-center gap-2 group",
                                                "shadow-[0_4px_16px_rgba(139,92,246,0.4)] hover:shadow-[0_6px_24px_rgba(139,92,246,0.6)]",
                                                "border border-white/20 hover:border-white/30",
                                                "before:absolute before:inset-0 before:bg-gradient-to-r before:from-white/0 before:via-white/30 before:to-white/0 before:opacity-0 hover:before:opacity-100 before:transition-opacity before:duration-500 before:-translate-x-full hover:before:translate-x-full",
                                                "after:absolute after:inset-0 after:bg-gradient-to-br after:from-white/10 after:to-transparent after:opacity-0 hover:after:opacity-100 after:transition-opacity after:duration-300"
                                            )}
                                        >
                                            <Sparkles className="h-4 w-4 relative z-10 group-hover:rotate-12 group-hover:scale-110 transition-all duration-300" />
                                            <span className="relative z-10">Create your agent</span>
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Mobile Toggle */}
                        <button
                            className="md:hidden p-2 text-foreground"
                            onClick={() => setIsMenuOpen(!isMenuOpen)}
                        >
                            {isMenuOpen ? <X /> : <Menu />}
                        </button>
                    </nav>
                </div>
            </motion.header>

            {/* Mobile Menu */}
            <AnimatePresence>
                {isMenuOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        className="fixed inset-0 z-40 bg-background pt-24 px-4 md:hidden"
                    >
                        <nav className="flex flex-col gap-4 text-lg font-medium">
                            {['Pricing', 'Blog'].map((item) => (
                                <Link
                                    key={item}
                                    href={`/${item.toLowerCase()}`}
                                    onClick={() => setIsMenuOpen(false)}
                                    className="p-4 border-b border-border/50"
                                >
                                    {item}
                                </Link>
                            ))}
                            <div className="flex flex-col gap-4 mt-8">
                                <button
                                    onClick={handleCreateAgent}
                                    className={cn(
                                        "relative w-full px-6 py-3.5 rounded-full overflow-hidden",
                                        "bg-gradient-to-r from-primary via-primary to-purple-600 text-white font-semibold",
                                        "transition-all duration-300 hover:scale-[1.02] active:scale-98",
                                        "flex items-center justify-center gap-2 group",
                                        "shadow-[0_4px_16px_rgba(139,92,246,0.4)] hover:shadow-[0_6px_24px_rgba(139,92,246,0.6)]",
                                        "border border-white/20 hover:border-white/30",
                                        "before:absolute before:inset-0 before:bg-gradient-to-r before:from-white/0 before:via-white/30 before:to-white/0 before:opacity-0 hover:before:opacity-100 before:transition-opacity before:duration-500 before:-translate-x-full hover:before:translate-x-full",
                                        "after:absolute after:inset-0 after:bg-gradient-to-br after:from-white/10 after:to-transparent after:opacity-0 hover:after:opacity-100 after:transition-opacity after:duration-300"
                                    )}
                                >
                                    <Sparkles className="h-5 w-5 relative z-10 group-hover:rotate-12 group-hover:scale-110 transition-all duration-300" />
                                    <span className="relative z-10">Create your agent</span>
                                </button>
                                <Link href="/login" onClick={() => setIsMenuOpen(false)}>
                                    <NeonButton variant="ghost" className="w-full justify-center" size="lg">
                                        Log in
                                    </NeonButton>
                                </Link>
                            </div>
                        </nav>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    )
}
