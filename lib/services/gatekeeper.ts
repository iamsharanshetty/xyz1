import { createServiceClient } from "../supabase/service";
import { getClientIp } from "../utils/ip";
import { NextRequest } from "next/server";
import { logger } from "../utils/logger";

export const TRIAL_LIMIT = 5;

export class GatekeeperService {
    private static supabase = createServiceClient();

    /**
     * Check if a request is allowed to start a trial
     */
    static async checkTrialLimit(request: NextRequest): Promise<{
        allowed: boolean;
        count: number;
        remaining: number;
        reason?: string
    }> {
        const ip = getClientIp(request);

        try {
            const { data, error } = await this.supabase
                .from('gatekeeper_trials' as any)
                .select('trial_count, blocked_until')
                .eq('ip_address', ip)
                .single();

            if (error && error.code !== 'PGRST116') { // PGRST116 is 'not found'
                logger.error("Error checking gatekeeper trials", { error, ip });
                // Fallback to allowed to not block legitimate users on DB error
                return { allowed: true, count: 0, remaining: TRIAL_LIMIT };
            }

            const trialCount = (data as any)?.trial_count || 0;
            const blockedUntil = (data as any)?.blocked_until ? new Date((data as any).blocked_until) : null;

            // Check if blocked
            if (blockedUntil && blockedUntil > new Date()) {
                return {
                    allowed: false,
                    count: trialCount,
                    remaining: 0,
                    reason: "Your access is temporarily restricted due to too many attempts."
                };
            }

            if (trialCount >= TRIAL_LIMIT) {
                return {
                    allowed: false,
                    count: trialCount,
                    remaining: 0,
                    reason: "Trial limit exceeded. Please sign up or subscribe to continue."
                };
            }

            return {
                allowed: true,
                count: trialCount,
                remaining: TRIAL_LIMIT - trialCount
            };
        } catch (err) {
            logger.error("Fatal error in gatekeeper check", { err, ip });
            return { allowed: true, count: 0, remaining: TRIAL_LIMIT };
        }
    }

    /**
     * Increment the trial count for an IP
     */
    static async incrementTrialCount(request: NextRequest): Promise<void> {
        const ip = getClientIp(request);

        try {
            // Use upsert to increment or create
            const { data: existing } = await this.supabase
                .from('gatekeeper_trials' as any)
                .select('trial_count')
                .eq('ip_address', ip)
                .single();

            const newCount = ((existing as any)?.trial_count || 0) + 1;

            const { error } = await this.supabase
                .from('gatekeeper_trials' as any)
                .upsert({
                    ip_address: ip,
                    trial_count: newCount,
                    last_trial_at: new Date().toISOString(),
                    // Optionally set blocked_until if they hit the limit now
                    ...(newCount >= TRIAL_LIMIT ? { blocked_until: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() } : {})
                }, { onConflict: 'ip_address' });

            if (error) {
                logger.error("Error incrementing trial count", { error, ip });
            } else {
                logger.info("Trial count incremented", { ip, newCount });
            }
        } catch (err) {
            logger.error("Fatal error incrementing trial count", { err, ip });
        }
    }
}
