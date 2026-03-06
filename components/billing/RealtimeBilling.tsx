"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/Card";
import { PaymentMethodCard } from "@/components/billing/PaymentMethodCard";
import { InvoicesTable } from "@/components/billing/InvoicesTable";
import { getBillingUsage } from "@/lib/actions/agents";
import { useRouter } from "next/navigation";

interface Profile {
    id: string;
    plan_tier?: string | null;
    subscription_status?: string | null;
    stripe_card_last4?: string | null; // We might add this to profile schema later, or pass separately
}

interface UsageStats {
    agentsCount: number;
    conversationsCount: number;
    planLimit: { agents: number; conversations: number };
    isPro: boolean;
}

export default function RealtimeBilling({ initialProfile }: { initialProfile: Profile | null }) {
    const [profile, setProfile] = useState<Profile | null>(initialProfile);
    const [_usage, setUsage] = useState<UsageStats | null>(null);
    const [_usageError, setUsageError] = useState(false);
    const supabase = createClient();
    const router = useRouter();

    const fetchUsage = async () => {
        try {
            const data = await getBillingUsage();
            setUsage(data);
            setUsageError(false);
        } catch (err) {
            console.error('[RealtimeBilling] Failed to fetch billing usage:', err);
            setUsageError(true);
        }
    };

    useEffect(() => {
        // Fetch initial usage
        fetchUsage();

        if (!initialProfile) return;

        // Subscribe to profile changes
        const channel = supabase.channel('realtime_billing')
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${initialProfile.id}` }, (payload) => {
                setProfile((prev) => ({ ...prev, ...payload.new } as Profile));
                // Refetch usage on profile change (e.g. upgrade)
                fetchUsage();
            })
            .subscribe((status, err) => {
                if (status === 'CHANNEL_ERROR') {
                    console.error('[RealtimeBilling] Channel error — billing realtime unavailable', err);
                } else if (status === 'TIMED_OUT') {
                    console.error('[RealtimeBilling] Connection timed out');
                }
            });

        return () => { supabase.removeChannel(channel); };
    }, [supabase, initialProfile]);

    const planName = profile?.plan_tier === 'pro' ? 'Pro Plan' : 'Free Plan';
    const price = profile?.plan_tier === 'pro' ? '$49' : '$0';
    const isPro = profile?.plan_tier === 'pro';

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Current Plan Card */}
            {/* Current Plan Card */}
            <Card className="!border-purple-500/20 shadow-2xl shadow-purple-500/10">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <CardTitle>{planName}</CardTitle>
                            <CardDescription className="mt-2">
                                {isPro ? "Unlimited Access to Alenta AI Agents" : "Perfect for hobbyists and testing"}
                            </CardDescription>
                        </div>
                        <div className="bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs font-bold px-3 py-1.5 rounded-md">
                            {profile?.subscription_status === 'active' ? 'Active' : 'Trial'}
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="text-3xl font-bold">
                        {price}<span className="text-lg text-muted-foreground font-medium">/month</span>
                    </div>
                </CardContent>
                <CardFooter>
                    <Button
                        className="w-full sm:w-auto"
                        onClick={() => router.push('/pricing')}
                    >
                        {isPro ? "Manage Subscription" : "Upgrade Plan"}
                    </Button>
                </CardFooter>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <PaymentMethodCard isPro={isPro} className="h-full" />
                <InvoicesTable className="h-full" />
            </div>
        </div >
    );
}
