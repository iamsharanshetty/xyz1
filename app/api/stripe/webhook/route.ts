import { NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { createClient } from '@/lib/supabase/server';
import { headers } from 'next/headers';

export async function POST(req: Request) {
    const body = await req.text();
    const headersList = await headers();
    const signature = headersList.get('Stripe-Signature') as string;

    let event;

    try {
        if (!stripe) {
            console.error('Stripe not initialized');
            return NextResponse.json({ error: 'Stripe not initialized' }, { status: 503 });
        }
        event = stripe.webhooks.constructEvent(
            body,
            signature,
            process.env.STRIPE_WEBHOOK_SECRET!
        );
    } catch (error: any) {
        console.error(`Webhook Error: ${error.message}`);
        return NextResponse.json({ error: `Webhook Error: ${error.message}` }, { status: 400 });
    }

    const session = event.data.object as any;
    const supabase = await createClient();

    try {
        switch (event.type) {
            case 'checkout.session.completed': {
                // Subscription created
                const subscriptionId = session.subscription;
                const customerId = session.customer;
                const userId = session.metadata.userId; // Passed from checkout session

                if (userId) {
                    // Get subscription details to find plan info if needed, or infer from price
                    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
                    const priceId = subscription.items.data[0].price.id;

                    // Map priceId to plan_tier
                    let plan_tier = 'free';
                    if (priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_STARTER_MONTHLY || priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_STARTER_ANNUAL) plan_tier = 'starter';
                    else if (priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_GROWTH_MONTHLY || priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_GROWTH_ANNUAL) plan_tier = 'growth';
                    else if (priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_SCALE_MONTHLY || priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_SCALE_ANNUAL) plan_tier = 'scale';
                    else if (priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_EXISTING_MONTHLY || priceId === process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_EXISTING_ANNUAL) plan_tier = 'existing';

                    await supabase.from('profiles').update({
                        stripe_customer_id: customerId,
                        stripe_subscription_id: subscriptionId,
                        plan_tier: plan_tier,
                        subscription_status: 'active',
                        current_period_end: new Date(subscription.current_period_end * 1000).toISOString()
                    }).eq('id', userId);
                }
                break;
            }
            case 'invoice.payment_succeeded': {
                // Renewed
                const subscriptionId = session.subscription;
                const subscription = await stripe.subscriptions.retrieve(subscriptionId);

                await supabase.from('profiles').update({
                    current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
                    subscription_status: 'active'
                }).eq('stripe_subscription_id', subscriptionId);
                break;
            }
            case 'customer.subscription.updated': {
                const subscription = session;
                await supabase.from('profiles').update({
                    subscription_status: subscription.status,
                    current_period_end: new Date(subscription.current_period_end * 1000).toISOString()
                }).eq('stripe_subscription_id', subscription.id);
                break;
            }
            case 'customer.subscription.deleted': {
                const subscription = session;
                await supabase.from('profiles').update({
                    subscription_status: 'canceled',
                    plan_tier: 'free'
                }).eq('stripe_subscription_id', subscription.id);
                break;
            }
        }
    } catch (error) {
        console.error('Error handling webhook:', error);
        return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
    }

    return NextResponse.json({ received: true });
}
