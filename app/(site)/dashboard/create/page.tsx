"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowRight, Bot, Check, Loader2, Sparkles } from "lucide-react";
import { showError, showInfo } from "@/lib/utils/notifications";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/RadioGroup";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import { QuantumPulseLoader } from "@/components/ui/quantum-pulse-loade";
import { validateUrl } from "@/lib/validation";
import { AGENT_ROLES, AgentRole, SUGGESTED_FUNCTIONS } from "@/types/agent";
import { useRealtimeSubscription } from "@/lib/hooks/useRealtimeSubscription";
import { getSharedPollingService, removeSharedPollingService } from "@/lib/services/pollingService";
import { useSidebar } from "@/components/dashboard/SidebarProvider";
import { checkAgentCreationStatus } from "@/lib/actions/agents";
import Link from "next/link";
import { Info } from "lucide-react";

const PROGRESS_STEPS = [
  "Accessing website content...",
  "Parsing HTML structure...",
  "Learning meaningful content...",
  "Generating embeddings...",
  "Storing in knowledge base...",
];

function CreateAgentPageContent() {
  const searchParams = useSearchParams();
  const _router = useRouter();
  const urlFromParam = searchParams.get("url");

  const [step, setStep] = React.useState<"input" | "generating" | "settings">(
    "input"
  );
  const [url, setUrl] = React.useState(urlFromParam || "");
  const [selectedRole, setSelectedRole] = React.useState<AgentRole>(
    AGENT_ROLES[0].id
  );
  const [progressIndex, setProgressIndex] = React.useState(0);
  const [realProgress, setRealProgress] = React.useState(0); // Real backend progress percentage
  const [pagesProcessed, setPagesProcessed] = React.useState(0);
  const [pagesScraped, setPagesScraped] = React.useState(0);
  // error state removed in favor of toasts
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSkipping, setIsSkipping] = React.useState(false); // New state for skip button
  const [isRedirecting, setIsRedirecting] = React.useState(false);
  const [analysisResult, setAnalysisResult] = React.useState<any>(null);
  const [currentJobId, setCurrentJobId] = React.useState<string | null>(null);
  const [creationStatus, setCreationStatus] = React.useState<{
    allowed: boolean;
    currentCount: number;
    maxAgents: number;
    planTier: string;
  } | null>(null);
  const [isCheckingLimit, setIsCheckingLimit] = React.useState(true);
  
  const { setIsHidden } = useSidebar();

  // Hide sidebar during generating step
  React.useEffect(() => {
    if (step === "generating") {
      setIsHidden(true);
    } else {
      setIsHidden(false);
    }
  }, [step, setIsHidden]);

  // Clean up on unmount
  React.useEffect(() => {
    return () => setIsHidden(false);
  }, [setIsHidden]);
  // Note: pollingIntervalRef removed - using PollingService now

  // Check agent limit on mount
  React.useEffect(() => {
    async function checkLimit() {
      setIsCheckingLimit(true);
      try {
        const status = await checkAgentCreationStatus();
        setCreationStatus(status);
        
        // If limit reached, show error toast early
        if (!status.allowed) {
          showError(`Plan limit reached: ${status.currentCount}/${status.maxAgents} agents.`, {
            description: "Please upgrade your plan to create more agents."
          });
        }
      } catch (error) {
        console.error("Failed to check limit:", error);
      } finally {
        setIsCheckingLimit(false);
      }
    }
    checkLimit();
  }, []);

  // Auto-start if URL is provided
  React.useEffect(() => {
    let timeout: NodeJS.Timeout | null = null;
    if (urlFromParam && !isLoading && step === "input" && !isCheckingLimit && creationStatus?.allowed) {
      // Immediately start to avoid any visible delay for the user
      timeout = setTimeout(() => {
        handleStart();
      }, 0);
    }
    return () => {
      if (timeout) clearTimeout(timeout);
    };
  }, [urlFromParam]);

  // ✅ Supabase Realtime Subscription with status tracking
  const { isActive: isRealtimeActive } = useRealtimeSubscription({
    channelName: `job-${currentJobId}`,
    table: 'scraping_progress',
    filter: currentJobId ? `job_id=eq.${currentJobId}` : undefined,
    event: 'UPDATE',
    enabled: !!currentJobId,
    onUpdate: (payload) => {
      const newData = payload.new as any;
      console.log("Realtime Update:", newData);

      if (newData.total_pages > 0) {
        // Calculate progress based on scraping + processing
        // Logic: 50% for scraping, 50% for processing
        const scrapingProgress = Math.min((newData.pages_scraped / newData.total_pages) * 50, 50);

        let processingProgress = 0;
        // Processing depends on what's actually been scraped so far
        const totalToProcess = newData.pages_scraped || newData.total_pages;
        if (totalToProcess > 0) {
          processingProgress = Math.min((newData.pages_processed / totalToProcess) * 50, 50);
        }

        const totalProgress = Math.round(scrapingProgress + processingProgress);

        // Monotonic updates to prevent progress "flicker"
        setRealProgress((prev) => Math.max(prev, totalProgress));
        setPagesScraped((prev) => Math.max(prev, newData.pages_scraped || 0));
        setPagesProcessed((prev) => Math.max(prev, newData.pages_processed || 0));

        // Map progress to steps (0-4)
        const stepIndex = Math.floor((totalProgress / 100) * PROGRESS_STEPS.length);
        setProgressIndex((prev) => Math.max(prev, Math.min(stepIndex, PROGRESS_STEPS.length - 1)));

        if (newData.status === 'completed' || (newData.status === 'running' && newData.pages_processed > 0 && newData.pages_processed >= newData.pages_scraped)) {
          setRealProgress(100);
          setProgressIndex(PROGRESS_STEPS.length - 1);
          setIsLoading(false);
          setStep("settings");
          setAnalysisResult({
            success: true,
            pages: newData.pages_processed
          });
        } else if (newData.status === 'failed') {
          showError(newData.error_message || "Job failed");
          setIsLoading(false);
          setStep("input");
        }
      }
    },
  });

  // Note: Polling cleanup is now handled by the polling service effect


  /**
   * Poll job status from Trigger.dev with optimized polling service
   */
  React.useEffect(() => {
    if (!currentJobId) return;

    let lastProgress = -1;
    let lastPagesProcessed = -1;
    let lastPagesScraped = -1;

    const pollingService = getSharedPollingService(
      `job-status-${currentJobId}`,
      {
        interval: 3000, // Start with 3 seconds
        maxInterval: 30000, // Max 30 seconds
        backoffMultiplier: 1.5, // Exponential backoff
        enabled: !isRealtimeActive, // Disable polling when Realtime is active
        onPoll: async () => {
          try {
            const response = await fetch(`/api/v2/jobs/${currentJobId}`);
            const result = await response.json();

            console.log("Job status response:", result);
            if (!response.ok) {
              throw new Error(
                result.error?.message ||
                `Failed to check job status: ${response.status}`
              );
            }

            if (result.success) {
              const { status, progress, result: jobResult } = result.data;

              // Check if data changed
              const progressChanged = progress !== undefined && progress !== lastProgress;
              const pagesChanged =
                (jobResult?.pagesProcessed !== undefined && jobResult.pagesProcessed !== lastPagesProcessed) ||
                (result.data.pagesProcessed !== undefined && result.data.pagesProcessed !== lastPagesProcessed) ||
                (jobResult?.pagesScraped !== undefined && jobResult.pagesScraped !== lastPagesScraped) ||
                (result.data.pagesScraped !== undefined && result.data.pagesScraped !== lastPagesScraped);

              if (progressChanged || pagesChanged) {
                pollingService.markChange(); // Reset backoff on change
                lastProgress = progress;
                if (jobResult?.pagesProcessed !== undefined) lastPagesProcessed = jobResult.pagesProcessed;
                else if (result.data.pagesProcessed !== undefined) lastPagesProcessed = result.data.pagesProcessed;
                if (jobResult?.pagesScraped !== undefined) lastPagesScraped = jobResult.pagesScraped;
                else if (result.data.pagesScraped !== undefined) lastPagesScraped = result.data.pagesScraped;
              }

              // Update progress indicator based on job progress
              if (progress !== undefined) {
                setRealProgress(Math.round(progress));

                if (jobResult && jobResult.pagesProcessed !== undefined) {
                  setPagesProcessed(jobResult.pagesProcessed);
                } else if (result.data.pagesProcessed !== undefined) {
                  setPagesProcessed(result.data.pagesProcessed);
                }

                if (jobResult && jobResult.pagesScraped !== undefined) {
                  setPagesScraped(jobResult.pagesScraped);
                } else if (result.data.pagesScraped !== undefined) {
                  setPagesScraped(result.data.pagesScraped);
                }

                const stepIndex = Math.floor(
                  (progress / 100) * PROGRESS_STEPS.length
                );
                setProgressIndex(Math.min(stepIndex, PROGRESS_STEPS.length - 1));
              } else if (status === "running") {
                // Fallback: slowly increment progress if no specific progress reported
                setProgressIndex((prev) => {
                  const next = prev + 1;
                  return next < PROGRESS_STEPS.length - 1 ? next : prev;
                });
              }

              if (status === "completed" || (status === "running" && pagesProcessed > 0 && pagesProcessed >= pagesScraped)) {
                // ✅ Job finished successfully
                pollingService.stop();
                setProgressIndex(PROGRESS_STEPS.length - 1);
                await new Promise((resolve) => setTimeout(resolve, 1000));
                setAnalysisResult(result.data.result || { success: true, pages: pagesProcessed });
                setStep("settings");
                setIsLoading(false);
              } else if (status === "failed") {
                pollingService.stop();
                throw new Error(
                  result.data.error?.message || "Job processing failed"
                );
              } else if (status === "canceled") {
                pollingService.stop();
                setIsLoading(false);
                setStep("input");
                showInfo("Job was canceled", {
                  description: "The agent creation process has been stopped.",
                });
              }
            } else {
              throw new Error(result.error?.message || "Failed to get job status");
            }
          } catch (error) {
            pollingService.stop();
            const errorMessage =
              error instanceof Error ? error.message : "Failed to check job status";
            if (errorMessage !== "Job was canceled") {
              showError(errorMessage);
            }
            setIsLoading(false);
            setStep("input");
          }
        },
        onError: (error) => {
          console.error("Polling error:", error);
        },
      }
    );

    // Update enabled state when Realtime status changes
    pollingService.setEnabled(!isRealtimeActive);

    // Start polling if Realtime is not active
    if (!isRealtimeActive) {
      pollingService.start();
    }

    return () => {
      pollingService.destroy();
      removeSharedPollingService(`job-status-${currentJobId}`);
    };
  }, [currentJobId, isRealtimeActive]);

  /**
   * Handle form submission - trigger background job
   */
  const handleStart = async () => {
    const validationError = validateUrl(url);
    if (validationError) {
      showError(validationError);
      return;
    }

    // Re-check limit just before starting
    const status = await checkAgentCreationStatus();
    if (!status.allowed) {
      showError(`Plan limit reached: ${status.currentCount}/${status.maxAgents} agents.`, {
        description: "Please upgrade your plan to create more agents."
      });
      setCreationStatus(status);
      return;
    }

    // setError(""); -> removed
    setIsLoading(true);

    try {
      console.log("Starting analysis for URL:", url);

      // Move to generating step BEFORE API call
      // ✅ Reset all progress states to avoid showing stale data from previous run
      setStep("generating");
      setProgressIndex(0);
      setRealProgress(0);
      setPagesScraped(0);
      setPagesProcessed(0);
      setAnalysisResult(null);

      // ✅ ONLY call the V2 API - NOT /api/analyze
      console.log("Calling /api/v2/ingest...");
      const response = await fetch("/api/v2/ingest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url: url,
          useBrowser: false,   // Start fast with HTTP scraper; job auto-falls back to browser if needed
          forceRefresh: true,
          maxPages: 50,         // Server enforces per-plan caps (10 free / 50 dev / 100 paid)
        }),
      });

      const result = await response.json();
      console.log("API Response:", result);

      if (!response.ok) {
        const errorMessage =
          result.error?.message ||
          result.message ||
          `Server error: ${response.status}`;
        throw new Error(errorMessage);
      }

      if (!result.success) {
        throw new Error(
          result.error?.message || result.message || "Job creation failed"
        );
      }

      // Set job ID - polling will start automatically via useEffect
      const jobId = result.data.jobId;
      console.log("Job created with ID:", jobId);
      setCurrentJobId(jobId);
    } catch (err) {
      console.error("Analysis error:", err);
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Failed to analyze website. Please try again.";
      showError(errorMessage);
      setIsLoading(false);
      setStep("input");
    }
  };

  /**
   * Cancel ongoing job
   */
  const handleCancelJob = async () => {
    if (!currentJobId) return;

    try {
      console.log("Canceling job:", currentJobId);

      const response = await fetch(`/api/v2/jobs/${currentJobId}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (result.success) {
        console.log("Job canceled successfully");
        showInfo("Job was canceled", {
          description: "The agent creation process has been stopped.",
        });
      }
    } catch (error) {
      console.error("Error canceling job:", error);
      showError("Failed to cancel job");
    } finally {
      // Stop polling (handled by polling service cleanup)
      removeSharedPollingService(`job-status-${currentJobId}`);

      // Reset state for new attempt
      setIsLoading(false);
      setStep("input");
      setProgressIndex(0);
      setRealProgress(0);
      setPagesScraped(0);
      setPagesProcessed(0);
      setAnalysisResult(null);
      setCurrentJobId(null);
    }
  };

  const [customPersona, setCustomPersona] = React.useState({
    roleName: "",
    tone: "professional",
    keyTopics: "",
    specialInstructions: "",
  });

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-4rem)] animate-in fade-in duration-500 py-4">

      {/* Step 1: Input */}
      {step === "input" && (
        <div className="w-full max-w-6xl space-y-10 text-center">
          <div className="space-y-4">
            <h1 className="text-5xl font-bold tracking-tight sm:text-6xl text-foreground">
              Create New Agent
            </h1>
            <p className="text-lg text-muted-foreground max-w-xl mx-auto leading-relaxed">
              Enter your website URL. We'll crawl it and generate a custom trained AI agent in minutes.
            </p>
          </div>

          <Card className="border border-border/60 shadow-xl bg-card/95 backdrop-blur-xl overflow-hidden">
            <CardContent className="p-10 space-y-8">

              {/* Limit reached warning */}
              {!isCheckingLimit && creationStatus && !creationStatus.allowed && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-6 flex flex-col sm:flex-row items-center gap-4 text-left animate-in fade-in slide-in-from-top-4 duration-500">
                  <div className="w-12 h-12 rounded-full bg-red-500/20 flex items-center justify-center shrink-0">
                    <Info className="w-6 h-6 text-red-600" />
                  </div>
                  <div className="flex-1 space-y-1">
                    <p className="font-bold text-red-900">Limit Reached</p>
                    <p className="text-sm text-red-700/80 leading-relaxed">
                      You've used {creationStatus.currentCount} of your {creationStatus.maxAgents} agents included in the <span className="font-bold uppercase">{creationStatus.planTier}</span> plan.
                    </p>
                  </div>
                  <Button asChild className="shrink-0 bg-red-600 hover:bg-red-700 text-white border-0">
                    <Link href="/dashboard/billing">
                      Upgrade Now
                    </Link>
                  </Button>
                </div>
              )}

              {/* Website URL */}
              <div className="space-y-3 text-left">
                <label htmlFor="website-url" className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  Website URL
                </label>
                <div className="relative group">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors">
                    <ArrowRight className="h-5 w-5 rotate-[-45deg]" />
                  </div>
                  <Input
                    id="website-url"
                    placeholder="https://example.com"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    className="h-14 pl-12 text-base bg-background border-border focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:ring-offset-0 focus:border-primary rounded-xl transition-all placeholder:text-muted-foreground shadow-sm"
                    disabled={isLoading}
                    autoFocus
                  />
                </div>
                <p className="text-xs text-muted-foreground">We'll crawl and index up to 100 pages from this domain.</p>
              </div>

              {/* Agent Personality */}
              <div className="space-y-4 text-left">
                <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  Agent Personality
                </label>
                <RadioGroup
                  value={selectedRole}
                  onValueChange={(value) => setSelectedRole(value as AgentRole)}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-4"
                  disabled={isLoading}
                >
                  {AGENT_ROLES.map((role) => {
                    const icons: Record<string, React.ReactNode> = {
                      sales: <Sparkles className="w-5 h-5" />,
                      support: <Bot className="w-5 h-5" />,
                      custom: <Sparkles className="w-5 h-5" />,
                    };
                    return (
                      <label
                        key={role.id}
                        htmlFor={role.id}
                        className={cn(
                          "relative flex flex-col gap-3 rounded-2xl border-2 p-5 cursor-pointer transition-all duration-300 hover:scale-[1.02] select-none group",
                          selectedRole === role.id
                            ? "border-primary bg-primary/5 shadow-lg shadow-primary/10"
                            : "border-border bg-background hover:border-primary/30 hover:bg-accent/50"
                        )}
                      >
                        <RadioGroupItem value={role.id} id={role.id} className="sr-only" />
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div className={cn(
                              "w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300",
                              selectedRole === role.id
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"
                            )}>
                              {icons[role.id]}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-base text-foreground leading-tight">{role.label}</p>
                            </div>
                          </div>
                          {selectedRole === role.id && (
                            <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center shrink-0 shadow-md">
                              <Check className="w-4 h-4 text-white" />
                            </div>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{role.description}</p>
                      </label>
                    );
                  })}
                </RadioGroup>

                {/* Custom Persona Expansion Panel */}
                {selectedRole === "custom" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="mt-4 rounded-2xl border-2 border-primary/20 bg-primary/5 p-6 space-y-5">
                      <div className="flex items-center gap-2.5 mb-2">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                          <Sparkles className="w-4 h-4 text-primary" />
                        </div>
                        <p className="text-sm font-semibold text-foreground">Configure your custom persona</p>
                      </div>

                      {/* Role / Job Title */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-foreground">What role should this agent play?</label>
                        <Input
                          placeholder="e.g. Real Estate Advisor, Fitness Coach, Legal Assistant..."
                          value={customPersona.roleName}
                          onChange={(e) => setCustomPersona(p => ({ ...p, roleName: e.target.value }))}
                          className="h-11 text-sm bg-background border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-lg"
                        />
                      </div>

                      {/* Tone */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-foreground">Preferred communication tone</label>
                        <div className="flex flex-wrap gap-2">
                          {["Professional", "Friendly", "Casual", "Formal", "Empathetic", "Concise"].map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setCustomPersona(p => ({ ...p, tone: t.toLowerCase() }))}
                              className={cn(
                                "px-4 py-2 rounded-lg text-sm font-medium border transition-all",
                                customPersona.tone === t.toLowerCase()
                                  ? "bg-primary/15 text-primary border-primary/40 shadow-sm"
                                  : "bg-background border-border text-muted-foreground hover:border-primary/30 hover:text-foreground"
                              )}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Key Topics */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-foreground">Key topics this agent should specialise in</label>
                        <Input
                          placeholder="e.g. property listings, mortgage advice, market trends..."
                          value={customPersona.keyTopics}
                          onChange={(e) => setCustomPersona(p => ({ ...p, keyTopics: e.target.value }))}
                          className="h-11 text-sm bg-background border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-lg"
                        />
                      </div>

                      {/* Special Instructions */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-foreground">Any special instructions or rules? <span className="opacity-60">(optional)</span></label>
                        <textarea
                          rows={3}
                          placeholder="e.g. Always recommend booking a consultation. Never discuss competitor products..."
                          value={customPersona.specialInstructions}
                          onChange={(e) => setCustomPersona(p => ({ ...p, specialInstructions: e.target.value }))}
                          className="w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 resize-none transition-colors"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>

              <Button
                className="w-full h-14 text-base font-semibold shadow-lg shadow-primary/20 rounded-xl bg-gradient-to-r from-primary via-primary to-purple-600 hover:from-primary/90 hover:via-primary/90 hover:to-purple-700 text-white transition-all duration-300 hover:scale-[1.01] hover:shadow-xl hover:shadow-primary/30 mt-4 flex items-center justify-center gap-2 group disabled:opacity-50 disabled:grayscale"
                onClick={handleStart}
                disabled={isLoading || isCheckingLimit || !!(creationStatus && !creationStatus.allowed)}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" /> Starting...
                  </>
                ) : isCheckingLimit ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" /> Verifying Plan...
                  </>
                ) : (
                  <>
                    Generate Agent
                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Step 2: Generating */}
      {step === "generating" && (
        <div className="w-full max-w-7xl px-4 animate-in fade-in zoom-in duration-500">
          <div className="grid lg:grid-cols-2 gap-12 items-start">
            {/* Left: Progress Card */}
            <div className="w-full space-y-4">
              <Card className="border-0 bg-card/50 backdrop-blur-xl shadow-2xl p-6 relative overflow-hidden">
                {/* Visual background glow */}
                <div className="absolute -top-24 -right-24 w-64 h-64 bg-primary/10 blur-[100px] rounded-full" />
                <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-purple-500/10 blur-[100px] rounded-full" />

                <CardHeader className="text-center space-y-2 pb-4 relative z-10">
                  <CardTitle className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-500 to-violet-600">
                    Building Your AI Agent
                  </CardTitle>
                  <CardDescription className="text-sm">
                    {currentJobId ? (
                      <>Scanning <span className="text-blue-500 font-semibold">{url}</span></>
                    ) : (
                      <span className="flex items-center justify-center gap-2">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Connecting to server...
                      </span>
                    )}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-6 relative z-10">
                  {/* Large Progress Display */}
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <div className="relative">
                      <div className="absolute inset-0 bg-blue-500/20 blur-[40px] rounded-full animate-pulse" />
                      <motion.div
                        key={realProgress}
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="relative text-6xl font-black tracking-tighter text-foreground"
                      >
                        {realProgress}<span className="text-2xl font-bold text-muted-foreground ml-1">%</span>
                      </motion.div>
                    </div>
                    <div className="flex items-center justify-center pt-2">
                      <QuantumPulseLoader />
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-3">
                    <div className="h-2 w-full bg-secondary/50 rounded-full overflow-hidden border border-border/50">
                      <motion.div
                        className="h-full bg-gradient-to-r from-blue-600 to-violet-600 relative"
                        initial={{ width: 0 }}
                        animate={{ width: `${realProgress}%` }}
                        transition={{ duration: 0.5, ease: "easeOut" }}
                      >
                        <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(255,255,255,0.2)_25%,transparent_25%,transparent_50%,rgba(255,255,255,0.2)_50%,rgba(255,255,255,0.2)_75%,transparent_75%,transparent)] bg-[length:2rem_2rem] animate-[shimmer_2s_linear_infinite]" />
                      </motion.div>
                    </div>

                    <div className="flex justify-between items-center text-xs font-semibold uppercase tracking-wider text-muted-foreground/60 px-1">
                      <div className="flex items-center gap-1.5">
                        <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                        {pagesScraped} Pages Found
                      </div>
                      <div className="flex items-center gap-1.5">
                        {pagesProcessed} Indexed
                        <div className="w-1.5 h-1.5 rounded-full bg-violet-600" />
                      </div>
                    </div>
                  </div>

                  {/* Progress Steps */}
                  <div className="space-y-3 pt-2">
                    {PROGRESS_STEPS.map((text, index) => (
                      <div key={index} className={cn("flex items-center gap-4 text-sm transition-all duration-500",
                        index === progressIndex ? "opacity-100 translate-x-1" :
                          index < progressIndex ? "opacity-100" : "opacity-30"
                      )}>
                        <div className="relative">
                          {index === progressIndex && (
                            <>
                              <div className="absolute inset-0 rounded-full bg-blue-500/20 animate-ping" />
                              <div className="absolute inset-0 rounded-full bg-blue-500/10 animate-pulse scale-150" />
                            </>
                          )}
                          <div className={cn("relative w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border-2 transition-colors duration-500",
                            index < progressIndex ? "bg-green-500 border-green-500 text-white shadow-[0_0_10px_rgba(34,197,94,0.3)]" :
                              index === progressIndex ? "bg-blue-600 border-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.4)]" : "border-border text-muted-foreground"
                          )}>
                            {index < progressIndex ? <Check className="w-3 h-3" strokeWidth={3} /> : index + 1}
                          </div>
                        </div>
                        <span className={cn("font-medium transition-colors duration-500",
                          index === progressIndex ? "text-foreground" :
                            index < progressIndex ? "text-muted-foreground/80" : "text-muted-foreground"
                        )}>
                          {text}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col gap-2 pt-2">
                    {(pagesProcessed >= 3 || (pagesScraped >= 3 && pagesProcessed >= 1)) && (
                      <Button
                        onClick={async () => {
                          setIsSkipping(true);
                          try {
                            const { createAgent } = await import("@/lib/actions/agents");
                            const res = await createAgent({
                              name: url.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '').split('.')[0].charAt(0).toUpperCase() + url.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '').split('.')[0].slice(1),
                              websiteUrl: url,
                              role: selectedRole,
                              settings: {
                                tone: selectedRole === 'custom' ? customPersona.tone : 'helpful',
                                ...(selectedRole === 'custom' && customPersona.roleName && { persona: `You are a ${customPersona.roleName}${customPersona.keyTopics ? ` specialising in ${customPersona.keyTopics}` : ''}.${customPersona.specialInstructions ? ' ' + customPersona.specialInstructions : ''}` }),
                                ...(selectedRole === 'custom' && customPersona.specialInstructions && { customInstructions: customPersona.specialInstructions }),
                              },
                            });

                            if (res.success && res.agentId) {
                              window.location.href = `/dashboard/agent/${res.agentId}?jobId=${currentJobId}`;
                            } else {
                              showError(res.error || "Failed to create agent");
                              setIsSkipping(false);
                            }
                          } catch (e) {
                            console.error("Failed to proceed:", e);
                            setIsSkipping(false);
                            showError("Failed to proceed with creation");
                          }
                        }}
                        className="w-full h-10 bg-white/10 hover:bg-white/20 text-foreground border border-white/20 backdrop-blur-md rounded-xl text-sm font-bold group"
                        variant="outline"
                        disabled={isSkipping}
                      >
                        {isSkipping ? (
                          <>
                            <Loader2 className="w-3 h-3 mr-2 animate-spin" />
                            Configuring Agent...
                          </>
                        ) : (
                          <>
                            Continue to Configuration →
                          </>
                        )}
                      </Button>
                    )}

                    <Button
                      variant="ghost"
                      className="w-full text-muted-foreground hover:text-red-500 transition-colors py-2 h-auto text-xs font-semibold"
                      onClick={handleCancelJob}
                      disabled={!currentJobId}
                    >
                      Cancel Process
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right: Scraping Simulation */}
            <div className="w-full sticky top-8">
              <ScrapingSimulation url={url} progress={realProgress} pagesScraped={pagesScraped} />
            </div>
          </div>

          <style jsx global>{`
            @keyframes shimmer {
              0% { background-position: 0 0; }
              100% { background-position: 2rem 0; }
            }
          `}</style>
        </div>
      )}

      {/* Step 3: Settings/Success */}
      {step === "settings" && analysisResult && (
        <div className="w-full max-w-4xl space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-bold">Agent Ready!</h2>
            <p className="text-muted-foreground">We've successfully trained your agent on {url}</p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <Card className="border-purple-500/20 bg-card/30 backdrop-blur-sm shadow-xl shadow-purple-500/10 flex flex-col items-center justify-center p-8 text-center relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-br from-green-500/5 to-emerald-500/5 opacity-50" />
              <CardContent className="relative flex flex-col items-center justify-center space-y-6 py-8">
                <motion.div
                  initial={{ scale: 0.5, opacity: 0, y: 20 }}
                  animate={{
                    scale: 1,
                    opacity: 1,
                    y: [0, -10, 0]
                  }}
                  transition={{
                    scale: { type: "spring", damping: 15, stiffness: 200 },
                    opacity: { duration: 0.4 },
                    y: {
                      repeat: Infinity,
                      duration: 2,
                      ease: "easeInOut",
                      delay: 0.5
                    }
                  }}
                  className="w-20 h-20 rounded-full bg-green-500 flex items-center justify-center text-white shadow-xl shadow-green-500/30"
                >
                  <Check className="w-10 h-10" strokeWidth={3} />
                </motion.div>

                <div className="space-y-2">
                  <h3 className="text-2xl font-bold tracking-tight text-foreground">
                    Agent created successfully
                  </h3>
                  <p className="text-muted-foreground text-sm max-w-[200px] mx-auto">
                    Your customized AI representative is now ready for deployment.
                  </p>
                </div>

                <div className="pt-2">
                  <Badge variant="outline" className="bg-green-500/10 text-green-600 border-green-500/20 px-3 py-1">
                    System Ready
                  </Badge>
                </div>
              </CardContent>
            </Card>

            <Card className="border-purple-500/20 bg-card shadow-sm shadow-purple-500/5 h-full flex flex-col justify-center">
              <CardContent className="p-8 space-y-6">
                <div className="space-y-2">
                  <h3 className="font-semibold text-lg">What's Next?</h3>
                  <p className="text-sm text-muted-foreground">Your agent is live in sandbox mode. You can now customize its behavior, add more knowledge, or integrate it into your site.</p>
                </div>
                <div className="flex flex-col gap-3">
                  <Button
                    className="w-full h-11 bg-purple-600 text-white hover:bg-purple-700 shadow-lg shadow-purple-500/20"
                    disabled={isLoading || isRedirecting} // Disable during loading OR redirecting
                    onClick={async () => {
                      setIsLoading(true);
                      try {
                        const { createAgent } = await import("@/lib/actions/agents");
                        const res = await createAgent({
                          name: url.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '').split('.')[0].charAt(0).toUpperCase() + url.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '').split('.')[0].slice(1),
                          websiteUrl: url,
                          role: selectedRole,
                          settings: {
                            tone: selectedRole === 'custom' ? customPersona.tone : 'helpful',
                            ...(selectedRole === 'custom' && customPersona.roleName && { persona: `You are a ${customPersona.roleName}${customPersona.keyTopics ? ` specialising in ${customPersona.keyTopics}` : ''}.${customPersona.specialInstructions ? ' ' + customPersona.specialInstructions : ''}` }),
                            ...(selectedRole === 'custom' && customPersona.specialInstructions && { customInstructions: customPersona.specialInstructions }),
                          },
                        });

                        if (res.success && res.agentId) {
                          // Success! Set redirecting state immediately
                          setIsRedirecting(true);
                          // Include jobId if it exists
                          const redirectUrl = currentJobId
                            ? `/agent-preview/${res.agentId}?jobId=${currentJobId}`
                            : `/agent-preview/${res.agentId}`;
                          window.location.href = redirectUrl;
                        } else {
                          showError(res.error || "Failed to create agent");
                          setIsLoading(false);
                        }
                      } catch (e) {
                        console.error(e);
                        showError("Failed to save agent");
                        setIsLoading(false);
                      }
                    }}
                  >
                    {isRedirecting ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Redirecting...
                      </>
                    ) : isLoading ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : null}
                    {!isLoading && !isRedirecting && (
                      <>Preview Your Agent <ArrowRight className="w-4 h-4 ml-2" /></>
                    )}
                  </Button>

                  {!isCheckingLimit && creationStatus && !creationStatus.allowed ? (
                    <Button asChild className="w-full h-11 bg-orange-600 text-white hover:bg-orange-700">
                      <Link href="/dashboard/billing">
                        Upgrade Plan to Create More
                      </Link>
                    </Button>
                  ) : (
                    <Button variant="outline" className="w-full h-11" onClick={() => {
                      setStep("input");
                      setUrl("");
                      setAnalysisResult(null);
                      setProgressIndex(0);
                    }}>
                      Create Another Agent
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div >
  );
}

function ScrapingSimulation({ url, progress, pagesScraped }: { url: string, progress: number, pagesScraped: number }) {
  const [activeLines, setActiveLines] = React.useState<number[]>([]);
  const [currentPath, setCurrentPath] = React.useState("/");

  // Simulated paths based on URL
  const paths = ["/", "/about", "/pricing", "/blog", "/contact", "/features", "/services", "/team", "/faq", "/docs"];

  React.useEffect(() => {
    const interval = setInterval(() => {
      // Simulate random lines of "code" being scraped/highlighted
      const numLines = Math.floor(Math.random() * 5) + 3;
      const newLines = Array.from({ length: numLines }, () => Math.floor(Math.random() * 20));
      setActiveLines(newLines);

      // Randomly change path
      if (Math.random() > 0.7) {
        setCurrentPath(paths[Math.floor(Math.random() * paths.length)]);
      }
    }, 800);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="relative group p-px rounded-2xl overflow-hidden bg-slate-900 shadow-2xl border border-white/10">
      {/* Live Border Beam Effect */}
      <motion.div
        className="absolute inset-0 z-0 bg-[conic-gradient(from_0deg,transparent_0%,transparent_30%,#10b981_50%,transparent_70%,transparent_100%)] opacity-40 group-hover:opacity-100 transition-opacity duration-500"
        animate={{ rotate: 360 }}
        transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
        style={{ width: '200%', height: '200%', left: '-50%', top: '-50%' }}
      />
      
      <Card className="relative z-10 border-0 bg-slate-950 overflow-hidden rounded-2xl h-[500px] flex flex-col">
      <div className="bg-slate-900 px-4 py-2 flex items-center gap-2 border-b border-white/5">
        <div className="flex gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-red-500/50" />
          <div className="w-2.5 h-2.5 rounded-full bg-amber-500/50" />
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/50" />
        </div>
        <div className="flex-1 flex justify-center">
          <div className="bg-slate-800/50 px-3 py-1 rounded-md text-[10px] text-slate-400 font-mono truncate max-w-[200px]">
            {url}{currentPath}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className={cn(
            "w-2 h-2 rounded-full animate-pulse",
            progress < 100 ? "bg-emerald-500" : "bg-slate-500"
          )} />
          <span className="text-[10px] text-slate-500 font-mono">LIVE</span>
        </div>
      </div>
      
      <div className="flex-1 p-6 font-mono text-xs overflow-hidden relative">
        <div className="space-y-1.5">
          {Array.from({ length: 25 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <span className="text-slate-700 w-4 text-right select-none">{i + 1}</span>
              <div className={cn(
                "h-4 rounded transition-all duration-500",
                activeLines.includes(i) 
                  ? "bg-emerald-500/20 w-3/4 shadow-[0_0_15px_rgba(16,185,129,0.1)]" 
                  : "bg-slate-800/30 w-1/2"
              )} />
            </div>
          ))}
        </div>

        {/* Overlay scanning line */}
        <motion.div 
          className="absolute left-0 right-0 h-20 bg-gradient-to-b from-transparent via-emerald-500/10 to-transparent pointer-events-none"
          animate={{ top: ["-20%", "120%"] }}
          transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
        />

        {/* Bottom Status */}
        <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-slate-950 via-slate-950/90 to-transparent">
          <div className="flex items-center justify-between text-[10px] font-mono">
            <div className="space-y-1">
              <div className="text-slate-500 uppercase tracking-widest">Parser Status</div>
              <div className="text-emerald-400 flex items-center gap-2">
                <Loader2 className="w-3 h-3 animate-spin" />
                EXTRACTING CONTENT...
              </div>
            </div>
            <div className="text-right space-y-1">
              <div className="text-slate-500 uppercase tracking-widest">Metadata</div>
              <div className="text-slate-300">DOM_NODES: {Math.floor(progress * 142)}</div>
            </div>
          </div>
        </div>
      </div>
      </Card>
    </div>
  );
}

export default function CreateAgentPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    }>
      <CreateAgentPageContent />
    </Suspense>
  );
}
