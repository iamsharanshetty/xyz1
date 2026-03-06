/**
 * Shared Polling Service
 * Manages polling intervals with exponential backoff and Realtime integration
 */

export interface PollingOptions {
  interval: number; // Initial interval in ms
  maxInterval?: number; // Maximum interval in ms (default: 30000)
  backoffMultiplier?: number; // Multiplier for exponential backoff (default: 1.5)
  onPoll: () => Promise<void> | void;
  onError?: (error: Error) => void;
  enabled?: boolean; // Can be toggled (e.g., when Realtime is active)
}

export class PollingService {
  private intervalId: NodeJS.Timeout | null = null;
  private currentInterval: number;
  private options: Required<Omit<PollingOptions, 'onPoll' | 'onError'>> & Pick<PollingOptions, 'onPoll' | 'onError'>;
  private lastChangeTime: number = Date.now();
  private consecutiveNoChanges: number = 0;
  private isPolling: boolean = false;

  constructor(options: PollingOptions) {
    this.options = {
      interval: options.interval,
      maxInterval: options.maxInterval ?? 30000,
      backoffMultiplier: options.backoffMultiplier ?? 1.5,
      enabled: options.enabled ?? true,
      onPoll: options.onPoll,
      onError: options.onError,
    };
    this.currentInterval = this.options.interval;
  }

  /**
   * Start polling
   */
  start(): void {
    if (this.isPolling || !this.options.enabled) return;

    this.isPolling = true;
    this.currentInterval = this.options.interval;
    this.consecutiveNoChanges = 0;
    this.lastChangeTime = Date.now();

    // Initial poll
    this.poll();

    // Set up interval
    this.intervalId = setInterval(() => {
      this.poll();
    }, this.currentInterval);
  }

  /**
   * Stop polling
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isPolling = false;
  }

  /**
   * Enable/disable polling (e.g., when Realtime is active)
   */
  setEnabled(enabled: boolean): void {
    this.options.enabled = enabled;
    if (!enabled && this.isPolling) {
      this.stop();
    } else if (enabled && !this.isPolling) {
      this.start();
    }
  }

  /**
   * Reset polling interval (call when data changes)
   */
  resetInterval(): void {
    const timeSinceLastChange = Date.now() - this.lastChangeTime;
    
    // If data changed recently, reset to initial interval
    if (timeSinceLastChange < this.currentInterval * 2) {
      this.currentInterval = this.options.interval;
      this.consecutiveNoChanges = 0;
      this.lastChangeTime = Date.now();
      
      // Restart with new interval
      if (this.isPolling) {
        this.stop();
        this.start();
      }
    }
  }

  /**
   * Mark that data has changed (resets backoff)
   */
  markChange(): void {
    this.lastChangeTime = Date.now();
    this.consecutiveNoChanges = 0;
    this.resetInterval();
  }

  /**
   * Execute poll with exponential backoff
   */
  private async poll(): Promise<void> {
    if (!this.options.enabled) {
      this.stop();
      return;
    }

    try {
      await this.options.onPoll();
      
      // Check if we should increase interval (exponential backoff)
      const timeSinceLastChange = Date.now() - this.lastChangeTime;
      if (timeSinceLastChange > this.currentInterval * 3) {
        // No changes for a while, increase interval
        this.consecutiveNoChanges++;
        const newInterval = Math.min(
          this.options.interval * Math.pow(this.options.backoffMultiplier, this.consecutiveNoChanges),
          this.options.maxInterval
        );
        
        if (newInterval !== this.currentInterval) {
          this.currentInterval = newInterval;
          // Restart with new interval
          this.stop();
          this.start();
        }
      }
    } catch (error) {
      if (this.options.onError) {
        this.options.onError(error instanceof Error ? error : new Error(String(error)));
      } else {
        console.error('Polling error:', error);
      }
    }
  }

  /**
   * Cleanup
   */
  destroy(): void {
    this.stop();
  }
}

/**
 * Shared polling instances cache
 */
const pollingInstances = new Map<string, PollingService>();

/**
 * Get or create a shared polling service instance
 */
export function getSharedPollingService(
  key: string,
  options: PollingOptions
): PollingService {
  if (pollingInstances.has(key)) {
    const existing = pollingInstances.get(key)!;
    // Update options if needed
    if (options.enabled !== undefined) {
      existing.setEnabled(options.enabled);
    }
    return existing;
  }

  const service = new PollingService(options);
  pollingInstances.set(key, service);
  return service;
}

/**
 * Remove a shared polling service instance
 */
export function removeSharedPollingService(key: string): void {
  const service = pollingInstances.get(key);
  if (service) {
    service.destroy();
    pollingInstances.delete(key);
  }
}

/**
 * Cleanup all polling services (useful for testing)
 */
export function cleanupAllPollingServices(): void {
  pollingInstances.forEach((service) => service.destroy());
  pollingInstances.clear();
}
