"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowRight, Bot, Check, Loader2, Sparkles, AlertCircle } from "lucide-react";
import { showError, showInfo } from "@/lib/utils/notifications";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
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
import { AGENT_ROLES, AgentRole } from "@/types/agent";

const PROGRESS_STEPS = [
  "Accessing website content...",
  "Parsing HTML structure...",
  "Learning meaningful content...",
  "Generating embeddings...",
  "Storing in knowledge base...",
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
  const [trialLimitReached, setTrialLimitReached] = React.useState(false);
  const pollingIntervalRef = React.useRef<NodeJS.Timeout | null>(null);

  // Auto-start if URL is provided
  React.useEffect(() => {
    let timeout: NodeJS.Timeout | null = null;
    if (urlFromParam && !isLoading && step === "input" && !trialLimitReached) {
      // Immediately start to avoid any visible delay for the user
      timeout = setTimeout(() => {
        handleStart();
      }, 0);
    }
    return () => {
      if (timeout) clearTimeout(timeout);
    };
  }, [urlFromParam, isLoading, step, trialLimitReached]);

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

    // Start polling immediately, then every 500ms for real-time updates
    poll();
    // Use longer interval since Supabase Realtime subscription handles most updates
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

      // Require user session
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        console.log("No user found, attempting anonymous sign in...");
        const authRes = await supabase.auth.signInAnonymously();
        if (authRes.error) {
          console.error("Anonymous auth failed:", authRes.error);
          throw new Error("Could not create an anonymous session. Please ensure 'Anonymous Sign-ins' are enabled in Supabase Authentication settings.");
        }
      }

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
          useBrowser: true,
          forceRefresh: true,
          maxPages: 100, // Increased limit for large websites
          role: selectedRole, // Pass the role to the backend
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

      // Handle trial limit
      if (errorMessage.includes("Trial limit exceeded") || errorMessage.includes("TRIAL_LIMIT_EXCEEDED")) {
        setTrialLimitReached(true);
        showError("Free trial limit reached", {
          description: "Please sign up or subscribe to continue creating agents."
        });
      } else {
        showError(errorMessage);
      }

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
        <div className="w-full max-w-2xl space-y-8 text-center">
          {urlFromParam && !trialLimitReached ? (
            <div className="flex flex-col items-center justify-center space-y-8 py-20 animate-in fade-in duration-700">
              <Loader2 className="w-12 h-12 text-primary animate-spin" />
              <div className="space-y-2">
                <h2 className="text-2xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
                  Initializing your free agent
                </h2>
                <p className="text-muted-foreground animate-pulse">
                  Analyzing {urlFromParam}...
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 dark:from-primary dark:to-purple-400">
                  Create New Agent
                </h1>
                <p className="text-base text-muted-foreground max-w-md mx-auto leading-relaxed">
                  Enter your website URL. We'll crawl it and generate a custom trained AI agent in minutes.
                </p>
              </div>
            </>
          )}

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
                    const _icons: Record<string, React.ReactNode> = {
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

              {trialLimitReached && (
                <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-start gap-3 text-left">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Free trial limit reached</p>
                    <p className="opacity-90">You've reached the limit for anonymous agent creation. Please create an account to continue.</p>
                  </div>
                </div>
              )}

              {!trialLimitReached ? (
                <Button
                  className="w-full h-13 text-base font-bold shadow-lg shadow-primary/25 rounded-xl bg-gradient-to-r from-primary to-purple-600 hover:from-primary/90 hover:to-purple-700 text-white transition-all duration-300 hover:scale-[1.01] mt-2"
                  onClick={handleStart}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Starting Analysis...
                    </>
                  ) : (
                    <>
                      Create Agent
                      <ArrowRight className="ml-2 h-5 w-5" />
                    </>
                  )}
                </Button>
              ) : (
                <div className="flex flex-col sm:flex-row gap-3 mt-2">
                  <Button
                    className="flex-1 h-13 text-base font-bold shadow-lg shadow-primary/25 rounded-xl bg-gradient-to-r from-primary to-purple-600 hover:from-primary/90 hover:to-purple-700 text-white transition-all duration-300 hover:scale-[1.01]"
                    onClick={() => router.push("/login")}
                  >
                    Get Started
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 h-13 text-base font-bold rounded-xl border-purple-500/30 hover:bg-purple-500/5 transition-all duration-300"
                    onClick={() => router.push("/#pricing")}
                  >
                    Subscribe
                  </Button>
                </div>
              )}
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
                        // 2. Redirect to preview page to show progress (prevents dashboard access)
                        window.location.href = `/agent-preview/${res.agentId}?jobId=${currentJobId}`;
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
                  className="w-full h-12 text-base font-semibold shadow-lg shadow-purple-500/20 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white transition-all duration-300 hover:scale-[1.02] border-none mt-4"
                  disabled={isSkipping}
                >
                  {isSkipping ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Continuing to Configuration...
                    </>
                  ) : (
                    <>
                      Continue to Configuration <ArrowRight className="w-5 h-5 ml-2" />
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
                            ? `/agent-preview/${res.agentId}?jobId=${currentJobId}`
                            : `/agent-preview/${res.agentId}`;
                          setTimeout(() => {
                            router.push(redirectUrl);
                          }, 1500);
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
    <div className="flex flex-col min-h-screen">
      <Navbar />
      <main className="flex-1 flex flex-col justify-center py-12 md:py-24">
        <Suspense
          fallback={
            <div className="flex items-center justify-center p-8">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          }
        >
          <CreateAgentPageContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
