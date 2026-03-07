import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { createClient } from '@/lib/supabase/server';
import { headers } from 'next/headers';

export async function POST(req: Request) {
    // Guard: webhook secret must be configured
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
        console.error('[Stripe Webhook] STRIPE_WEBHOOK_SECRET is not configured');
        return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 503 });
    }

    if (!stripe) {
        console.error('[Stripe Webhook] Stripe not initialized');
        return NextResponse.json({ error: 'Stripe not initialized' }, { status: 503 });
    }

    const body = await req.text();
    const headersList = await headers();
    const signature = headersList.get('Stripe-Signature');

    // Guard: Stripe-Signature header is required for signature verification
    if (!signature) {
        console.error('[Stripe Webhook] Missing Stripe-Signature header');
        return NextResponse.json({ error: 'Missing Stripe-Signature header' }, { status: 400 });
    }

    let event;

    try {
        event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (error: any) {
        console.error(`[Stripe Webhook] Signature verification failed: ${error.message}`);
        return NextResponse.json({ error: `Webhook signature verification failed: ${error.message}` }, { status: 400 });
    }

    const session = event.data.object as any;
    const supabase = await createClient();

    try {
        switch (event.type) {
            case 'checkout.session.completed': {
                const subscriptionId = session.subscription;
                const customerId = session.customer;
                const userId = session.metadata?.userId; // Passed from checkout session

                // Guard: subscriptionId is required to retrieve plan details
                if (!subscriptionId) {
                    console.error('[Stripe Webhook] checkout.session.completed: missing subscriptionId', { sessionId: session.id });
                    break;
                }

                if (userId) {
                    const subscription = await stripe.subscriptions.retrieve(subscriptionId);

                    if (!subscription || !subscription.items?.data?.length) {
                        console.error('[Stripe Webhook] checkout.session.completed: subscription missing items', { subscriptionId });
                        break;
                    }

                    const priceId = subscription.items.data[0].price.id;

                    // Map priceId to plan_tier
                    let plan_tier = 'free';
                    if (priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_STARTER_MONTHLY || priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_STARTER_ANNUAL) plan_tier = 'starter';
                    else if (priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_GROWTH_MONTHLY || priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_GROWTH_ANNUAL) plan_tier = 'growth';
                    else if (priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_SCALE_MONTHLY || priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_SCALE_ANNUAL) plan_tier = 'scale';
                    else if (priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_EXISTING_MONTHLY || priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_EXISTING_ANNUAL) plan_tier = 'existing';

                    const { error: dbError } = await supabase.from('profiles').update({
                        stripe_customer_id: customerId,
                        stripe_subscription_id: subscriptionId,
                        plan_tier: plan_tier,
                        subscription_status: 'active',
                        current_period_end: new Date(subscription.current_period_end * 1000).toISOString()
                    }).eq('id', userId);

                    if (dbError) {
                        console.error('[Stripe Webhook] checkout.session.completed: DB update failed', { userId, error: dbError.message });
                    }
                } else {
                    console.warn('[Stripe Webhook] checkout.session.completed: missing userId in metadata', { sessionId: session.id });
                }
                break;
            }

            case 'invoice.payment_succeeded': {
                const subscriptionId = session.subscription;

                if (!subscriptionId) {
                    console.error('[Stripe Webhook] invoice.payment_succeeded: missing subscriptionId', { invoiceId: session.id });
                    break;
                }

                const subscription = await stripe.subscriptions.retrieve(subscriptionId);

                if (!subscription) {
                    console.error('[Stripe Webhook] invoice.payment_succeeded: subscription not found', { subscriptionId });
                    break;
                }

                const { error: dbError } = await supabase.from('profiles').update({
                    current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
                    subscription_status: 'active'
                }).eq('stripe_subscription_id', subscriptionId);

                if (dbError) {
                    console.error('[Stripe Webhook] invoice.payment_succeeded: DB update failed', { subscriptionId, error: dbError.message });
                }
                break;
            }

            case 'customer.subscription.updated': {
                const subscription = session;

                if (!subscription?.id) {
                    console.error('[Stripe Webhook] customer.subscription.updated: missing subscription id');
                    break;
                }

                const { error: dbError } = await supabase.from('profiles').update({
                    subscription_status: subscription.status,
                    current_period_end: new Date(subscription.current_period_end * 1000).toISOString()
                }).eq('stripe_subscription_id', subscription.id);

                if (dbError) {
                    console.error('[Stripe Webhook] customer.subscription.updated: DB update failed', { subscriptionId: subscription.id, error: dbError.message });
                }
                break;
            }

            case 'customer.subscription.deleted': {
                const subscription = session;

                if (!subscription?.id) {
                    console.error('[Stripe Webhook] customer.subscription.deleted: missing subscription id');
                    break;
                }

                const { error: dbError } = await supabase.from('profiles').update({
                    subscription_status: 'canceled',
                    plan_tier: 'free'
                }).eq('stripe_subscription_id', subscription.id);

                if (dbError) {
                    console.error('[Stripe Webhook] customer.subscription.deleted: DB update failed', { subscriptionId: subscription.id, error: dbError.message });
                }
                break;
            }

            default:
                // Log unhandled event types for observability
                console.log(`[Stripe Webhook] Unhandled event type: ${event.type}`);
        }
    } catch (error) {
        console.error('[Stripe Webhook] Error handling webhook event:', { type: event.type, error });
        return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
    }

    return NextResponse.json({ received: true });
}
