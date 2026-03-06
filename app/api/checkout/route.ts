import { NextRequest, NextResponse } from 'next/server';
import { getStripe } from '@/lib/stripe';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  try {
    const stripe = await getStripe();

    if (!stripe) {
      return NextResponse.json(
        { error: 'Stripe is not configured. Please install the stripe package and set STRIPE_SECRET_KEY.' },
        { status: 503 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const { priceId, redirectUrl } = body ?? {};

    // Use provided priceId or fall back to env var
    const textPriceId = priceId || process.env.NEXT_PUBLIC_STRIPE_PRICE_ID;

    if (!textPriceId) {
      return NextResponse.json(
        { error: 'Price ID is required' },
        { status: 400 }
      );
    }

    // Validate Stripe price ID format (must start with price_)
    if (typeof textPriceId !== 'string' || !textPriceId.startsWith('price_')) {
      return NextResponse.json(
        { error: 'Invalid price ID format' },
        { status: 400 }
      );
    }

    // Validate redirectUrl if provided — must be a valid absolute http/https URL
    const origin = req.headers.get('origin') || '';
    let resolvedRedirectUrl = redirectUrl || origin;
    if (redirectUrl) {
      try {
        const parsed = new URL(redirectUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          return NextResponse.json(
            { error: 'redirectUrl must be an http or https URL' },
            { status: 400 }
          );
        }
        resolvedRedirectUrl = parsed.origin;
      } catch {
        return NextResponse.json(
          { error: 'Invalid redirectUrl format' },
          { status: 400 }
        );
      }
    }

    const session = await stripe.checkout.sessions.create({
      customer_email: user.email,
      line_items: [
        {
          price: textPriceId,
          quantity: 1,
        },
      ],
      mode: 'subscription',
      success_url: `${resolvedRedirectUrl}/dashboard?success=true`,
      cancel_url: `${resolvedRedirectUrl}/pricing?canceled=true`,
      metadata: {
        userId: user.id,
      },
    });

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (error: any) {
    console.error('Stripe Checkout Error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
