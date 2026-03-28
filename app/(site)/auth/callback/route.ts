import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { trackSignup } from '@/lib/services/firstPromoter'

export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url)
    const code = searchParams.get('code')
    // if "next" is in param, use it as the redirect URL
    const next = searchParams.get('next') ?? '/dashboard'

    if (code) {
        const supabase = await createClient()
        const { data, error } = await supabase.auth.exchangeCodeForSession(code)
        if (!error && data?.user) {
            const user = data.user
            // --- FirstPromoter Tracking for OAuth Signups ---
            try {
                if (user.email) {
                    const cookieStore = await cookies()
                    const tid = (await cookieStore).get('_fprom_tid')?.value
                    console.log('[Auth Callback] TID from cookie:', tid)
                    
                    if (tid) {
                        console.log('[Auth Callback] Tracking FirstPromoter signup for:', user.email)
                        trackSignup(user.email, tid).catch((err: any) => {
                            console.error('[Auth Callback] FirstPromoter tracking failed:', err.message)
                        })
                    } else {
                        console.warn('[Auth Callback] No _fprom_tid cookie found for user:', user.email)
                    }
                }
            } catch (trackErr) {
                console.warn('[Auth Callback] FirstPromoter tracking error:', trackErr)
            }
            // ---------------------------------------------

            // Dynamic redirect based on absolute or relative path
            const redirectUrl = next.startsWith('http') ? next : `${origin}${next}`
            return NextResponse.redirect(redirectUrl)
        } else {
            console.error('Auth Callback Error:', error)
        }
    }

    // return the user to an error page with instructions
    return NextResponse.redirect(`${origin}/auth/auth-code-error`)
}
