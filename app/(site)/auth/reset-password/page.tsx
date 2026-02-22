'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Loader2, Lock, CheckCircle2 } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { updatePassword } from '@/lib/actions/auth'

export default function ResetPasswordPage() {
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [isVerifying, setIsVerifying] = useState(true)
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null)
    const router = useRouter()
    const supabase = React.useMemo(() => createClient(), [])

    React.useEffect(() => {
        const handleSession = async () => {
            const { searchParams } = new URL(window.location.href)
            const code = searchParams.get('code')

            if (code) {
                const { error } = await supabase.auth.exchangeCodeForSession(code)
                if (error) {
                    setMessage({ type: 'error', text: 'Invalid or expired reset link. Please request a new one.' })
                }
            }
            setIsVerifying(false)
        }

        handleSession()
    }, [supabase])

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        if (password !== confirmPassword) {
            setMessage({ type: 'error', text: 'Passwords do not match.' })
            return
        }

        if (password.length < 8) {
            setMessage({ type: 'error', text: 'Password must be at least 8 characters long.' })
            return
        }

        setLoading(true)
        setMessage(null)

        try {
            const res = await updatePassword(password)
            if (res.success) {
                setMessage({ type: 'success', text: 'Password has been reset successfully! Redirecting to login...' })
                setTimeout(() => {
                    router.push('/login')
                }, 2000)
            } else {
                setMessage({ type: 'error', text: res.error || 'Failed to update password' })
            }
        } catch (error: any) {
            setMessage({ type: 'error', text: error.message })
        } finally {
            setLoading(false)
        }
    }

    if (isVerifying) {
        return (
            <div className="min-h-screen w-full flex items-center justify-center bg-black">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
            </div>
        )
    }

    return (
        <div className="min-h-screen w-full flex items-center justify-center bg-black p-4">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-purple-600/10 z-0" />

            <div className="w-full max-w-[440px] relative z-10">
                <div className="bg-zinc-900/50 backdrop-blur-2xl border border-white/5 p-8 rounded-[32px] shadow-2xl space-y-8">
                    <div className="flex flex-col items-center text-center space-y-4">
                        <Link href="/" className="mb-4">
                            <div className="relative h-8 w-32">
                                <Image
                                    src="/logo-white.png"
                                    alt="Alenta AI"
                                    fill
                                    className="object-contain"
                                    priority
                                />
                            </div>
                        </Link>
                        <h1 className="text-3xl font-bold tracking-tight text-white">Reset Password</h1>
                        <p className="text-zinc-400">Enter your new password below to secure your account.</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="password">New Password</Label>
                                <div className="relative">
                                    <Input
                                        id="password"
                                        type="password"
                                        placeholder="••••••••"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        required
                                        className="h-12 bg-white/5 border-white/10 focus:border-primary/50 transition-all pl-10"
                                    />
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="confirmPassword">Confirm New Password</Label>
                                <div className="relative">
                                    <Input
                                        id="confirmPassword"
                                        type="password"
                                        placeholder="••••••••"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        required
                                        className="h-12 bg-white/5 border-white/10 focus:border-primary/50 transition-all pl-10"
                                    />
                                    <CheckCircle2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                                </div>
                            </div>
                        </div>

                        {message && (
                            <div className={cn(
                                "text-sm p-4 rounded-2xl flex items-start gap-3 animate-in fade-in slide-in-from-top-1 duration-300",
                                message.type === 'success'
                                    ? "bg-green-500/10 text-green-400 border border-green-500/20"
                                    : "bg-red-500/10 text-red-400 border border-red-500/20"
                            )}>
                                {message.text}
                            </div>
                        )}

                        <Button
                            type="submit"
                            disabled={loading}
                            className="w-full h-12 rounded-2xl text-base font-bold bg-primary hover:bg-primary/90 text-white shadow-xl shadow-primary/20 transition-all uppercase tracking-wider"
                        >
                            {loading ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                                "Update Password"
                            )}
                        </Button>
                    </form>

                    <div className="text-center">
                        <Link
                            href="/login"
                            className="text-sm text-zinc-500 hover:text-white transition-colors"
                        >
                            Back to Login
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    )
}
