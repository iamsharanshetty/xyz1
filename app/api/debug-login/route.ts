
import { getPayload } from 'payload'
import configPromise from '@payload-config'
import { NextResponse } from 'next/server'

// Debug endpoints are restricted to development environments only
const IS_DEVELOPMENT = process.env.NODE_ENV === "development";

export async function POST(req: Request) {
    // Guard: dev-only endpoint
    if (!IS_DEVELOPMENT) {
        return NextResponse.json(
            { error: "This endpoint is only available in development mode" },
            { status: 403 }
        );
    }

    try {
        let body: any;
        try {
            body = await req.json()
        } catch {
            return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
        }

        // Validate required fields
        const { email, password } = body ?? {}

        if (!email || typeof email !== 'string' || email.trim().length === 0) {
            return NextResponse.json({ error: "email is required" }, { status: 400 })
        }

        if (!password || typeof password !== 'string' || password.length === 0) {
            return NextResponse.json({ error: "password is required" }, { status: 400 })
        }

        // Basic email format validation
        const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!EMAIL_REGEX.test(email.trim())) {
            return NextResponse.json({ error: "Invalid email format" }, { status: 400 })
        }

        console.log("[Debug Login] Attempting login for:", email.trim())

        const payload = await getPayload({ config: configPromise })
        console.log("[Debug Login] Payload initialized")

        try {
            const result = await payload.login({
                collection: 'users',
                data: {
                    email: email.trim(),
                    password,
                },
                req: req as any,
            })
            console.log("[Debug Login] Login successful")
            return NextResponse.json(result)
        } catch (loginErr: any) {
            console.error("[Debug Login] Login failed:", loginErr.message)
            // Return 401 for auth failures, 500 for unexpected errors
            const isAuthError = loginErr.message?.toLowerCase().includes('invalid') ||
                loginErr.message?.toLowerCase().includes('not found') ||
                loginErr.message?.toLowerCase().includes('incorrect')
            return NextResponse.json(
                { error: loginErr.message },
                { status: isAuthError ? 401 : 500 }
            )
        }
    } catch (err: any) {
        console.error("[Debug Login] Unexpected error:", err.message)
        return NextResponse.json({ error: "Internal server error" }, { status: 500 })
    }
}
