
import { getPayload } from 'payload'
import configPromise from '@payload-config'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
    try {
        const body = await req.json()
        console.log("[Debug Login] Received body:", body)

        const payload = await getPayload({ config: configPromise })
        console.log("[Debug Login] Payload initialized")

        try {
            const result = await payload.login({
                collection: 'users',
                data: {
                    email: body.email,
                    password: body.password,
                },
                req: req as any,
            })
            console.log("[Debug Login] Login successful")
            return NextResponse.json(result)
        } catch (loginErr: any) {
            console.error("[Debug Login] Login failed with error:")
            console.error(loginErr)
            if (loginErr.stack) {
                console.error(loginErr.stack)
            }
            return NextResponse.json({ error: loginErr.message, stack: loginErr.stack }, { status: 500 })
        }
    } catch (err: any) {
        console.error("[Debug Login] General error:")
        console.error(err)
        return NextResponse.json({ error: err.message }, { status: 500 })
    }
}
