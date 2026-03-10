import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

export async function middleware(request: NextRequest) {
    let response = NextResponse.next({
        request: {
            headers: request.headers,
        },
    });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
        throw new Error("Missing Supabase environment variables in middleware");
    }

    const supabase = createServerClient(
        supabaseUrl,
        supabaseAnonKey,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll();
                },
                setAll(cookiesToSet: { name: string; value: string; options: any }[]) {
                    try {
                        cookiesToSet.forEach(({ name, value, options }) =>
                            request.cookies.set(name, value)
                        );
                        response = NextResponse.next({
                            request,
                        });
                        cookiesToSet.forEach(({ name, value, options }) =>
                            response.cookies.set(name, value, options)
                        );
                    } catch (error) {
                        // Safe fallback for cookie errors
                        console.error("[Middleware] Cookie set error:", error);
                    }
                },
            },
        }
    );

    // Refresh session if expired - required for Server Components
    // https://supabase.com/docs/guides/auth/server-side/nextjs
    const {
        data: { user },
        error,
    } = await supabase.auth.getUser()

    // Protect /dashboard routes and other protected areas
    const protectedPaths = ["/dashboard", "/onboarding", "/agent-setup"];
    const isProtected = protectedPaths.some((path) => request.nextUrl.pathname.startsWith(path));
    const isPreview = request.nextUrl.pathname.match(/^\/dashboard\/agent\/[^/]+\/preview(\/.*)?$/);

    if (isProtected && !isPreview) {
        if (!user || user.is_anonymous) {
            console.log(`[Middleware] Blocking ${user?.is_anonymous ? 'anonymous ' : ''}access to protected path: ${request.nextUrl.pathname}`);
            const loginUrl = new URL("/login", request.url);
            loginUrl.searchParams.set("redirect", request.nextUrl.pathname);
            return NextResponse.redirect(loginUrl);
        } else {
            // User is authenticated and allowed to proceed
        }
    }

    // Optional: Redirect root / to /dashboard if logged in
    // Disabled to allow viewing the landing page (which is now the main AI interface)
    // if (request.nextUrl.pathname === "/" && user) {
    //     console.log(`[Middleware] Redirecting root access to /dashboard`)
    //     return NextResponse.redirect(new URL("/dashboard", request.url));
    // }

    return response
}

export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         * - api/ (API routes - handled separately or let through)
         * - login/ (login page)
         * - auth/ (auth callback routes)
         */
        "/((?!_next/static|_next/image|favicon.ico|api|login|auth|admin|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    ],
};
