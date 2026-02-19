"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowRight, Bot, Check, LayoutDashboard, Loader2, Sparkles, X, AlertCircle } from "lucide-react";
import { toast } from "sonner";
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
  const [error, setError] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSkipping, setIsSkipping] = React.useState(false); // New state for skip button
  const [isRedirecting, setIsRedirecting] = React.useState(false);
  const [analysisResult, setAnalysisResult] = React.useState<any>(null);
  const [currentJobId, setCurrentJobId] = React.useState<string | null>(null);
  const pollingIntervalRef = React.useRef<NodeJS.Timeout | null>(null);

  // Auto-start if URL is provided
  React.useEffect(() => {
    if (urlFromParam && !isLoading && step === "input") {
      // Small delay to show the UI first
      setTimeout(() => {
        handleStart();
      }, 500);
    }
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

            if (newData.status === 'completed') {
              setRealProgress(100);
              setProgressIndex(PROGRESS_STEPS.length - 1);
              setIsLoading(false);
              setStep("settings");
              setAnalysisResult({
                success: true,
                pages: newData.pages_processed
              }); // Basic result, details fetched by component if needed
            } else if (newData.status === 'failed') {
              setError(newData.error_message || "Job failed");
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

          if (status === "completed") {
            // ✅ Job finished successfully
            console.log("Job completed successfully:", jobResult);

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
            setAnalysisResult(result.data.result);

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
            toast.info("Job was canceled", {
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
          setError(errorMessage);
        }

        setIsLoading(false);
        setStep("input");
      }
    };

    // Start polling immediately, then every 500ms for real-time updates
    poll();
    pollingIntervalRef.current = setInterval(poll, 500); // Fast polling for real-time progress
  };

  /**
   * Handle form submission - trigger background job
   */
  const handleStart = async () => {
    const validationError = validateUrl(url);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError("");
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
          useBrowser: true,
          forceRefresh: true,
          maxPages: 100, // Increased limit for large websites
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
      setError(errorMessage);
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
        toast.info("Job was canceled", {
          description: "The agent creation process has been stopped.",
        });
      }
    } catch (error) {
      console.error("Error canceling job:", error);
      toast.error("Failed to cancel job");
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

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-8rem)] animate-in fade-in duration-500">

      {/* Step 1: Input */}
      {step === "input" && (
        <div className="w-full max-w-2xl space-y-8 text-center">
          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 dark:from-primary dark:to-purple-400">
              Create New Agent
            </h1>
            <p className="text-lg text-muted-foreground max-w-md mx-auto">
              Enter your website URL. We'll crawl it and generate a custom trained AI agent in minutes.
            </p>
          </div>

          <Card className="border-purple-500/20 shadow-2xl shadow-purple-500/20 bg-card/80 backdrop-blur-sm overflow-hidden p-2">
            <CardContent className="p-8 space-y-8">
              <div className="space-y-4">
                <div className="space-y-2 text-left">
                  <label htmlFor="website-url" className="text-sm font-medium ml-1">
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
                      onChange={(e) => {
                        setUrl(e.target.value);
                        if (error) setError("");
                      }}
                      className="h-14 pl-12 text-lg bg-white/5 border-white/10 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:outline-none !ring-0 !ring-offset-0 focus:border-primary rounded-xl transition-all text-foreground placeholder:text-muted-foreground shadow-none"
                      disabled={isLoading}
                      autoFocus
                    />
                  </div>
                  {error && (
                    <div className="flex items-center mt-2 text-sm text-red-500 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg animate-in slide-in-from-top-1">
                      <AlertCircle className="h-4 w-4 mr-2 flex-shrink-0" />
                      {error}
                    </div>
                  )}
                </div>


                <div className="space-y-3 text-left">
                  <label className="text-sm font-medium ml-1">Agent Personality</label>
                  <RadioGroup
                    value={selectedRole}
                    onValueChange={(value) => setSelectedRole(value as AgentRole)}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                    disabled={isLoading}
                  >
                    {AGENT_ROLES.map((role) => (
                      <label
                        key={role.id}
                        htmlFor={role.id}
                        className={cn(
                          "relative flex items-center space-x-3 rounded-xl border border-purple-500/20 p-4 cursor-pointer transition-all duration-200 hover:border-purple-500/40 hover:bg-purple-500/5",
                          selectedRole === role.id ? "border-purple-500 bg-purple-500/10 ring-1 ring-purple-500" : "bg-card"
                        )}
                      >
                        <RadioGroupItem value={role.id} id={role.id} className="sr-only" />
                        <div className={cn("flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-colors",
                          selectedRole === role.id ? "bg-primary text-white" : "bg-secondary text-muted-foreground"
                        )}>
                          <Bot className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-semibold text-foreground">{role.label}</p>
                          <p className="text-xs text-muted-foreground">{role.description}</p>
                        </div>
                      </label>
                    ))}
                  </RadioGroup>
                </div>
              </div>

              <Button
                className="w-full h-14 text-lg font-bold shadow-lg shadow-primary/25 rounded-xl bg-gradient-to-r from-primary to-purple-600 hover:from-primary/90 hover:to-purple-700 text-white transition-all duration-300 hover:scale-[1.01]"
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
      )
      }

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

              {/* ✅ NEW: Proceed Anyway Button - Show if 3-4 pages scraped/processed or >3% progress */}
              {(pagesProcessed >= 3 || (pagesScraped >= 3 && pagesProcessed >= 1) || realProgress >= 3) && (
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
                        settings: { tone: "helpful" },
                      });

                      if (res.success && res.agentId) {
                        // 2. Redirect to dashboard with jobId to show progress there
                        window.location.href = `/dashboard/agent/${res.agentId}?jobId=${currentJobId}`;
                      } else {
                        setError(res.error || "Failed to create agent");
                        setIsSkipping(false); // Stop loading on error
                      }
                    } catch (e) {
                      console.error("Failed to proceed:", e);
                      setIsSkipping(false); // Stop loading on error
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
      {
        step === "settings" && analysisResult && (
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
                    {error && (
                      <div className="flex items-center p-3 text-sm text-red-500 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/50 rounded-lg animate-in slide-in-from-top-2">
                        <AlertCircle className="h-4 w-4 mr-2 flex-shrink-0" />
                        <span className="font-medium">{error}</span>
                      </div>
                    )}
                    <Button
                      className="w-full h-11 bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-500/20"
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
                              tone: "helpful",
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
                            setError(res.error || "Failed to create agent");
                            setIsLoading(false);
                          }
                        } catch (e) {
                          console.error(e);
                          setError("Failed to save agent");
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
        )
      }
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
