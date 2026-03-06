"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowRight, Bot, Check, LayoutDashboard, Loader2, Sparkles, X, AlertCircle } from "lucide-react";
import { showError, showSuccess, showInfo } from "@/lib/utils/notifications";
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
import { validateUrl } from "@/lib/validation";
import { AGENT_ROLES, AgentRole, SUGGESTED_FUNCTIONS } from "@/types/agent";

const PROGRESS_STEPS = [
  "Scraping website content...",
  "Parsing HTML structure...",
  "Extracting meaningful content...",
  "Generating embeddings...",
  "Storing in database...",
];

function CreateAgentPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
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
  const pollingIntervalRef = React.useRef<NodeJS.Timeout | null>(null);

  // Auto-start if URL is provided
  React.useEffect(() => {
    let timeout: NodeJS.Timeout | null = null;
    if (urlFromParam && !isLoading && step === "input") {
      // Immediately start to avoid any visible delay for the user
      timeout = setTimeout(() => {
        handleStart();
      }, 0);
    }
    return () => {
      if (timeout) clearTimeout(timeout);
    };
  }, [urlFromParam]);

  // ✅ Supabase Realtime Subscription
  React.useEffect(() => {
    if (!currentJobId) return;

    console.log("🔌 Setting up Supabase Realtime for job:", currentJobId);

    const supabase = createClient();
    const channel = supabase
      .channel(`job-${currentJobId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'scraping_progress',
          filter: `job_id=eq.${currentJobId}`,
        },
        (payload) => {
          const newData = payload.new as any;
          console.log("⚡ Realtime Update:", newData);

          if (newData.total_pages > 0) {
            // Calculate progress based on scraping + processing
            // Logic: 50% for scraping, 50% for processing
            const scrapingProgress = Math.min((newData.pages_scraped / newData.total_pages) * 50, 50);

            let processingProgress = 0;
            // Processing denominator is pages_scraped (if available) or total_pages
            const totalToProcess = newData.pages_scraped || newData.total_pages;
            if (totalToProcess > 0) {
              processingProgress = Math.min((newData.pages_processed / totalToProcess) * 50, 50);
            }

            const totalProgress = Math.round(scrapingProgress + processingProgress);

            setRealProgress(totalProgress);
            setPagesScraped(newData.pages_scraped);
            setPagesProcessed(newData.pages_processed);

            // Map progress to steps
            const stepIndex = Math.floor((totalProgress / 100) * PROGRESS_STEPS.length);
            setProgressIndex(Math.min(stepIndex, PROGRESS_STEPS.length - 1));

            if (newData.status === 'completed' || (newData.status === 'running' && newData.pages_processed > 0 && newData.pages_processed >= newData.pages_scraped)) {
              setRealProgress(100);
              setProgressIndex(PROGRESS_STEPS.length - 1);
              setIsLoading(false);
              setStep("settings");
              setAnalysisResult({
                success: true,
                pages: newData.pages_processed
              }); // Basic result, details fetched by component if needed
            } else if (newData.status === 'failed') {
              showError(newData.error_message || "Job failed");
              setIsLoading(false);
              setStep("input");
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentJobId]);

  // Cleanup polling interval on unmount (keeping polling as fallback/initial check)
  React.useEffect(() => {
    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
      }
    };
  }, []);


  /**
   * Poll job status from Trigger.dev
   */
  const pollJobStatus = async (jobId: string) => {
    const maxAttempts = 600; // Poll for up to 30 minutes (600 × 3000ms = 30 minutes)
    let attempts = 0;

    const poll = async () => {
      try {
        console.log(
          `Polling job status... Attempt ${attempts + 1}/${maxAttempts}`
        );

        const response = await fetch(`/api/v2/jobs/${jobId}`);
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

          console.log("📊 Job status data:", { status, progress, jobResult });

          // Update progress indicator based on job progress
          if (progress !== undefined) {
            // Store real progress percentage
            console.log("✅ Progress value received:", progress);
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
            console.log(
              `Progress: ${progress}% - Step ${stepIndex + 1}/${PROGRESS_STEPS.length
              }`
            );
          } else if (status === "running") {
            console.log("⚠️ No progress value, status is running");
            // Fallback: slowly increment progress if no specific progress reported
            setProgressIndex((prev) => {
              const next = prev + 1;
              return next < PROGRESS_STEPS.length - 1 ? next : prev;
            });
          }

          if (status === "completed" || (status === "running" && pagesProcessed > 0 && pagesProcessed >= pagesScraped)) {
            // ✅ Job finished successfully or all scraped pages are processed
            console.log("Job completed or fully processed:", jobResult);

            // Stop polling
            if (pollingIntervalRef.current) {
              clearInterval(pollingIntervalRef.current);
              pollingIntervalRef.current = null;
            }

            // Complete the progress animation
            setProgressIndex(PROGRESS_STEPS.length - 1);

            // Wait a moment to show completion
            await new Promise((resolve) => setTimeout(resolve, 1000));

            // Store analysis results
            setAnalysisResult(result.data.result || { success: true, pages: pagesProcessed });

            // Move to settings step
            setStep("settings");
            setIsLoading(false);
            return;
          } else if (status === "failed") {
            // ❌ Job failed
            throw new Error(
              result.data.error?.message || "Job processing failed"
            );
          } else if (status === "running" || status === "pending") {
            // 🔄 Still processing
            attempts++;

            if (attempts >= maxAttempts) {
              throw new Error(
                "The ingestion job is taking longer than expected due to the website's size. It's still running in the background, but this view has timed out. Please check your dashboard in a few minutes."
              );
            }
            // Continue polling (interval will call this function again)
          } else if (status === "canceled") {
            // 🚫 Job was canceled
            // Stop polling immediately
            if (pollingIntervalRef.current) {
              clearInterval(pollingIntervalRef.current);
              pollingIntervalRef.current = null;
            }
            setIsLoading(false);
            setStep("input");
            showInfo("Job was canceled", {
              description: "The agent creation process has been stopped.",
            });
            return;
          }
        } else {
          throw new Error(result.error?.message || "Failed to get job status");
        }
      } catch (error) {

        console.error("Error polling job status:", error);

        // Stop polling on error
        if (pollingIntervalRef.current) {
          clearInterval(pollingIntervalRef.current);
          pollingIntervalRef.current = null;
        }

        const errorMessage =
          error instanceof Error ? error.message : "Failed to check job status";

        // Don't set error if it's just a cancellation
        if (errorMessage !== "Job was canceled") {
          showError(errorMessage);
        }

        setIsLoading(false);
        setStep("input");
      }
    };

    // Start polling immediately, then every 3 seconds as fallback
    // Note: Supabase Realtime subscription handles most updates, polling is just a fallback
    poll();
    // Use longer interval since Realtime subscription is primary mechanism
    pollingIntervalRef.current = setInterval(poll, 3000); // 3 second fallback polling
  };

  /**
   * Handle form submission - trigger background job
   */
  const handleStart = async () => {
    const validationError = validateUrl(url);
    if (validationError) {
      showError(validationError);
      return;
    }

    // setError(""); -> removed
    setIsLoading(true);

    try {
      console.log("Starting analysis for URL:", url);

      // Move to generating step BEFORE API call
      setStep("generating");
      setProgressIndex(0);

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
          maxPages: 50,         // Sensible limit; avoids long queue initialisation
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

      // Start polling for job status
      const jobId = result.data.jobId;
      console.log("Job created with ID:", jobId);
      setCurrentJobId(jobId);

      // Start polling
      await pollJobStatus(jobId);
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
      // Stop polling
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }

      // Reset state
      setIsLoading(false);
      setStep("input");
      setProgressIndex(0);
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
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-8rem)] animate-in fade-in duration-500 py-10">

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
                className="w-full h-14 text-base font-semibold shadow-lg shadow-primary/20 rounded-xl bg-gradient-to-r from-primary via-primary to-purple-600 hover:from-primary/90 hover:via-primary/90 hover:to-purple-700 text-white transition-all duration-300 hover:scale-[1.01] hover:shadow-xl hover:shadow-primary/30 mt-4 flex items-center justify-center gap-2 group"
                onClick={handleStart}
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" /> Starting...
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
      {
        step === "generating" && (
          <div className="w-full max-w-lg space-y-8">
            <Card className="border border-purple-500/20 shadow-2xl shadow-purple-500/10">
              <CardHeader className="text-center pb-6">
                <CardTitle className="text-2xl mb-2">
                  Building Your AI Agent
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-2">
                  {url}
                </p>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Large Percentage Display */}
                <div className="text-center">
                  <div className={cn(
                    "text-6xl font-bold bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent mb-2",
                    realProgress < 100 && "animate-pulse"
                  )}>
                    {realProgress}%
                  </div>
                  <p className={cn(
                    "text-base text-muted-foreground transition-all duration-500",
                    realProgress < 100 && "animate-pulse opacity-80"
                  )}>
                    {PROGRESS_STEPS[progressIndex]}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="w-full bg-secondary/50 rounded-full h-2 overflow-hidden shadow-inner">
                    <div
                      className="h-full bg-gradient-to-r from-blue-600 to-violet-600 transition-all duration-700 ease-out relative group"
                      style={{ width: `${realProgress}%` }}
                    >
                      {realProgress > 0 && realProgress < 100 && (
                        <div className="absolute top-0 right-0 bottom-0 w-8 bg-gradient-to-r from-transparent to-white/30 animate-shimmer" />
                      )}
                    </div>
                  </div>

                  {/* ✅ Live Counters */}
                  <div className="flex justify-between text-xs text-muted-foreground px-1">
                    <span>
                      {pagesScraped > 0 ? `Scraped: ${pagesScraped} pages` : 'Initializing scraper...'}
                    </span>
                    <span>
                      {pagesProcessed > 0 ? `Processed: ${pagesProcessed} pages` : 'Waiting for content...'}
                    </span>
                  </div>
                </div>

                {/* Step List */}
                <div className="space-y-3 pt-2">
                  {PROGRESS_STEPS.map((text, index) => (
                    <div key={index} className={cn("flex items-center gap-4 text-sm transition-all duration-500",
                      index === progressIndex ? "opacity-100 translate-x-1" :
                        index < progressIndex ? "opacity-100" : "opacity-30"
                    )}>
                      <div className="relative">
                        {index === progressIndex && realProgress < 100 && (
                          <>
                            <div className="absolute inset-0 rounded-full bg-blue-500/20 animate-ping" />
                            <div className="absolute inset-0 rounded-full bg-blue-500/10 animate-pulse scale-150" />
                          </>
                        )}
                        <div className={cn("relative w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold border-2 transition-colors duration-500",
                          index < progressIndex ? "bg-green-500 border-green-500 text-white shadow-[0_0_10px_rgba(34,197,94,0.3)]" :
                            index === progressIndex ? "bg-blue-600 border-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.4)]" : "border-border text-muted-foreground"
                        )}>
                          {index < progressIndex ? <Check className="w-3.5 h-3.5" /> : index + 1}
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
              </CardContent>

              {/* ✅ NEW: Proceed Anyway Button - Show if 3-4 pages scraped/processed */}
              {(pagesProcessed >= 3 || (pagesScraped >= 3 && pagesProcessed >= 1)) && (
                <Button
                  onClick={async () => {
                    // Logic to proceed with partial data
                    setIsSkipping(true); // Start loading animation
                    try {
                      // 1. Create the agent with what we have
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
                        // 2. Redirect to dashboard with jobId to show progress there
                        window.location.href = `/dashboard/agent/${res.agentId}?jobId=${currentJobId}`;
                      } else {
                        showError(res.error || "Failed to create agent");
                        setIsSkipping(false); // Stop loading on error
                      }
                    } catch (e) {
                      console.error("Failed to proceed:", e);
                      setIsSkipping(false); // Stop loading on error
                      showError("Failed to proceed with creation");
                    }
                  }}
                  className="w-full bg-white/10 hover:bg-white/20 text-foreground border border-white/20 backdrop-blur-md"
                  variant="outline"
                  disabled={isSkipping}
                >
                  {isSkipping ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Configuring Agent...
                    </>
                  ) : (
                    <>
                      Config is ready? Skip Waiting <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>
              )}

              <Button variant="ghost" className="w-full text-muted-foreground hover:text-red-500" onClick={handleCancelJob}>
                Cancel Process
              </Button>
            </Card>
          </div>
        )
      }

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
                  {/* error display removed */}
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
                            ? `/dashboard/agent/${res.agentId}?jobId=${currentJobId}`
                            : `/dashboard/agent/${res.agentId}`;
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
                      <>Configure Agent <ArrowRight className="w-4 h-4 ml-2" /></>
                    )}
                  </Button>
                  <Button variant="outline" className="w-full h-11" onClick={() => {
                    setStep("input");
                    setUrl("");
                    setAnalysisResult(null);
                    setProgressIndex(0);
                  }}>
                    Create Another Agent
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div >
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
