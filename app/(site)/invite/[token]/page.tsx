import { getInvitation, acceptInvitation } from "@/lib/actions/organization";
import { Button } from "@/components/ui/Button";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CheckCircle2, ArrowRight, AlertCircle } from "lucide-react";
import Link from "next/link";

interface InvitePageProps {
    params: Promise<{
        token: string;
    }>;
}

export default async function InvitePage({ params }: InvitePageProps) {
    const { token } = await params;

    // Fetch invitation details
    const invitation = await getInvitation(token);

    // If invalid, show error state
    if (!invitation) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-950 p-4">
                <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-8 text-center">
                    <div className="h-16 w-16 bg-red-50 dark:bg-red-900/20 rounded-full flex items-center justify-center mx-auto mb-4">
                        <AlertCircle className="w-8 h-8 text-red-500" />
                    </div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Invalid Invitation</h1>
                    <p className="text-slate-600 dark:text-slate-400 mb-6">
                        This invitation link is invalid, expired, or has already been used. Please ask the administrator to send a new one.
                    </p>
                    <Link href="/dashboard">
                        <Button className="w-full">Return to Dashboard</Button>
                    </Link>
                </div>
            </div>
        );
    }

    // Check if user is logged in
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    // Server Action within component to handle form submission
    async function handleAccept() {
        "use server";
        const result = await acceptInvitation(token);

        if (result.success) {
            redirect("/dashboard/team");
        } else {
            // In a real app, we'd handle error UI better (e.g. toast via client component)
            // For now, redirect with error param
            redirect(`/invite/${token}?error=${encodeURIComponent(result.error || "Unknown error")}`);
        }
    }

    return (
        <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-950 p-4">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                {/* Header Pattern */}
                <div className="h-32 bg-gradient-to-br from-primary to-purple-600 relative overflow-hidden">
                    <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-100 contrast-150"></div>
                </div>

                <div className="p-8 relative">
                    <div className="absolute -top-10 left-1/2 -translate-x-1/2 h-20 w-20 bg-white dark:bg-slate-900 rounded-2xl shadow-lg flex items-center justify-center border-4 border-white dark:border-slate-800">
                        <span className="text-3xl font-bold text-primary">
                            {invitation.organization.name.charAt(0).toUpperCase()}
                        </span>
                    </div>

                    <div className="mt-10 text-center space-y-2">
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Join {invitation.organization.name}</h1>
                        <p className="text-slate-600 dark:text-slate-400 text-sm">
                            <span className="font-medium text-slate-900 dark:text-slate-200">{invitation.inviter.full_name}</span> ({invitation.inviter.email}) has invited you to join their team.
                        </p>
                    </div>

                    <div className="mt-8 space-y-4">
                        {user ? (
                            <form action={handleAccept}>
                                <div className="space-y-4">
                                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700 text-sm text-center">
                                        You are logged in as <span className="font-semibold text-slate-900 dark:text-white">{user.email}</span>
                                    </div>
                                    <Button className="w-full h-11 bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/20" type="submit">
                                        Accept Invitation
                                    </Button>
                                    <p className="text-xs text-center text-slate-500">
                                        Not you? <Link href="/sign-out" className="text-primary hover:underline">Sign out</Link>
                                    </p>
                                </div>
                            </form>
                        ) : (
                            <div className="space-y-3">
                                <Link href={`/login?next=/invite/${token}`}>
                                    <Button className="w-full h-11" variant="outline">
                                        Log in to Accept
                                    </Button>
                                </Link>
                                <Link href={`/login?next=/invite/${token}&view=sign_up`}>
                                    <Button className="w-full h-11 bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                                        Create Account to Accept <ArrowRight className="w-4 h-4 ml-2" />
                                    </Button>
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
