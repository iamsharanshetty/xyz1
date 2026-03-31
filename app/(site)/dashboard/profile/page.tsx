"use client";

import { useEffect, useState } from "react";
import { ProfileInfoSection } from "@/components/profile/ProfileInfoSection";
import { DeleteAccountCard } from "@/components/settings/DeleteAccountCard";
import { createClient } from "@/lib/supabase/client";
import { Loader2 } from "lucide-react";

export default function ProfilePage() {
    const [profile, setProfile] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const supabase = createClient();

    useEffect(() => {
        const fetchProfile = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const { data } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', user.id)
                    .single();
                setProfile(data);
            }
            setLoading(false);
        };
        fetchProfile();
    }, [supabase]);

    if (loading) {
        return (
            <div className="flex h-[80vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="space-y-8 pt-2 pb-10 animate-in fade-in duration-500 max-w-4xl">
            <div className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Profile Settings</h1>
                <p className="text-muted-foreground">Manage your personal account information and security.</p>
            </div>

            <div className="bg-card rounded-[28px] border border-border/50 shadow-sm p-10">
                <ProfileInfoSection initialData={profile} />

                <div className="h-px bg-border/50 my-10" />

                <DeleteAccountCard />
            </div>
        </div>
    );
}


