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
import { QuantumPulseLoader } from "@/components/ui/quantum-pulse-loade";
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
            // ✅ IMPROVED FORMULA:
            // Scraping (50%) + Processing (50%)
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
    const maxAttempts = 3600; // Poll for up to 30 minutes (3600 × 500ms = 30 minutes)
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
          const { status, progress, result: jobResult, pagesScraped: dataPagesScraped, pagesProcessed: dataPagesProcessed } = result.data;

          console.log("📊 Job status data:", { status, progress, jobResult, dataPagesScraped, dataPagesProcessed });

          // Update progress indicator based on job progress
          if (progress !== undefined) {
            // Store real progress percentage monotonically
            console.log("✅ Progress value received:", progress);
            setRealProgress((prev) => Math.max(prev, Math.round(progress)));

            // Extract page counts from various possible locations in the response
            const currentScraped = dataPagesScraped ?? jobResult?.pagesScraped ?? result.data.pagesScraped ?? 0;
            const currentProcessed = dataPagesProcessed ?? jobResult?.pagesProcessed ?? result.data.pagesProcessed ?? 0;

            setPagesScraped((prev) => Math.max(prev, currentScraped));
            setPagesProcessed((prev) => Math.max(prev, currentProcessed));

            const stepIndex = Math.floor(
              (progress / 100) * PROGRESS_STEPS.length
            );
            setProgressIndex((prev) => Math.max(prev, Math.min(stepIndex, PROGRESS_STEPS.length - 1)));
            console.log(
              `Progress: ${progress}% - Step ${stepIndex + 1}/${PROGRESS_STEPS.length}`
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

    // Start polling immediately, then every 500ms for real-time updates
    poll();

    // Clear existing interval if any
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
    }
    pollingIntervalRef.current = setInterval(poll, 500); // Fast polling for real-time progress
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
        <div className="w-full max-w-2xl space-y-8 text-center">
          <div className="space-y-3">
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 dark:from-primary dark:to-purple-400">
              Create New Agent
            </h1>
            <p className="text-base text-muted-foreground max-w-md mx-auto leading-relaxed">
              Enter your website URL. We'll crawl it and generate a custom trained AI agent in minutes.
            </p>
          </div>

          <Card className="border-purple-500/20 shadow-2xl shadow-purple-500/10 bg-card/80 backdrop-blur-sm overflow-hidden">
            <CardContent className="p-8 space-y-7">

              {/* Website URL */}
              <div className="space-y-2 text-left">
                <label htmlFor="website-url" className="text-sm font-semibold text-foreground ml-1 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />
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
                    className="h-14 pl-12 text-base bg-secondary/50 border-border/60 focus-visible:ring-0 focus-visible:ring-offset-0 !ring-0 focus:border-primary/60 rounded-xl transition-all placeholder:text-muted-foreground"
                    disabled={isLoading}
                    autoFocus
                  />
                </div>
                <p className="text-[11px] text-muted-foreground ml-1">We'll crawl and index up to 100 pages from this domain.</p>
              </div>

              {/* Agent Personality */}
              <div className="space-y-3 text-left">
                <label className="text-sm font-semibold text-foreground ml-1 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500 inline-block" />
                  Agent Personality
                </label>
                <RadioGroup
                  value={selectedRole}
                  onValueChange={(value) => setSelectedRole(value as AgentRole)}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                  disabled={isLoading}
                >
                  {AGENT_ROLES.map((role) => {
                    const icons: Record<string, React.ReactNode> = {
                      sales: <Sparkles className="w-4 h-4" />,
                      support: <Bot className="w-4 h-4" />,
                      custom: <Sparkles className="w-4 h-4" />,
                    };
                    return (
                      <label
                        key={role.id}
                        htmlFor={role.id}
                        className={cn(
                          "relative flex flex-col gap-2 rounded-xl border p-4 cursor-pointer transition-all duration-200 hover:border-purple-500/50 hover:bg-purple-500/5 select-none",
                          selectedRole === role.id
                            ? "border-purple-500 bg-purple-500/10 ring-1 ring-purple-500/50 shadow-lg shadow-purple-500/10"
                            : "border-border/50 bg-card"
                        )}
                      >
                        <RadioGroupItem value={role.id} id={role.id} className="sr-only" />
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0 pr-2">
                            <p className="font-semibold text-[15px] text-foreground leading-tight">{role.label}</p>
                          </div>
                          {selectedRole === role.id && (
                            <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center shrink-0 mt-0.5">
                              <Check className="w-3 h-3 text-white" />
                            </div>
                          )}
                        </div>
                        <p className="text-[13px] text-muted-foreground leading-relaxed mt-1">{role.description}</p>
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
                    <div className="mt-3 rounded-xl border border-purple-500/20 bg-purple-500/5 p-5 space-y-4">
                      <div className="flex items-center gap-2 mb-1">
                        <Sparkles className="w-4 h-4 text-purple-400" />
                        <p className="text-sm font-semibold text-purple-400">Configure your custom persona</p>
                      </div>

                      {/* Role / Job Title */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">What role should this agent play?</label>
                        <Input
                          placeholder="e.g. Real Estate Advisor, Fitness Coach, Legal Assistant..."
                          value={customPersona.roleName}
                          onChange={(e) => setCustomPersona(p => ({ ...p, roleName: e.target.value }))}
                          className="h-10 text-sm bg-background/50 border-border/60 focus:border-purple-500/50 rounded-lg"
                        />
                      </div>

                      {/* Tone */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">Preferred communication tone</label>
                        <div className="flex flex-wrap gap-2">
                          {["Professional", "Friendly", "Casual", "Formal", "Empathetic", "Concise"].map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setCustomPersona(p => ({ ...p, tone: t.toLowerCase() }))}
                              className={cn(
                                "px-3 py-1.5 rounded-lg text-xs font-medium border transition-all",
                                customPersona.tone === t.toLowerCase()
                                  ? "bg-purple-500/15 text-purple-400 border-purple-500/40"
                                  : "bg-background/50 border-border/50 text-muted-foreground hover:border-purple-500/30 hover:text-foreground"
                              )}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Key Topics */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">Key topics this agent should specialise in</label>
                        <Input
                          placeholder="e.g. property listings, mortgage advice, market trends..."
                          value={customPersona.keyTopics}
                          onChange={(e) => setCustomPersona(p => ({ ...p, keyTopics: e.target.value }))}
                          className="h-10 text-sm bg-background/50 border-border/60 focus:border-purple-500/50 rounded-lg"
                        />
                      </div>

                      {/* Special Instructions */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">Any special instructions or rules? <span className="opacity-60">(optional)</span></label>
                        <textarea
                          rows={3}
                          placeholder="e.g. Always recommend booking a consultation. Never discuss competitor products..."
                          value={customPersona.specialInstructions}
                          onChange={(e) => setCustomPersona(p => ({ ...p, specialInstructions: e.target.value }))}
                          className="w-full rounded-lg border border-border/60 bg-background/50 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-purple-500/50 resize-none transition-colors"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>

              <Button
                className="w-full h-13 text-base font-bold shadow-lg shadow-primary/25 rounded-xl bg-gradient-to-r from-primary to-purple-600 hover:from-primary/90 hover:to-purple-700 text-white transition-all duration-300 hover:scale-[1.01] mt-2"
                onClick={handleStart}
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Starting...
                  </>
                ) : (
                  <>
                    Generate Agent <ArrowRight className="w-5 h-5 ml-2" />
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Step 2: Generating */}
      {step === "generating" && (
        <div className="w-full max-w-xl space-y-4 animate-in fade-in zoom-in duration-500 -mt-8">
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

                  <Button
                    variant="outline"
                    className="w-full h-11 border-border/60 hover:border-purple-500/50 hover:bg-purple-500/5 text-foreground font-medium transition-all duration-200"
                    disabled={isLoading || isRedirecting}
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
                          setIsRedirecting(true);
                          const redirectUrl = `/agent-preview/${res.agentId}`;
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
                    ) : (
                      "Preview Your Agent"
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
