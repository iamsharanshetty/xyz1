"use client";

import { useChat } from "@ai-sdk/react";
import { useState, useRef, useEffect, useMemo } from "react";
import { Send, X, MessageCircle, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import { ShiningText } from "@/components/ui/ShiningText";
import { ActionButton } from "./ActionButton";
import { MessageImage } from "./MessageImage";
import { deduplicateButtons } from "@/lib/utils/actions";
import { ButtonAction, PageImage } from "@/lib/types/extractions";
import { getDisplayImageSrc } from "@/lib/utils/imageProxy";
import { AppointmentFormCard } from "./AppointmentFormCard";
import { hexToHsl } from "@/lib/utils/colors";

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
  const [lightboxImage, setLightboxImage] = useState<PageImage | null>(null);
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

  useEffect(() => {
    if (propIsOpen !== undefined) {
      setIsOpen(propIsOpen);
    }
  }, [propIsOpen]);

  // Buttons/images per message ID
  const [messageActions, setMessageActions] = useState<
    Map<string, { 
      buttons: ButtonAction[]; 
      images: PageImage[]; 
      showAppointmentForm?: boolean; 
      calendarUrl?: string;
    }>
  >(new Map());

  // Track dismissed appointment forms so user can close them
  const [dismissedForms, setDismissedForms] = useState<Set<string>>(new Set());

  // Session-level guard: once the appointment form or booking button has been shown, we never show it again
  const bookingFormShownRef = useRef<boolean>(false);

  // Refs for appointment-related metadata from stream
  const conversationIdRef = useRef<string>('');
  const appointmentEnabledRef = useRef<boolean>(false);
  const appointmentServiceNameRef = useRef<string>('');
  const calendarUrlRef = useRef<string | undefined>(undefined);
  const processedDataCountRef = useRef<number>(0);

  // Track shown image URLs — prevents repeating images on follow-ups
  const shownImageUrlsRef = useRef<Set<string>>(new Set());

  // Track the ID of the currently-streaming assistant message
  const streamingMsgIdRef = useRef<string | null>(null);

  // AI SDK v4 useChat
  const { messages, setMessages, status, error, data: streamData, append, reload } = useChat({
    api: "/api/v2/chat",
    body: { agentId, websiteUrl },
    onError: (err: Error) => {
      console.error("Chat error:", err);
    },
    onFinish: async (message) => {
      if (message.role !== "assistant" || !websiteUrl) return;

      try {
        const lastUserMessage =
          messages.filter((m) => m.role === "user").slice(-1)[0]?.content ?? "";

        // ── KEYWORD TRIGGER: auto-show appointment form ──
        if (message.content.toLowerCase().includes('appointment') && 
            !bookingFormShownRef.current) {
            
            bookingFormShownRef.current = true;
            setMessageActions(prev => {
                const next = new Map(prev);
                const existing = next.get(message.id) || { buttons: [], images: [] };
                next.set(message.id, {
                    ...existing,
                    showAppointmentForm: true,
                    calendarUrl: calendarUrlRef.current
                });
                return next;
            });
        }

        const response = await fetch("/api/v2/chat/actions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            agentId,
            websiteUrl,
            query: lastUserMessage,
            assistantResponse: message.content,
            shownImageUrls: Array.from(shownImageUrlsRef.current),
          }),
        });

        const actionData = await response.json();

        (actionData.images ?? []).forEach((img: PageImage) => {
          if (img.src) shownImageUrlsRef.current.add(img.src);
        });

        setMessageActions((prev) => {
          const next = new Map(prev);
          next.set(message.id, {
            buttons: actionData.buttons ?? [],
            images: actionData.images ?? [],
          });
          return next;
        });
      } catch (err) {
        console.error("Failed to fetch actions:", err);
      }
    },
  });

  // Derive the most recent images to display in the external strip
  const currentImages = useMemo<PageImage[]>(() => {
    const assistantMsgs = messages.filter((m) => m.role === "assistant");
    for (let i = assistantMsgs.length - 1; i >= 0; i--) {
      const actions = messageActions.get(assistantMsgs[i].id);
      if (actions?.images?.length) return actions.images;
    }
    return [];
  }, [messages, messageActions]);

  // Phase 1a: Track streaming message ID
  useEffect(() => {
    if (status !== 'ready') {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg?.role === "assistant") {
        streamingMsgIdRef.current = lastMsg.id;
      }
    } else {
      streamingMsgIdRef.current = null;
    }
  }, [status, messages]);

  // Phase 1b: Consume stream metadata (buttons/images sent in 2: data parts)
  useEffect(() => {
    if (!streamData || streamData.length === 0) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const newItems = [...streamData].slice(processedDataCountRef.current);
    if (newItems.length === 0) return;
    processedDataCountRef.current = streamData.length;

    for (const data of newItems as any[]) {
      if (!data || typeof data !== "object") continue;

      if (data.type === "metadata") {
        if (data.conversationId) conversationIdRef.current = data.conversationId;
        if (typeof data.appointmentEnabled === 'boolean') {
          appointmentEnabledRef.current = data.appointmentEnabled;
        }
        if (data.appointmentServiceName) appointmentServiceNameRef.current = data.appointmentServiceName;
        if (data.calendarUrl) calendarUrlRef.current = data.calendarUrl;
      }

      if (data.type === 'usage' && data.uiAction) {
        const msgId = streamingMsgIdRef.current;
        if (!msgId) continue;

        if (data.uiAction === 'show_appointment_form') {
          if (bookingFormShownRef.current) continue;
          bookingFormShownRef.current = true;
          setMessageActions((prev) => {
            const next = new Map(prev);
            const existing = next.get(msgId) || { buttons: [], images: [] };
            next.set(msgId, { 
              ...existing, 
              showAppointmentForm: true, 
              calendarUrl: data.calendarUrl || calendarUrlRef.current 
            });
            return next;
          });
        }
      }

      if (data.type === "metadata" && (data.buttons || data.images)) {
        const msgId = streamingMsgIdRef.current;
        if (!msgId) continue;

        const streamButtons: ButtonAction[] = data.buttons ?? [];
        const streamImages: PageImage[] = data.images ?? [];

        setMessageActions((prev) => {
          if (prev.has(msgId) && prev.get(msgId)?.buttons.length && prev.get(msgId)?.images.length) return prev;
          const next = new Map(prev);
          const existing = next.get(msgId) || { buttons: [], images: [] };
          next.set(msgId, { 
            ...existing,
            buttons: streamButtons.length ? streamButtons : existing.buttons, 
            images: streamImages.length ? streamImages : existing.images 
          });
          return next;
        });
      }
    }
  }, [streamData]);

  // Check if primary color is light
  const isEffectivelyLight = useMemo(() => {
    try {
      const [, , l] = hexToHsl(primaryColor);
      return l > 65;
    } catch {
      return false;
    }
  }, [primaryColor]);

  const [showPreviewNotice, setShowPreviewNotice] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) scrollToBottom();
  }, [messages, isOpen, showPreviewNotice]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isChatLoading = status !== 'ready';
    if (!input.trim() || isChatLoading) return;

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
      {/* ── Chat Window ──────────────────────────────────────────────────── */}
      <div
        className={cn(
          "bg-white dark:bg-slate-900 shadow-2xl rounded-2xl overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] origin-bottom-right mb-3 border border-slate-200 dark:border-slate-800 pointer-events-auto flex flex-col",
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
                <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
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
            .custom-scrollbar::-webkit-scrollbar { width: 5px; }
            .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
            .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.1); border-radius: 10px; }
            .dark .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); }
          `}</style>

          {messages.length === 0 && (
            <div className="text-center text-slate-500 mt-10 px-4">
              <p className="mb-2 font-medium">{welcomeMessage || "Hi! How can I help you today?"}</p>
              <p className="text-xs opacity-70">Ask me anything about {title}.</p>
            </div>
          )}

          {showWarning && (
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/50 rounded-xl p-3 text-[11px] text-amber-800 dark:text-amber-200 shadow-sm animate-in fade-in slide-in-from-top-1">
              <div className="flex items-center gap-2 font-bold mb-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                INDEXING IN PROGRESS
              </div>
              The agent doesn&apos;t have full context yet as data extraction is still ongoing, but you can try it now!
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className="flex flex-col w-full mb-4 last:mb-0">
              {/* Bubble row */}
              <div
                className={cn(
                  "flex w-full",
                  m.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                {/* Avatar */}
                {m.role !== "user" && (
                  <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex-shrink-0 mr-2 flex items-center justify-center overflow-hidden">
                    {logoUrl ? (
                      <img src={logoUrl} alt="AI" className="w-full h-full object-cover" />
                    ) : (
                      <MessageCircle className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    )}
                  </div>
                )}

                {/* Text card */}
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
              </div>

              {/* Action buttons, Appointment form, or Calendar widget */}
              {m.role === "assistant" && (() => {
                const actions = messageActions.get(m.id);
                const hasButtons = (actions?.buttons?.length ?? 0) > 0;
                const isFormDismissed = dismissedForms.has(m.id);
                const hasBookingAction = actions?.showAppointmentForm && !isFormDismissed;

                if (!hasButtons && !hasBookingAction) return null;

                return (
                  <div className="mt-2 ml-10 flex flex-col gap-2 max-w-[90%] animate-in fade-in slide-in-from-bottom-1 duration-300">
                    {/* Buttons */}
                    {hasButtons && (
                      <div className="flex flex-wrap gap-2">
                        {deduplicateButtons(actions!.buttons!).map((button, idx) => (
                          <ActionButton
                            key={idx}
                            button={button}
                            primaryColor={primaryColor}
                          />
                        ))}
                      </div>
                    )}

                    {/* Appointment Form or Calendar */}
                    {hasBookingAction && (
                      <div className="w-full mt-2">
                        {actions?.calendarUrl ? (
                          <div className="relative w-full rounded-xl border border-slate-200 dark:border-slate-700 shadow-lg overflow-hidden bg-white dark:bg-slate-800">
                            <button 
                                onClick={() => setDismissedForms(prev => new Set([...prev, m.id]))}
                                className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/40 text-white/70 hover:text-white backdrop-blur-md transition-colors"
                            >
                                <X size={14} />
                            </button>
                            <iframe 
                                src={actions.calendarUrl} 
                                className="w-full h-[400px] border-0"
                                title="Book Appointment"
                            />
                          </div>
                        ) : (
                          <AppointmentFormCard
                            agentId={agentId!}
                            conversationId={conversationIdRef.current}
                            agentName={title}
                            theme={{
                              primaryColor: primaryColor,
                              secondaryColor: primaryColor,
                              surfaceColor: 'rgba(0,0,0,0.03)',
                              textColor: isEffectivelyLight ? '#1a1a2e' : '#ffffff',
                              mutedTextColor: isEffectivelyLight ? 'rgba(30,30,60,0.55)' : 'rgba(255,255,255,0.45)',
                              accentGradient: `linear-gradient(135deg, ${primaryColor}, ${primaryColor}cc)`,
                              glassColor: isEffectivelyLight
                                  ? 'rgba(255,255,255,0.95)'
                                  : 'rgba(15,15,30,0.9)',
                            }}
                            serviceName={appointmentServiceNameRef.current || 'Appointment'}
                            onDismiss={() => setDismissedForms(prev => new Set([...prev, m.id]))}
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ))}

          {status !== 'ready' &&
            (messages.length === 0 ||
              messages[messages.length - 1].role !== "assistant" ||
              !messages[messages.length - 1].content) && (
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
            <div
              className={cn(
                "flex items-center justify-center text-center px-4 mt-4",
                customErrorMessage
                  ? "text-white/90 text-sm font-medium"
                  : "text-red-500 text-xs gap-2"
              )}
            >
              <span>{customErrorMessage || "Something went wrong. Please try again."}</span>
              {!customErrorMessage && (
                <button onClick={() => reload()} className="underline hover:text-red-600">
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
              disabled={status !== 'ready'}
              style={{ boxShadow: input ? `0 0 0 1px ${primaryColor}20` : undefined }}
            />
            <button
              type="submit"
              disabled={status !== 'ready' || !input.trim()}
              className="p-3 rounded-full text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition-all transform active:scale-95 shrink-0"
              style={bgPrimary}
            >
              <Send className="w-4 h-4 ml-0.5" />
            </button>
          </form>
        </div>
      </div>

      {/* ── Image strip — OUTSIDE the chat window ────────────────────────────
           Sits between the chat box and the toggle button.
           Spans the full chat width, scrolls horizontally.
           Each thumbnail is clickable — opens the lightbox.                */}
      {isOpen && currentImages.length > 0 && (
        <div className="w-[380px] mb-3 pointer-events-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center gap-2 px-0.5 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              📷 Photos
            </span>
            <span className="text-[10px] text-slate-400">
              · {currentImages.length} image{currentImages.length > 1 ? "s" : ""} · tap to expand
            </span>
          </div>

          <div className="relative">
            <div
              className="flex gap-3 overflow-x-auto pb-1"
              style={{ scrollbarWidth: "none" }}
            >
              {currentImages.filter(img => img.type !== 'logo').map((image, idx) => (
                <button
                  key={idx}
                  className="shrink-0 w-40 rounded-xl overflow-hidden shadow-lg cursor-zoom-in hover:scale-[1.04] hover:shadow-xl transition-all duration-200 active:scale-95 focus:outline-none focus:ring-2 focus:ring-white/70"
                  onClick={() => setLightboxImage(image)}
                  aria-label={image.alt || image.title || `Photo ${idx + 1}`}
                >
                  <MessageImage image={image} hideCaption={true} className="w-full aspect-[4/3] object-cover object-center bg-black/10" />
                </button>
              ))}
            </div>
            {/* Right-edge fade scroll hint */}
            {currentImages.length > 1 && (
              <div className="pointer-events-none absolute right-0 top-0 bottom-1 w-10 bg-gradient-to-l from-slate-100/90 dark:from-slate-900/90 to-transparent" />
            )}
          </div>
        </div>
      )}

      {/* ── Lightbox dialog ──────────────────────────────────────────────── */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => setLightboxImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.alt || lightboxImage.title || "Image preview"}
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />

          {/* Image container */}
          <div
            className="relative z-10 max-w-[90vw] max-h-[85vh] flex flex-col items-center animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button */}
            <button
              className="absolute -top-10 right-0 text-white/80 hover:text-white transition-colors p-1"
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
            >
              <X className="w-6 h-6" />
            </button>

            {/* Full image */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={getDisplayImageSrc(lightboxImage.src)}
              alt={lightboxImage.alt || lightboxImage.title || ""}
              className="max-w-full max-h-[80vh] object-contain rounded-xl shadow-2xl"
            />

            {/* Caption */}
            {(lightboxImage.alt || lightboxImage.title) && (
              <p className="mt-3 text-white/80 text-sm text-center max-w-xs truncate">
                {lightboxImage.alt || lightboxImage.title}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── Floating Toggle Button ────────────────────────────────────────── */}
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
              src={logoUrl || ""}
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
