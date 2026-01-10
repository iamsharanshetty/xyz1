<<<<<<< HEAD
"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowRight,
  Bot,
  Check,
  Loader2,
  AlertCircle,
  Copy,
  CheckCheck,
} from "lucide-react";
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
import { logger } from "@/lib/utils/logger";
import { createAgent } from "@/lib/actions/agents";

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

  const [step, setStep] = React.useState<
    "input" | "generating" | "settings" | "complete"
  >("input");
  const [url, setUrl] = React.useState(urlFromParam || "");
  const [selectedRole, setSelectedRole] = React.useState<AgentRole>(
    AGENT_ROLES[0].id
  );
  const [progressIndex, setProgressIndex] = React.useState(0);
  const [error, setError] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [analysisResult, setAnalysisResult] = React.useState<any>(null);
  const [currentJobId, setCurrentJobId] = React.useState<string | null>(null);
  const [isSavingAgent, setIsSavingAgent] = React.useState(false);
  const [generatedAgentId, setGeneratedAgentId] = React.useState<string | null>(
    null
  );
  const [copied, setCopied] = React.useState(false);
  const pollingIntervalRef = React.useRef<NodeJS.Timeout | null>(null);

  // Auto-start if URL is provided
  React.useEffect(() => {
    if (urlFromParam && !isLoading && step === "input") {
      setTimeout(() => {
        handleStart();
      }, 500);
    }
  }, [urlFromParam]);

  // Cleanup polling interval on unmount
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
    const maxAttempts = 60;
    let attempts = 0;

    const poll = async () => {
      try {
        logger.pollingProgress("start", jobId, {
          attempt: attempts + 1,
          maxAttempts,
        });

        const response = await fetch(`/api/v2/jobs/${jobId}`);
        const result = await response.json();

        logger.pollingProgress("response", jobId, {
          status: result.data?.status,
          progress: result.data?.progress,
        });

        if (!response.ok) {
          throw new Error(
            result.error?.message ||
              `Failed to check job status: ${response.status}`
          );
        }

        if (result.success) {
          const { status, progress, result: jobResult } = result.data;

          if (progress !== undefined) {
            const stepIndex = Math.floor(
              (progress / 100) * PROGRESS_STEPS.length
            );
            setProgressIndex(Math.min(stepIndex, PROGRESS_STEPS.length - 1));

            logger.pollingProgress("progress", jobId, {
              progress,
              stepIndex: stepIndex + 1,
              totalSteps: PROGRESS_STEPS.length,
            });
          } else if (status === "running") {
            setProgressIndex((prev) => {
              const next = prev + 1;
              return next < PROGRESS_STEPS.length - 1 ? next : prev;
            });
          }

          if (status === "completed") {
            logger.pollingProgress("complete", jobId, {
              pagesProcessed: jobResult?.pagesProcessed,
              embeddingsCreated: jobResult?.embeddingsCreated,
            });

            if (pollingIntervalRef.current) {
              clearInterval(pollingIntervalRef.current);
              pollingIntervalRef.current = null;
            }

            setProgressIndex(PROGRESS_STEPS.length - 1);
            await new Promise((resolve) => setTimeout(resolve, 1000));
            setAnalysisResult(result.data.result);
            setStep("settings");
            setIsLoading(false);
            return;
          } else if (status === "failed") {
            throw new Error(
              result.data.error?.message || "Job processing failed"
            );
          } else if (status === "running" || status === "pending") {
            attempts++;
            if (attempts >= maxAttempts) {
              throw new Error(
                "Job is taking too long to complete. Please try again with fewer pages."
              );
            }
          } else if (status === "canceled") {
            throw new Error("Job was canceled");
          }
        } else {
          throw new Error(result.error?.message || "Failed to get job status");
        }
      } catch (error) {
        logger.pollingProgress("error", jobId, {
          error: error instanceof Error ? error.message : "Unknown error",
          attempt: attempts + 1,
        });

        if (pollingIntervalRef.current) {
          clearInterval(pollingIntervalRef.current);
          pollingIntervalRef.current = null;
        }

        const errorMessage =
          error instanceof Error ? error.message : "Failed to check job status";
        setError(errorMessage);
        setIsLoading(false);
        setStep("input");
      }
    };

    poll();
    pollingIntervalRef.current = setInterval(poll, 5000);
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
      logger.info("Starting website analysis", { url });

      setStep("generating");
      setProgressIndex(0);

      logger.debug("Calling ingestion API", { endpoint: "/api/v2/ingest" });
      const response = await fetch("/api/v2/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url,
          useBrowser: true,
          forceRefresh: true,
          maxPages: 50,
        }),
      });

      const result = await response.json();
      logger.debug("Ingestion API response received", {
        success: result.success,
        jobId: result.data?.jobId,
      });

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

      const jobId = result.data.jobId;
      logger.info("Background job created", { jobId, url });
      setCurrentJobId(jobId);

      await pollJobStatus(jobId);
    } catch (err) {
      logger.error("Website analysis failed", {
        url,
        error: err instanceof Error ? err.message : "Unknown error",
      });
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
      logger.info("Canceling job", { jobId: currentJobId });

      const response = await fetch(`/api/v2/jobs/${currentJobId}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (result.success) {
        logger.info("Job canceled successfully", { jobId: currentJobId });
      }
    } catch (error) {
      logger.error("Error canceling job", {
        jobId: currentJobId,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    } finally {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }

      setIsLoading(false);
      setStep("input");
      setProgressIndex(0);
      setCurrentJobId(null);
    }
  };

  /**
   * Save agent to database after successful analysis
   */
  const handleConfigureAgent = async () => {
    setIsSavingAgent(true);
    setError("");

    try {
      logger.info("Creating agent record", { url, role: selectedRole });

      // Generate agent name from URL
      const hostname = new URL(url).hostname.replace("www.", "");
      const agentName = `${hostname} ${
        AGENT_ROLES.find((r) => r.id === selectedRole)?.label || "Agent"
      }`;

      // Create agent in database
      const result = await createAgent({
        name: agentName,
        websiteUrl: url,
        role: selectedRole,
        settings: {
          summary: `AI agent for ${hostname} - ${
            AGENT_ROLES.find((r) => r.id === selectedRole)?.description || ""
          }`,
        },
      });

      if (!result.success) {
        throw new Error(result.error || "Failed to create agent");
      }

      if (!result.agentId) {
        throw new Error("Agent created but no ID was returned");
      }

      logger.info("Agent created successfully", { agentId: result.agentId });

      // Store the agent ID and move to complete step
      setGeneratedAgentId(result.agentId);
      setIsSavingAgent(false);
      setStep("complete");
    } catch (err) {
      logger.error("Failed to create agent", { error: err });
      const errorMessage =
        err instanceof Error ? err.message : "Failed to create agent";
      setError(errorMessage);
      setIsSavingAgent(false);
    }
  };

  /**
   * Copy embed code to clipboard
   */
  const handleCopyEmbedCode = async () => {
    if (!generatedAgentId) return;

    const embedCode = `<script 
  src="${window.location.origin}/embed.js" 
  data-agent-id="${generatedAgentId}"
  data-primary-color="#2563eb"
></script>`;

    try {
      await navigator.clipboard.writeText(embedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col md:flex-row md:overflow-hidden transition-all duration-500 ease-in-out">
      {/* Left Panel (Input) */}
      <div
        className={cn(
          "flex flex-col justify-center p-6 transition-all duration-500 ease-in-out",
          step === "input"
            ? "w-full items-center"
            : "w-full md:w-1/3 border-r bg-muted/10"
        )}
      >
        <div
          className={cn(
            "w-full max-w-md space-y-6",
            step !== "input" && "opacity-80 pointer-events-none"
          )}
        >
          <div className="space-y-2 text-center md:text-left">
            <h1 className="text-3xl font-bold tracking-tight">
              Create New Agent
            </h1>
            <p className="text-muted-foreground">
              Enter your website URL to generate a custom AI agent.
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="website-url" className="text-sm font-medium">
                Website URL
              </label>
              <Input
                id="website-url"
                placeholder="https://example.com"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (error) setError("");
                }}
                disabled={step !== "input" || isLoading}
                aria-invalid={!!error}
              />
              {error && (
                <div className="flex items-center text-sm text-red-500 mt-1">
                  <AlertCircle className="h-4 w-4 mr-1" />
                  {error}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Agent Role</label>
              <RadioGroup
                value={selectedRole}
                onValueChange={(value) => setSelectedRole(value as AgentRole)}
                className="grid gap-2"
                disabled={step !== "input" || isLoading}
              >
                {AGENT_ROLES.map((role) => (
                  <div key={role.id}>
                    <RadioGroupItem
                      value={role.id}
                      id={role.id}
                      className="peer sr-only"
                    />
                    <label
                      htmlFor={role.id}
                      className={cn(
                        "flex items-start space-x-3 rounded-md border p-3 cursor-pointer hover:bg-accent transition-colors peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-accent",
                        step !== "input" && "cursor-default"
                      )}
                    >
                      <div
                        className={cn(
                          "mt-0.5 h-4 w-4 rounded-full border border-primary flex items-center justify-center",
                          selectedRole === role.id
                            ? "bg-primary"
                            : "bg-transparent"
                        )}
                      >
                        {selectedRole === role.id && (
                          <div className="h-2 w-2 rounded-full bg-background" />
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-medium leading-none">
                          {role.label}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {role.description}
                        </p>
                      </div>
                    </label>
                  </div>
                ))}
              </RadioGroup>
            </div>

            {step === "input" && (
              <Button
                className="w-full"
                size="lg"
                onClick={handleStart}
                disabled={isLoading}
                isLoading={isLoading}
              >
                {isLoading ? "Starting..." : "Generate Agent"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Right Panel (Progress / Settings / Complete) */}
      <div
        className={cn(
          "flex-1 p-6 transition-all duration-500 ease-in-out overflow-y-auto",
          step === "input" ? "hidden" : "block"
        )}
      >
        <div className="h-full flex flex-col justify-center max-w-2xl mx-auto">
          {/* GENERATING STEP */}
          {step === "generating" && (
            <div className="space-y-8">
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold tracking-tight">
                  Building your agent...
                </h2>
                <p className="text-muted-foreground">Analyzing {url}</p>
                {currentJobId && (
                  <p className="text-xs text-muted-foreground font-mono">
                    Job ID: {currentJobId}
                  </p>
                )}
              </div>

              <div className="space-y-4">
                {PROGRESS_STEPS.map((text, index) => (
                  <div key={index} className="flex items-center space-x-3">
                    {index < progressIndex ? (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-4 w-4" />
                      </div>
                    ) : index === progressIndex ? (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-primary">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      </div>
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full border border-muted-foreground/30">
                        <span className="text-xs">{index + 1}</span>
                      </div>
                    )}
                    <span
                      className={cn(
                        "text-sm transition-colors",
                        index === progressIndex
                          ? "font-medium text-foreground"
                          : index < progressIndex
                          ? "text-muted-foreground"
                          : "text-muted-foreground/50"
                      )}
                    >
                      {text}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex justify-center pt-4">
                <Button
                  variant="outline"
                  onClick={handleCancelJob}
                  disabled={!currentJobId}
                >
                  Cancel Analysis
                </Button>
              </div>
            </div>
          )}

          {/* SETTINGS STEP */}
          {step === "settings" && analysisResult && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <h2 className="text-2xl font-semibold">Analysis Complete!</h2>
                  <p className="text-muted-foreground">
                    Analyzed{" "}
                    {analysisResult.pagesProcessed ||
                      analysisResult.pagesScraped}{" "}
                    pages successfully
                  </p>
                </div>
                <Bot className="h-12 w-12 text-primary" />
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Analysis Results</CardTitle>
                  <CardDescription>
                    Your website has been processed
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Pages Scraped
                      </p>
                      <p className="text-2xl font-bold">
                        {analysisResult.pagesScraped || 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Pages Processed
                      </p>
                      <p className="text-2xl font-bold">
                        {analysisResult.pagesProcessed || 0}
                      </p>
                    </div>
                  </div>

                  {analysisResult.skippedDuplicates !== undefined && (
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Duplicates Skipped
                      </p>
                      <p className="text-lg font-semibold">
                        {analysisResult.skippedDuplicates}
                      </p>
                    </div>
                  )}

                  {analysisResult.embeddingsCreated !== undefined && (
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Embeddings Created
                      </p>
                      <p className="text-lg font-semibold">
                        {analysisResult.embeddingsCreated}
                      </p>
                    </div>
                  )}

                  {analysisResult.scraperUsed && (
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Scraper Used
                      </p>
                      <Badge variant="outline">
                        {analysisResult.scraperUsed === "puppeteer"
                          ? "Browser (Puppeteer)"
                          : "HTTP (Axios)"}
                      </Badge>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-sm font-medium">
                      Suggested Functions
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {SUGGESTED_FUNCTIONS.map((func) => (
                        <Badge key={func} variant="outline">
                          {func}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {error && (
                <div className="flex items-center text-sm text-red-500 p-3 bg-red-50 dark:bg-red-950/20 rounded-md">
                  <AlertCircle className="h-4 w-4 mr-2" />
                  {error}
                </div>
              )}

              <div className="flex justify-end space-x-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setStep("input");
                    setUrl("");
                    setAnalysisResult(null);
                    setProgressIndex(0);
                    setCurrentJobId(null);
                  }}
                  disabled={isSavingAgent}
                >
                  Create Another
                </Button>
                <Button
                  onClick={handleConfigureAgent}
                  disabled={isSavingAgent}
                  isLoading={isSavingAgent}
                >
                  {isSavingAgent ? "Saving..." : "Save Agent"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* COMPLETE STEP - SHOW EMBED CODE */}
          {step === "complete" && generatedAgentId && (
            <div className="space-y-6">
              <div className="text-center space-y-4">
                <div className="w-20 h-20 bg-green-100 dark:bg-green-900/20 rounded-full flex items-center justify-center mx-auto">
                  <Check className="w-10 h-10 text-green-600 dark:text-green-400" />
                </div>
                <h2 className="text-3xl font-bold">Your Agent is Ready!</h2>
                <p className="text-muted-foreground max-w-md mx-auto">
                  Copy the embed code below and paste it into your website's
                  HTML, just before the closing <code>&lt;/body&gt;</code> tag.
                </p>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Embed Code</CardTitle>
                  <CardDescription>
                    Add this script tag to your website
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="relative">
                    <pre className="bg-slate-900 dark:bg-slate-950 text-slate-100 p-4 rounded-lg overflow-x-auto text-sm">
                      <code>{`<script 
  src="${typeof window !== "undefined" ? window.location.origin : ""}/embed.js" 
  data-agent-id="${generatedAgentId}"
  data-primary-color="#2563eb"
></script>`}</code>
                    </pre>
                    <Button
                      size="sm"
                      variant="outline"
                      className="absolute top-2 right-2"
                      onClick={handleCopyEmbedCode}
                    >
                      {copied ? (
                        <>
                          <CheckCheck className="h-4 w-4 mr-2" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 mr-2" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>

                  <div className="space-y-2 text-sm">
                    <p className="font-medium">Customization Options:</p>
                    <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                      <li>
                        <code className="bg-muted px-1 py-0.5 rounded">
                          data-primary-color
                        </code>{" "}
                        - Set widget color (default: #2563eb)
                      </li>
                      <li>
                        <code className="bg-muted px-1 py-0.5 rounded">
                          data-position
                        </code>{" "}
                        - Widget position: "bottom-right", "bottom-left"
                        (default: bottom-right)
                      </li>
                      <li>
                        <code className="bg-muted px-1 py-0.5 rounded">
                          data-greeting
                        </code>{" "}
                        - Custom greeting message
                      </li>
                    </ul>
                  </div>
                </CardContent>
              </Card>

              <div className="flex justify-center gap-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setStep("input");
                    setUrl("");
                    setAnalysisResult(null);
                    setProgressIndex(0);
                    setCurrentJobId(null);
                    setGeneratedAgentId(null);
                  }}
                >
                  Create Another Agent
                </Button>
                <Button onClick={() => router.push("/dashboard")}>
                  Go to Dashboard
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CreateAgentPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <CreateAgentPageContent />
    </Suspense>
  );
}
=======
"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Bot, Check, Loader2, AlertCircle } from "lucide-react";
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
  const urlFromParam = searchParams.get("url");

  const [step, setStep] = React.useState<"input" | "generating" | "settings">(
    "input"
  );
  const [url, setUrl] = React.useState(urlFromParam || "");
  const [selectedRole, setSelectedRole] = React.useState<AgentRole>(
    AGENT_ROLES[0].id
  );
  const [progressIndex, setProgressIndex] = React.useState(0);
  const [error, setError] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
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

  // Cleanup polling interval on unmount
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
    const maxAttempts = 60; // Poll for up to 5 minutes (60 × 5 seconds)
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

          // Update progress indicator based on job progress
          if (progress !== undefined) {
            const stepIndex = Math.floor(
              (progress / 100) * PROGRESS_STEPS.length
            );
            setProgressIndex(Math.min(stepIndex, PROGRESS_STEPS.length - 1));
            console.log(
              `Progress: ${progress}% - Step ${stepIndex + 1}/${PROGRESS_STEPS.length
              }`
            );
          } else if (status === "running") {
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
                "Job is taking too long to complete. Please try again with fewer pages."
              );
            }
            // Continue polling (interval will call this function again)
          } else if (status === "canceled") {
            // 🚫 Job was canceled
            throw new Error("Job was canceled");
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
        setError(errorMessage);
        setIsLoading(false);
        setStep("input");
      }
    };

    // Start polling immediately, then every 5 seconds
    poll();
    pollingIntervalRef.current = setInterval(poll, 5000);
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
          maxPages: 5, // Reduced from 50 to 5 for faster generation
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
      }
    } catch (error) {
      console.error("Error canceling job:", error);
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
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-violet-600 dark:from-blue-400 dark:to-violet-400">
              Create New Agent
            </h1>
            <p className="text-lg text-muted-foreground max-w-md mx-auto">
              Enter your website URL. We'll crawl it and generate a custom trained AI agent in minutes.
            </p>
          </div>

          <Card className="border-border/50 shadow-2xl shadow-blue-500/10 bg-card/80 backdrop-blur-sm overflow-hidden p-2">
            <CardContent className="p-8 space-y-8">
              <div className="space-y-4">
                <div className="space-y-2 text-left">
                  <label htmlFor="website-url" className="text-sm font-medium ml-1">
                    Website URL
                  </label>
                  <div className="relative">
                    <Input
                      id="website-url"
                      placeholder="https://"
                      value={url}
                      onChange={(e) => {
                        setUrl(e.target.value);
                        if (error) setError("");
                      }}
                      className="h-14 pl-6 text-lg bg-secondary/30 border-border/50 focus:ring-2 focus:ring-blue-500/20 rounded-xl"
                      disabled={isLoading}
                      autoFocus
                    />
                    {error && (
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center text-sm text-red-500 bg-red-50 dark:bg-red-900/20 px-3 py-1 rounded-full">
                        <AlertCircle className="h-4 w-4 mr-1.5" />
                        {error}
                      </div>
                    )}
                  </div>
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
                          "relative flex items-center space-x-3 rounded-xl border border-border p-4 cursor-pointer transition-all duration-200 hover:border-blue-500/30 hover:bg-blue-500/5",
                          selectedRole === role.id ? "border-blue-500 bg-blue-500/5 ring-1 ring-blue-500" : "bg-card"
                        )}
                      >
                        <RadioGroupItem value={role.id} id={role.id} className="sr-only" />
                        <div className={cn("flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-colors",
                          selectedRole === role.id ? "bg-blue-600 text-white" : "bg-secondary text-muted-foreground"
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
                className="w-full h-14 text-lg font-bold shadow-lg shadow-blue-600/25 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white transition-all duration-300 hover:scale-[1.01]"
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
        <div className="w-full max-w-md space-y-8 text-center">
          <div className="relative w-24 h-24 mx-auto">
            <div className="absolute inset-0 bg-blue-500/20 rounded-full animate-ping" />
            <div className="relative bg-card border border-border shadow-2xl rounded-full w-full h-full flex items-center justify-center">
              <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-bold tracking-tight">Scanning Website</h2>
            <p className="text-muted-foreground">Analyzing {url}</p>
          </div>

          <div className="w-full bg-secondary/50 rounded-full h-2 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-600 to-violet-600 transition-all duration-500 ease-out"
              style={{ width: `${((progressIndex + 1) / PROGRESS_STEPS.length) * 100}%` }}
            />
          </div>

          <div className="space-y-3">
            {PROGRESS_STEPS.map((text, index) => (
              <div key={index} className={cn("flex items-center gap-3 transition-opacity duration-300",
                index === progressIndex ? "opacity-100 scale-105" : "opacity-40 scale-95"
              )}>
                <div className={cn("w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border",
                  index < progressIndex ? "bg-green-500 border-green-500 text-white" :
                    index === progressIndex ? "bg-blue-600 border-blue-600 text-white animate-pulse" : "border-border text-muted-foreground"
                )}>
                  {index < progressIndex ? <Check className="w-3 h-3" /> : index + 1}
                </div>
                <span className={cn("text-sm font-medium", index === progressIndex ? "text-blue-600" : "text-muted-foreground")}>
                  {text}
                </span>
              </div>
            ))}
          </div>

          <Button variant="ghost" className="text-muted-foreground hover:text-red-500" onClick={handleCancelJob}>
            Cancel Process
          </Button>
        </div>
      )}

      {/* Step 3: Settings/Success */}
      {step === "settings" && analysisResult && (
        <div className="w-full max-w-4xl space-y-8">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400 mb-4 animate-in zoom-in spin-in-12 duration-500">
              <Check className="w-8 h-8" />
            </div>
            <h2 className="text-3xl font-bold">Agent Ready!</h2>
            <p className="text-muted-foreground">We've successfully trained your agent on {url}</p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <Card className="bg-gradient-to-br from-blue-600 to-violet-700 text-white border-none shadow-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bot className="w-5 h-5" /> Agent Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <p className="text-blue-100 text-sm">Pages Processed</p>
                    <p className="text-3xl font-bold">{analysisResult.pagesProcessed || analysisResult.pagesScraped || 0}</p>
                  </div>
                  <div>
                    <p className="text-blue-100 text-sm">Skills Learned</p>
                    <p className="text-3xl font-bold">{SUGGESTED_FUNCTIONS.length}</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-blue-100 text-sm font-medium">Core Competencies</p>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED_FUNCTIONS.slice(0, 4).map(f => (
                      <span key={f} className="px-2 py-1 rounded bg-white/10 text-xs font-medium border border-white/10">{f}</span>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/50 bg-card shadow-sm h-full flex flex-col justify-center">
              <CardContent className="p-8 space-y-6">
                <div className="space-y-2">
                  <h3 className="font-semibold text-lg">What's Next?</h3>
                  <p className="text-sm text-muted-foreground">Your agent is live in sandbox mode. You can now customize its behavior, add more knowledge, or integrate it into your site.</p>
                </div>
                <div className="flex flex-col gap-3">
                  <Button
                    className="w-full h-11 bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-500/20"
                    disabled={isLoading}
                    onClick={async () => {
                      setIsLoading(true);
                      try {
                        const { createAgentJson } = await import("@/lib/actions/agents");
                        const res = await createAgentJson({
                          name: `Agent for ${url.replace(/^https?:\/\//, '').split('/')[0]}`,
                          url: url,
                          role: selectedRole,
                          tone: "helpful", // default
                        });

                        if (res.success && res.agentId) {
                          // Redirect to agent config
                          window.location.href = `/dashboard/agent/${res.agentId}`;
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
                    {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                    Configure Agent <ArrowRight className="w-4 h-4 ml-2" />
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
>>>>>>> origin/staging
