/**
 * Hook to manage Supabase Realtime subscription with status tracking
 */

import { useEffect, useState, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { RealtimeChannel } from '@supabase/supabase-js';

export type RealtimeStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED' | 'PENDING';

export interface UseRealtimeSubscriptionOptions {
  channelName: string;
  table: string;
  filter?: string;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  onUpdate?: (payload: any) => void;
  enabled?: boolean;
}

export function useRealtimeSubscription({ channelName, table, filter, event = 'UPDATE', onUpdate, enabled }: UseRealtimeSubscriptionOptions) {
  const [status, setStatus] = useState<RealtimeStatus>('PENDING');
  const [isActive, setIsActive] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    if (enabled === false) {
      setStatus('CLOSED');
      setIsActive(false);
      return;
    }

    const supabase = createClient();
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes' as any,
        {
          event: event,
          schema: 'public',
          table: table,
          filter: filter,
        },
        (payload: any) => {
          if (onUpdate) {
            onUpdate(payload);
          }
        }
      )
      .subscribe((subscriptionStatus, err) => {
        if (err) {
          console.error(`[Realtime ${channelName}] Error:`, err);
          setStatus('CHANNEL_ERROR');
          setIsActive(false);
          return;
        }

        setStatus(subscriptionStatus);
        setIsActive(subscriptionStatus === 'SUBSCRIBED');

        if (subscriptionStatus === 'SUBSCRIBED') {
          console.log(`✅ [Realtime ${channelName}] Successfully subscribed`);
        } else if (subscriptionStatus === 'CHANNEL_ERROR') {
          console.error(`❌ [Realtime ${channelName}] Channel error`);
        } else if (subscriptionStatus === 'TIMED_OUT') {
          console.error(`❌ [Realtime ${channelName}] Connection timed out`);
        } else if (subscriptionStatus === 'CLOSED') {
          console.warn(`⚠️ [Realtime ${channelName}] Channel closed`);
        }
      });

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      setStatus('CLOSED');
      setIsActive(false);
    };
  }, [
    channelName,
    table,
    filter,
    event,
    enabled,
    // Note: onUpdate is intentionally not in deps to avoid re-subscribing
    // If you need to update the callback, use a ref
  ]);

  return {
    status,
    isActive,
    channel: channelRef.current,
  };
}
