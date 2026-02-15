
import { getProfile } from "@/lib/actions/agents";
import RealtimeBilling from "@/components/billing/RealtimeBilling";
import { createClient } from "@/lib/supabase/server";

export const dynamic = 'force-dynamic';

export default async function BillingPage() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    // Fetch profile using pre-fetched user ID
    const profile = await getProfile(user?.id);

    return (
        <div className="space-y-8 pt-2 pb-10 animate-in fade-in duration-500">
            <div className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Billing & Plans</h1>
                <p className="text-muted-foreground">Manage your subscription, payment methods, and view invoices.</p>
            </div>

            <RealtimeBilling initialProfile={profile} />
        </div>
    );
}
