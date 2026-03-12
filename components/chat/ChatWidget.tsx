"use client";

import { useChat } from "@ai-sdk/react";
import { useState, useRef, useEffect } from "react";
import { Send, X, MessageCircle, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import { ShiningText } from "@/components/ui/ShiningText";
import { ActionButton } from "./ActionButton";
import { MessageImage } from "./MessageImage";
import { ButtonAction, PageImage } from "@/lib/types/extractions";

interface ChatWidgetProps {
  agentId?: string;
  websiteUrl?: string;
  primaryColor?: string;
  title?: string;
  logoUrl?: string;
  welcomeMessage?: string;
  isOpen?: boolean;
  showWarning?: boolean;
  customErrorMessage?: string;
}

export function ChatWidget({
  agentId,
  websiteUrl,
  primaryColor = "#2563eb",
  title = "Alenta AI",
  logoUrl,
  welcomeMessage,
  isOpen: propIsOpen,
  showWarning = false,
  customErrorMessage,
}: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(propIsOpen || false);
  const [input, setInput] = useState("");
  const [faviconError, setFaviconError] = useState(false);

  const getFaviconUrl = (url: string) => {
    try {
      const parsedUrl = new URL(url);
      return `https://www.google.com/s2/favicons?domain=${parsedUrl.hostname}&sz=64`;
    } catch {
      return "";
    }
  };

  const extractedFaviconUrl = websiteUrl ? getFaviconUrl(websiteUrl) : "";

  // Sync internal state with prop if it changes
  useEffect(() => {
    if (propIsOpen !== undefined) {
      setIsOpen(propIsOpen);
    }
  }, [propIsOpen]);

  // [Task 6.4] Buttons/images per message ID.
  // Populated in two phases:
  //   Phase 1 (fast): stream metadata (2: SSE data parts) — arrives while AI is typing
  //   Phase 2 (accurate): response-parsed result from /api/v2/chat/actions in onFinish
  const [messageActions, setMessageActions] = useState<Map<string, { buttons: ButtonAction[]; images: PageImage[] }>>(new Map());

  // Track all image URLs shown so far — prevents repeating images on follow-ups
  const shownImageUrlsRef = useRef<Set<string>>(new Set());

  // [Task 6.4] Track the ID of the currently-streaming assistant message
  // Used to correlate stream metadata with the right message entry.
  const streamingMsgIdRef = useRef<string | null>(null);

  // AI SDK v4 useChat - simplified configuration
  const { messages, setMessages, isLoading, error, data: streamData, append, reload } = useChat({
    api: "/api/v2/chat",
    body: {
      agentId,
      websiteUrl,
    },
    onError: (err: Error) => {
      console.error("Chat error:", err);
    },
    onFinish: async (message) => {
      // Only fetch UI actions for assistant messages
      if (message.role !== 'assistant' || !websiteUrl) return;

      try {
        // Get the last user query for intent detection
        const lastUserMessage = messages
          .filter(m => m.role === 'user')
          .slice(-1)[0]?.content ?? '';

        const response = await fetch('/api/v2/chat/actions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentId,
            websiteUrl,
            query: lastUserMessage,
            // Task 6.3: send the AI's full response text for response parsing
            assistantResponse: message.content,
            // Pass already-shown image URLs so we don't repeat them
            shownImageUrls: Array.from(shownImageUrlsRef.current),
          }),
        });

        const actionData = await response.json();

        // [Task 6.4] Phase 2: ALWAYS update messageActions with the response-parsed
        // result, even if empty — this clears any stale Phase 1 (stream) buttons
        // when the AI's response indicates nothing should be shown.
        (actionData.images ?? []).forEach((img: PageImage) => {
          if (img.src) shownImageUrlsRef.current.add(img.src);
        });

        setMessageActions(prev => {
          const next = new Map(prev);
          next.set(message.id, {
            buttons: actionData.buttons ?? [],
            images: actionData.images ?? [],
          });
          return next;
        });
      } catch (err) {
        console.error('Failed to fetch actions:', err);
      }
    },
  });

  // [Task 6.4] Phase 1a: Track which message is currently streaming
  // When isLoading becomes true and the last message is assistant, capture its id.
  useEffect(() => {
    if (isLoading) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg?.role === 'assistant') {
        streamingMsgIdRef.current = lastMsg.id;
      }
    } else {
      // Streaming done — clear the ref (onFinish will have taken over)
      streamingMsgIdRef.current = null;
    }
  }, [isLoading, messages]);

  // [Task 6.4] Phase 1b: Consume structured metadata from the SSE stream.
  // The backend sends buttons/images in a 2: data part at stream start.
  // We eagerly apply them so the user sees action buttons while AI is still typing.
  useEffect(() => {
    if (!streamData || streamData.length === 0) return;

    // Find the most recent metadata packet in the accumulated stream data
    const latestMeta = [...streamData]
      .reverse()
      .find((d): d is Record<string, any> =>
        typeof d === 'object' && d !== null && (d as any).type === 'metadata'
      );

    if (!latestMeta) return;

    const msgId = streamingMsgIdRef.current;
    if (!msgId) return;

    const streamButtons: ButtonAction[] = latestMeta.buttons ?? [];
    const streamImages: PageImage[] = latestMeta.images ?? [];

    if (streamButtons.length === 0 && streamImages.length === 0) return;

    // Only set Phase 1 data if Phase 2 hasn't already refined this message.
    // This prevents a race where stream data arrives after onFinish fires.
    setMessageActions(prev => {
      if (prev.has(msgId)) return prev; // Phase 2 already set — don't overwrite
      const next = new Map(prev);
      next.set(msgId, { buttons: streamButtons, images: streamImages });
      return next;
    });
  }, [streamData]);

  const [showPreviewNotice, setShowPreviewNotice] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, showPreviewNotice]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    if (customErrorMessage) {
      setMessages([
        ...messages,
        { id: Date.now().toString(), role: "user", content: input },
      ]);
      setInput("");
      setShowPreviewNotice(true);
      return;
    }

    append({ role: "user", content: input });
    setInput("");
    setShowPreviewNotice(false);
  };

  const bgPrimary = { backgroundColor: primaryColor };

  return (
    <div
      className={cn(
        "fixed bottom-6 right-6 z-50 flex flex-col items-end font-sans",
        !isOpen && "pointer-events-none"
      )}
    >
      {/* Chat Window */}
      <div
        className={cn(
          "bg-white dark:bg-slate-900 shadow-2xl rounded-2xl overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] origin-bottom-right mb-4 border border-slate-200 dark:border-slate-800 pointer-events-auto flex flex-col",
          isOpen
            ? "w-[380px] h-[min(600px,85vh)] opacity-100 scale-100 translate-y-0"
            : "w-[380px] h-0 opacity-0 scale-95 translate-y-4"
        )}
      >
        {/* Header */}
        <div
          className="p-4 flex items-center justify-between text-white shrink-0"
          style={bgPrimary}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center overflow-hidden shrink-0">
              {logoUrl && !faviconError ? (
                <img
                  src={logoUrl}
                  alt={title}
                  className="w-5 h-5 object-contain"
                  onError={() => setFaviconError(true)}
                />
              ) : extractedFaviconUrl && !faviconError ? (
                <img
                  src={extractedFaviconUrl}
                  alt={title}
                  className="w-5 h-5 object-contain"
                  onError={() => setFaviconError(true)}
                />
              ) : (
                <MessageCircle className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="font-bold text-sm leading-tight">{title}</h3>
              <div className="flex items-center gap-1 opacity-80 current-status">
                <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></span>
                <span className="text-[10px] uppercase font-semibold tracking-wider">Online</span>
              </div>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="p-1 hover:bg-white/20 rounded-full transition-colors"
          >
            <ChevronDown className="w-5 h-5 transition-transform hover:scale-110" />
          </button>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 bg-slate-50 dark:bg-slate-950/50 space-y-4 scroll-smooth custom-scrollbar">
          <style>{`
            .custom-scrollbar::-webkit-scrollbar {
              width: 5px;
            }
            .custom-scrollbar::-webkit-scrollbar-track {
              background: transparent;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb {
              background: rgba(0, 0, 0, 0.1);
              border-radius: 10px;
            }
            .dark .custom-scrollbar::-webkit-scrollbar-thumb {
              background: rgba(255, 255, 255, 0.1);
            }
          `}</style>
          {messages.length === 0 && (
            <div className="text-center text-slate-500 mt-10 px-4">
              <p className="mb-2 font-medium">{welcomeMessage || "Hi! How can I help you today?"}</p>
              <p className="text-xs opacity-70">
                Ask me anything about {title}.
              </p>
            </div>
          )}

          {showWarning && (
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/50 rounded-xl p-3 text-[11px] text-amber-800 dark:text-amber-200 shadow-sm animate-in fade-in slide-in-from-top-1">
              <div className="flex items-center gap-2 font-bold mb-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                INDEXING IN PROGRESS
              </div>
              The agent doesn't have full context yet as scraping is still ongoing, but you can try it now!
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                "flex w-full",
                m.role === "user" ? "justify-end" : "justify-start"
              )}
            >
              {/* Avatar for Assistant */}
              {m.role !== "user" && (
                <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex-shrink-0 mr-2 flex items-center justify-center overflow-hidden">
                  {logoUrl ? (
                    <img src={logoUrl} alt="AI" className="w-full h-full object-cover" />
                  ) : (
                    <MessageCircle className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  )}
                </div>
              )}

              <div
                className={cn(
                  "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm",
                  m.role === "user"
                    ? "text-white rounded-br-none"
                    : "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-none assistant-message"
                )}
                style={m.role === "user" ? bgPrimary : {}}
              >
                {m.role === "user" ? (
                  m.content
                ) : (
                  <ReactMarkdown
                    components={{
                      p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                      strong: ({ children }) => <strong className="font-bold text-inherit">{children}</strong>,
                      ul: ({ children }) => <ul className="list-disc ml-4 mb-2">{children}</ul>,
                      ol: ({ children }) => <ol className="list-decimal ml-4 mb-2">{children}</ol>,
                      li: ({ children }) => <li className="mb-1">{children}</li>,
                    }}
                  >
                    {m.content}
                  </ReactMarkdown>
                )}
              </div>

              {/* Buttons and images rendered OUTSIDE the bubble, full-width below it */}
              {m.role === 'assistant' && (() => {
                const actions = messageActions.get(m.id);
                if (!actions) return null;
                const hasButtons = (actions.buttons?.length ?? 0) > 0;
                const hasImages = (actions.images?.length ?? 0) > 0;
                if (!hasButtons && !hasImages) return null;

                return (
                  <div className="mt-2 ml-10 space-y-3 animate-in fade-in slide-in-from-bottom-1 duration-300 max-w-[80%]">
                    {/* Action buttons */}
                    {hasButtons && (
                      <div className="flex flex-wrap gap-2">
                        {actions.buttons!.map((button: ButtonAction, idx: number) => (
                          <ActionButton
                            key={idx}
                            button={button}
                            primaryColor={primaryColor}
                          />
                        ))}
                      </div>
                    )}
                    {/* Images — full chat width, max-height capped */}
                    {hasImages && (
                      <div className="grid grid-cols-2 gap-2">
                        {actions.images!.map((image: PageImage, idx: number) => (
                          <MessageImage key={idx} image={image} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ))}

          {isLoading && (messages.length === 0 || messages[messages.length - 1].role !== 'assistant' || !messages[messages.length - 1].content) && (
            <div className="flex w-full justify-start">
              <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex-shrink-0 mr-2 flex items-center justify-center overflow-hidden">
                {logoUrl ? (
                  <img src={logoUrl} alt="AI" className="w-full h-full object-cover" />
                ) : (
                  <MessageCircle className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                )}
              </div>
              <ShiningText text={`${title} is thinking...`} />
            </div>
          )}

          {(error || showPreviewNotice) && (
            <div className={cn(
              "flex items-center justify-center text-center px-4 mt-4",
              customErrorMessage
                ? "text-white/90 text-sm font-medium"
                : "text-red-500 text-xs gap-2"
            )}>
              <span>{customErrorMessage || "Something went wrong. Please try again."}</span>
              {!customErrorMessage && (
                <button
                  onClick={() => reload()}
                  className="underline hover:text-red-600"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 h-[84px] shrink-0">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              className="flex-1 bg-slate-100 dark:bg-slate-800 p-3 rounded-full text-sm outline-none focus:ring-2 focus:ring-blue-500/50 text-slate-900 dark:text-white transition-all pl-4"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask ${title} anything...`}
              disabled={isLoading}
              style={{
                boxShadow: input ? `0 0 0 1px ${primaryColor}20` : undefined,
              }}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="p-3 rounded-full text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition-all transform active:scale-95 shrink-0"
              style={bgPrimary}
            >
              <Send className="w-4 h-4 ml-0.5" />
            </button>
          </form>
        </div>
      </div>

      {/* Floating Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 rounded-full shadow-2xl flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-all duration-300 pointer-events-auto"
        style={bgPrimary}
      >
        {isOpen ? (
          <X className="w-6 h-6" />
        ) : logoUrl ? (
          <div className="w-full h-full rounded-full overflow-hidden p-0.5">
            <img
              src={logoUrl || ''}
              alt="Chat"
              className="w-full h-full object-cover rounded-full"
            />
          </div>
        ) : (
          <MessageCircle className="w-7 h-7" />
        )}
      </button>
    </div>
  );
}
