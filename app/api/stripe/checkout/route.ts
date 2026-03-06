import { NextResponse } from 'next/server';
import { getStripe } from '@/lib/stripe';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
    try {
        const stripe = await getStripe();

        // Fail fast if Stripe isn't configured
        if (!stripe) {
            return NextResponse.json(
                { error: 'Stripe is not configured. Please install the stripe package and set STRIPE_SECRET_KEY.' },
                { status: 503 }
            );
        }

        const supabase = await createClient();

        // Get authenticated user
        let user;
        try {
            const { data } = await supabase.auth.getUser();
            user = data.user;
        } catch (authError) {
            console.error('Supabase auth.getUser() failed:', authError);
            console.error('SUPABASE_URL defined:', !!process.env.NEXT_PUBLIC_SUPABASE_URL);
            return NextResponse.json({ error: 'Authentication service unavailable' }, { status: 500 });
        }

        if (!user) {
            console.error("No user found in session.");
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        let body: any;
        try {
            body = await req.json();
        } catch {
            return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
        }

        const { priceId } = body ?? {};

        if (!priceId) {
            return NextResponse.json({ error: 'Price ID is required' }, { status: 400 });
        }

        // Validate Stripe price ID format (must start with price_)
        if (typeof priceId !== 'string' || !priceId.startsWith('price_')) {
            return NextResponse.json({ error: 'Invalid price ID format' }, { status: 400 });
        }

        const session = await stripe.checkout.sessions.create({
            mode: 'subscription',
            payment_method_types: ['card'],
            client_reference_id: user.id,
            metadata: {
                userId: user.id,
            },
            line_items: [
                {
                    price: priceId,
                    quantity: 1,
                },
            ],
            success_url: `${process.env.NEXT_PUBLIC_SITE_URL}/dashboard?success=true`,
            cancel_url: `${process.env.NEXT_PUBLIC_SITE_URL}/pricing?canceled=true`,
        });

        return NextResponse.json({ url: session.url });
    } catch (error) {
        console.error('Stripe Checkout Error:', error);
        return NextResponse.json(
            { error: 'Internal Server Error', details: error instanceof Error ? error.message : String(error) },
            { status: 500 }
        );
    }
}
