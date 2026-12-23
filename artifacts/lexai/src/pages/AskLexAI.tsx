import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  ShieldAlert,
  BookOpenText,
  ExternalLink,
  Loader2,
  Info,
  CheckCircle2,
  RotateCcw,
  Search,
  Scale,
  FileSearch,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Square,
  Send,
  Trash2,
  User,
} from "lucide-react";
import {
  askLegalQuestion,
  getListLegalSourcesQueryOptions,
  type AskLegalResponse,
  type LegalRetrievalFilters,
  type VerifiedCitation,
} from "@workspace/api-client-react";
import { AiOrb } from "@/components/lexai/AiOrb";
import { MarkdownRenderer } from "@/components/lexai/MarkdownRenderer";
import { PageHeader } from "@/components/lexai/PageHeader";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

type RetrievalStage = "retrieving" | "reranking" | "generating" | null;

interface ConversationTurn {
  id: string;
  question: string;
  mode: "citizen" | "lawyer";
  result?: AskLegalResponse;
  error?: string;
}

const STAGE_STEPS: Array<{ id: Exclude<RetrievalStage, null>; label: string }> = [
  { id: "retrieving", label: "Searching statutes" },
  { id: "reranking", label: "Verifying provisions" },
  { id: "generating", label: "Drafting analysis" },
];

const SUGGESTED_QUESTIONS = [
  "My landlord has refused to return my security deposit.",
  "What is the legal notice period for a Section 138 cheque bounce?",
  "What rights do consumers have for defective goods under Indian law?",
  "Essential clauses in a startup founders' IP assignment agreement.",
];

const formatModeLabel = (mode: string) =>
  mode === "lawyer" ? "Lawyer Mode" : "Citizen Mode";

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function AskLexAI() {
  const { getToken } = useAuth();
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<"citizen" | "lawyer">("citizen");
  const [loading, setLoading] = useState(false);
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [stage, setStage] = useState<RetrievalStage>(null);
  const [stageMessage, setStageMessage] = useState<string>("");
  const [streamingText, setStreamingText] = useState<string>("");
  const [history, setHistory] = useState<ConversationTurn[]>([]);
  const [activeCitation, setActiveCitation] = useState<number | null>(null);
  const [expandedExcerpts, setExpandedExcerpts] = useState<Record<string, boolean>>({});
  const [expandedDiagnostics, setExpandedDiagnostics] = useState<Record<string, boolean>>({});
  const [showFilters, setShowFilters] = useState(false);
  const [showCorpus, setShowCorpus] = useState(false);
  const [filters, setFilters] = useState<LegalRetrievalFilters>({});

  const { data: legalSources, isLoading: isCorpusLoading } = useQuery({
    ...getListLegalSourcesQueryOptions(),
    enabled: showCorpus,
  });

  const citationRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const abortControllerRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Pre-fill prompt if navigated from Dashboard AI Spotlight (?q=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q && q.trim()) {
      setQuestion(q.trim());
    }
  }, []);

  const activeFiltersPayload = (): LegalRetrievalFilters | undefined => {
    const cleaned: LegalRetrievalFilters = {};
    if (filters.actName?.trim()) cleaned.actName = filters.actName.trim();
    if (filters.sectionNumber?.trim()) cleaned.sectionNumber = filters.sectionNumber.trim();
    if (filters.documentType?.trim()) cleaned.documentType = filters.documentType.trim();
    if (filters.jurisdiction?.trim()) cleaned.jurisdiction = filters.jurisdiction.trim();
    if (filters.court?.trim()) cleaned.court = filters.court.trim();
    return Object.keys(cleaned).length > 0 ? cleaned : undefined;
  };

  const stopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
    setStage(null);
  };

  const scrollToCitation = (turnId: string, num: number) => {
    setActiveCitation(num);
    const key = `${turnId}-${num}`;
    setExpandedExcerpts((prev) => ({ ...prev, [key]: true }));
    citationRefs.current[key]?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const runAskQuery = async (overrideQuestion?: string, retryTurnId?: string) => {
    const promptText = (overrideQuestion ?? question).trim();
    if (promptText.length < 3 || loading) return;

    const turnId = retryTurnId || `turn-${Date.now()}`;
    setActiveTurnId(turnId);
    setLoading(true);
    setStreamingText("");
    setActiveCitation(null);
    setStage("retrieving");
    setStageMessage("Searching legal statutes and precedents...");

    if (!retryTurnId) {
      setQuestion("");
      setHistory((prev) => [
        ...prev,
        { id: turnId, question: promptText, mode },
      ]);
      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else {
      setHistory((prev) =>
        prev.map((t) =>
          t.id === turnId ? { ...t, error: undefined, result: undefined } : t
        )
      );
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const cleanFilters = activeFiltersPayload();

    try {
      const token = await getToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
      const response = await fetch(`${apiBaseUrl}/api/ask/stream`, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          question: promptText,
          mode,
          ...(cleanFilters ? { filters: cleanFilters } : {}),
        }),
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => null);
        throw new Error(errPayload?.error || `Request failed (${response.status})`);
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/event-stream") || !response.body) {
        const fallbackPayload = await askLegalQuestion({
          question: promptText,
          mode,
          ...(cleanFilters ? { filters: cleanFilters } : {}),
        });
        setHistory((prev) =>
          prev.map((t) =>
            t.id === turnId ? { ...t, result: fallbackPayload } : t
          )
        );
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let receivedFinal = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const lines = frame.split("\n");
          let eventName = "message";
          const dataLines: string[] = [];

          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (dataLines.length === 0) continue;
          const rawData = dataLines.join("\n");
          let payload: any;
          try {
            payload = JSON.parse(rawData);
          } catch {
            continue;
          }

          if (eventName === "stage") {
            setStage(payload.stage || null);
            setStageMessage(payload.message || "");
          } else if (eventName === "delta") {
            setStreamingText((prev) => prev + (payload.text || ""));
          } else if (eventName === "final") {
            receivedFinal = true;
            setHistory((prev) =>
              prev.map((t) =>
                t.id === turnId ? { ...t, result: payload as AskLegalResponse } : t
              )
            );
            setStage(null);
          } else if (eventName === "error") {
            throw new Error(payload.error || "Failed to stream legal analysis.");
          }
        }
      }

      if (!receivedFinal) {
        throw new Error("Stream ended before delivering a verified response.");
      }
    } catch (err: any) {
      const errorMsg =
        err?.name === "AbortError"
          ? "Analysis stopped by user."
          : err?.data?.error
            ? err.data.error
            : err instanceof Error
              ? err.message
              : "Something went wrong.";

      setHistory((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, error: errorMsg } : t))
      );
    } finally {
      abortControllerRef.current = null;
      setLoading(false);
      setStage(null);
      setActiveTurnId(null);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await runAskQuery();
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (question.trim().length >= 3 && !loading) {
        runAskQuery();
      }
    }
  };

  const activeFilterCount = Object.values(filters).filter((v) => v?.trim()).length;

  return (
    <div className="max-w-5xl mx-auto flex flex-col min-h-[calc(100vh-8.5rem)] pb-4 space-y-6">
      {/* Header & Controls */}
      <PageHeader
        eyebrow="Citation-Grounded Legal RAG"
        eyebrowIcon={<Sparkles className="w-3 h-3" />}
        title="Ask LexAI"
        serifTitle
        description="Research Indian statutes and legal workflows with verified citations, confidence scoring, and retrieval diagnostics."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {/* Mode Switcher */}
            <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200/80">
              {(["citizen", "lawyer"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMode(option)}
                  className={cn(
                    "px-3 py-1 rounded-md text-xs font-medium transition-all",
                    mode === option
                      ? "bg-white text-slate-950 shadow-xs"
                      : "text-slate-600 hover:text-slate-950"
                  )}
                >
                  {formatModeLabel(option)}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowCorpus((v) => !v)}
              className={cn(
                "h-8 text-xs gap-1.5 bg-white",
                showCorpus && "border-indigo-300 bg-indigo-50/70 text-indigo-700"
              )}
            >
              <BookOpenText className="w-3.5 h-3.5" />
              Corpus
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowFilters((v) => !v)}
              className={cn(
                "h-8 text-xs gap-1.5 bg-white",
                (showFilters || activeFilterCount > 0) &&
                  "border-indigo-300 bg-indigo-50/70 text-indigo-700"
              )}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[10px]">
                  {activeFilterCount}
                </span>
              )}
            </Button>

            {history.length > 0 && !loading && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setHistory([])}
                className="h-8 text-xs text-slate-500 hover:text-red-600 hover:bg-red-50 gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </Button>
            )}
          </div>
        }
      />

      {/* Collapsible Corpus & Filter Drawers */}
      <AnimatePresence>
        {showCorpus && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 rounded-xl bg-white border border-indigo-200/70 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-800">
                  Indexed Indian Legal Knowledge Base
                </p>
                <span className="text-xs text-slate-500">
                  Select an Act to scope retrieval
                </span>
              </div>
              {isCorpusLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading indexed statutes...
                </div>
              ) : legalSources && legalSources.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                  {legalSources.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => {
                        setShowFilters(true);
                        setFilters((f) => ({ ...f, actName: src.actName || src.title }));
                      }}
                      className="text-left p-2.5 rounded-lg bg-slate-50/80 border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          {src.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {src.documentType} • {src.jurisdiction}
                          {src.court ? ` • ${src.court}` : ""}
                        </p>
                      </div>
                      <Badge variant="outline" className="text-[10px] shrink-0 bg-white">
                        {src.chunkCount} chunks
                      </Badge>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No active documents found in the legal knowledge base yet.
                </p>
              )}
            </div>
          </motion.div>
        )}

        {showFilters && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 rounded-xl bg-white border border-slate-200/90 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Retrieval Filters
                </p>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilters({})}
                    className="text-xs text-indigo-600 hover:underline"
                  >
                    Reset filters
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5">
                <Input
                  placeholder="Act name (e.g. NI Act)"
                  value={filters.actName || ""}
                  onChange={(e) => setFilters((f) => ({ ...f, actName: e.target.value }))}
                  className="bg-slate-50/60 h-9 text-xs"
                />
                <Input
                  placeholder="Section (e.g. 138)"
                  value={filters.sectionNumber || ""}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, sectionNumber: e.target.value }))
                  }
                  className="bg-slate-50/60 h-9 text-xs"
                />
                <Input
                  placeholder="Type (act, rule, judgment)"
                  value={filters.documentType || ""}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, documentType: e.target.value }))
                  }
                  className="bg-slate-50/60 h-9 text-xs"
                />
                <Input
                  placeholder="Court (e.g. Supreme Court)"
                  value={filters.court || ""}
                  onChange={(e) => setFilters((f) => ({ ...f, court: e.target.value }))}
                  className="bg-slate-50/60 h-9 text-xs"
                />
                <Input
                  placeholder="Jurisdiction (e.g. India)"
                  value={filters.jurisdiction || ""}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, jurisdiction: e.target.value }))
                  }
                  className="bg-slate-50/60 h-9 text-xs"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Conversation Area */}
      <div className="flex-1 space-y-6">
        {history.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-10 shadow-xs text-center space-y-6"
          >
            <div className="flex justify-center">
              <AiOrb size="lg" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <h2 className="font-serif text-2xl font-medium text-slate-950">
                What legal question can I help research?
              </h2>
              <p className="text-sm text-slate-500 leading-relaxed">
                Ask in plain language or switch to <span className="font-medium text-slate-700">Lawyer Mode</span> for deeper statutory analysis. Every response includes verified source cards.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 max-w-2xl mx-auto pt-2 text-left">
              {SUGGESTED_QUESTIONS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => setQuestion(prompt)}
                  className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-indigo-50/50 hover:border-indigo-200 transition-all text-xs sm:text-sm text-slate-700 flex items-start justify-between gap-2.5 group"
                >
                  <span className="leading-snug">{prompt}</span>
                  <Sparkles className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 shrink-0 mt-0.5 transition-colors" />
                </button>
              ))}
            </div>
          </motion.div>
        ) : (
          <div className="space-y-8">
            {history.map((turn) => {
              const isStreamingThis = loading && activeTurnId === turn.id;
              const result = turn.result;
              const isDemoResponse =
                result?.answer?.includes("fallback demo response") ||
                result?.answer?.includes("simulated AI response");
              const displayCitations: VerifiedCitation[] =
                result?.citations && result.citations.length > 0
                  ? result.citations
                  : result?.sources || [];
              const sourceList =
                result?.sources && result.sources.length > 0
                  ? result.sources
                  : displayCitations;

              return (
                <div key={turn.id} className="space-y-4">
                  {/* User Bubble */}
                  <div className="flex justify-end items-start gap-3">
                    <div className="max-w-2xl rounded-2xl rounded-tr-sm bg-slate-950 text-white px-4 py-3 shadow-sm space-y-1">
                      <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400">
                        <span>{formatModeLabel(turn.mode)}</span>
                      </div>
                      <p className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap">
                        {turn.question}
                      </p>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  </div>

                  {/* Assistant Turn */}
                  <div className="flex items-start gap-3">
                    <div className="hidden sm:flex pt-1 shrink-0">
                      <AiOrb size="sm" active={isStreamingThis} />
                    </div>

                    <div className="flex-1 min-w-0 space-y-4">
                      {turn.error && (
                        <Card className="border-red-200 bg-red-50/90 shadow-xs">
                          <CardContent className="p-4 flex items-center justify-between gap-4 text-red-800 flex-wrap">
                            <div className="flex items-start gap-3">
                              <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0" />
                              <div>
                                <div className="text-sm font-semibold">
                                  Unable to complete legal query
                                </div>
                                <div className="text-xs text-red-700 mt-0.5">
                                  {turn.error}
                                </div>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => runAskQuery(turn.question, turn.id)}
                              className="border-red-300 bg-white text-red-700 hover:bg-red-100 gap-1.5 h-8 text-xs"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Retry
                            </Button>
                          </CardContent>
                        </Card>
                      )}

                      {isStreamingThis && (
                        <Card className="border-indigo-200/80 bg-white shadow-sm overflow-hidden">
                          <div className="h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-400" />
                          <CardContent className="p-5 space-y-4">
                            <div className="flex items-center justify-between flex-wrap gap-3">
                              <div className="flex items-center gap-2 text-indigo-900 font-medium text-xs sm:text-sm">
                                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                                <span>{stageMessage || "Processing legal query..."}</span>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {STAGE_STEPS.map((step, index) => {
                                  const activeIdx = STAGE_STEPS.findIndex(
                                    (s) => s.id === stage
                                  );
                                  const isDone = activeIdx > index;
                                  const isCurrent = step.id === stage;
                                  return (
                                    <Badge
                                      key={step.id}
                                      variant={isCurrent ? "default" : "outline"}
                                      className={cn(
                                        "text-[11px]",
                                        isCurrent
                                          ? "bg-indigo-600 text-white"
                                          : isDone
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                            : "bg-slate-50 text-slate-400 border-slate-200"
                                      )}
                                    >
                                      {isDone ? "✓ " : ""}
                                      {step.label}
                                    </Badge>
                                  );
                                })}
                              </div>
                            </div>

                            {streamingText ? (
                              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                                <MarkdownRenderer content={streamingText} />
                                <span className="inline-block w-2 h-4 ml-1 bg-indigo-500 animate-pulse align-middle" />
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 py-3 px-4 rounded-xl bg-slate-50 border border-slate-100">
                                <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.3s]" />
                                <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.15s]" />
                                <span className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" />
                                <span className="text-xs text-slate-500 ml-2">
                                  Retrieving verified provisions...
                                </span>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      )}

                      {result && !isStreamingThis && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="space-y-4"
                        >
                          {isDemoResponse && (
                            <div className="p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-200/70 flex gap-3 text-indigo-950 text-xs sm:text-sm">
                              <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                              <div>
                                <span className="font-semibold">Demo Mode Active: </span>
                                <span className="text-indigo-800">
                                  No active external LLM provider was available, so LexAI returned a fallback demonstration response.
                                </span>
                              </div>
                            </div>
                          )}

                          {!result.hasSufficientEvidence ? (
                            <Card className="border-amber-200 bg-amber-50/50 shadow-xs">
                              <CardContent className="p-5 space-y-3">
                                <div className="flex items-center gap-2 text-amber-950 font-semibold text-sm">
                                  <FileSearch className="w-4 h-4 text-amber-600" />
                                  Insufficient Verified Evidence
                                </div>
                                <div className="p-4 rounded-xl bg-white border border-amber-200/80">
                                  <MarkdownRenderer content={result.answer} />
                                </div>
                                <div className="text-xs text-slate-600 space-y-1">
                                  <p className="font-medium text-slate-800">
                                    How to improve retrieval precision:
                                  </p>
                                  <ul className="list-disc pl-5 space-y-0.5">
                                    <li>
                                      Specify the relevant Indian Act, section number, or dispute type.
                                    </li>
                                    <li>Include your state or jurisdiction and key dates.</li>
                                  </ul>
                                </div>
                              </CardContent>
                            </Card>
                          ) : (
                            <Card className="border-slate-200/90 bg-white shadow-sm overflow-hidden">
                              {/* Response Header */}
                              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between flex-wrap gap-2">
                                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                  <Scale className="w-4 h-4 text-indigo-600" />
                                  LexAI Grounded Analysis
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  {typeof result.confidence === "number" && (
                                    <Badge
                                      variant="outline"
                                      className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px]"
                                    >
                                      Confidence: {Math.round(result.confidence * 100)}%
                                    </Badge>
                                  )}
                                  <Badge
                                    variant="secondary"
                                    className="bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[11px]"
                                  >
                                    {formatModeLabel(result.mode)}
                                  </Badge>
                                </div>
                              </div>

                              <CardContent className="p-5 sm:p-6 space-y-6">
                                {/* Answer Body */}
                                <div className="bg-slate-50/60 p-5 rounded-xl border border-slate-200/70">
                                  <MarkdownRenderer
                                    content={result.answer}
                                    citationsCount={sourceList.length}
                                    activeCitation={activeCitation}
                                    onCitationClick={(num) =>
                                      scrollToCitation(turn.id, num)
                                    }
                                  />
                                </div>

                                {/* Citations & Follow-ups */}
                                <div className="grid lg:grid-cols-12 gap-6">
                                  <div className="lg:col-span-7 space-y-3">
                                    <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">
                                      Verified Statutory Citations ({sourceList.length})
                                    </h3>
                                    {sourceList.length > 0 ? (
                                      <div className="space-y-2.5">
                                        {sourceList.map((cite) => {
                                          const citeKey = `${turn.id}-${cite.citationNumber}`;
                                          const isExpanded = Boolean(
                                            expandedExcerpts[citeKey]
                                          );
                                          const isHighlighted =
                                            activeCitation === cite.citationNumber;
                                          const safeUrl = isSafeHttpUrl(cite.sourceUrl)
                                            ? cite.sourceUrl
                                            : "";

                                          return (
                                            <div
                                              key={`${cite.chunkId}-${cite.citationNumber}`}
                                              ref={(el) => {
                                                citationRefs.current[citeKey] = el;
                                              }}
                                              className={cn(
                                                "rounded-xl border p-3.5 transition-all relative overflow-hidden",
                                                isHighlighted
                                                  ? "border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-200"
                                                  : "border-slate-200/90 bg-white hover:border-slate-300"
                                              )}
                                            >
                                              <div className="flex items-start justify-between gap-2 mb-1.5">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                  <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white font-mono text-[11px] font-semibold">
                                                    [{cite.citationNumber}]
                                                  </span>
                                                  <Badge
                                                    variant="outline"
                                                    className="text-[11px] bg-slate-50 text-slate-700 border-slate-200"
                                                  >
                                                    {cite.actName || cite.documentTitle} •{" "}
                                                    {cite.section}
                                                  </Badge>
                                                  {cite.verified && (
                                                    <Badge
                                                      variant="outline"
                                                      className="text-[11px] bg-emerald-50 text-emerald-700 border-emerald-200 gap-1"
                                                    >
                                                      <CheckCircle2 className="w-3 h-3" />{" "}
                                                      Verified
                                                    </Badge>
                                                  )}
                                                </div>
                                                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                                                  {Math.round(
                                                    (cite.relevanceScore || 0) * 100
                                                  )}
                                                  %
                                                </span>
                                              </div>

                                              <p className="font-medium text-slate-900 text-xs sm:text-sm mb-1.5">
                                                {cite.documentTitle}
                                              </p>

                                              {cite.chunkExcerpt && (
                                                <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                                                  <p
                                                    className={
                                                      isExpanded ? "" : "line-clamp-2"
                                                    }
                                                  >
                                                    {cite.chunkExcerpt}
                                                  </p>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      setExpandedExcerpts((prev) => ({
                                                        ...prev,
                                                        [citeKey]: !prev[citeKey],
                                                      }))
                                                    }
                                                    className="mt-1 inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700 font-medium"
                                                  >
                                                    {isExpanded ? (
                                                      <>
                                                        Show less{" "}
                                                        <ChevronUp className="w-3 h-3" />
                                                      </>
                                                    ) : (
                                                      <>
                                                        Read excerpt{" "}
                                                        <ChevronDown className="w-3 h-3" />
                                                      </>
                                                    )}
                                                  </button>
                                                </div>
                                              )}

                                              <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                                                <span className="text-slate-400">
                                                  {cite.pageNumber
                                                    ? `Page ${cite.pageNumber}`
                                                    : "Statutory Provision"}
                                                </span>
                                                {safeUrl && (
                                                  <a
                                                    href={safeUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700"
                                                  >
                                                    View Source{" "}
                                                    <ExternalLink className="w-3 h-3" />
                                                  </a>
                                                )}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    ) : (
                                      <p className="text-xs text-slate-500 italic">
                                        No verified legal sources retrieved.
                                      </p>
                                    )}
                                  </div>

                                  <div className="lg:col-span-5 space-y-4">
                                    <div className="space-y-2.5">
                                      <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">
                                        Clarifying Considerations
                                      </h3>
                                      <ul className="space-y-2">
                                        {(
                                          result.clarifyingQuestions || [
                                            "Consult a qualified legal professional to verify the specifics of your situation.",
                                          ]
                                        ).map((item: string, index: number) => (
                                          <li
                                            key={index}
                                            className="flex gap-2.5 text-slate-700 bg-emerald-50/50 p-3 rounded-lg border border-emerald-200/60 text-xs leading-relaxed"
                                          >
                                            <span className="text-emerald-600 font-bold">
                                              •
                                            </span>
                                            <span>{item}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>

                                    {result.retrievalMetadata && (
                                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedDiagnostics((prev) => ({
                                              ...prev,
                                              [turn.id]: !prev[turn.id],
                                            }))
                                          }
                                          className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-100/70 transition-colors"
                                        >
                                          <span className="flex items-center gap-1.5">
                                            <Search className="w-3.5 h-3.5 text-indigo-500" />
                                            Retrieval Diagnostics
                                          </span>
                                          {expandedDiagnostics[turn.id] ? (
                                            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                                          ) : (
                                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                          )}
                                        </button>
                                        {expandedDiagnostics[turn.id] && (
                                          <div className="px-3.5 pb-3 pt-1 text-xs text-slate-600 space-y-1.5 border-t border-slate-200/60">
                                            <div className="flex justify-between">
                                              <span>Strategy</span>
                                              <span className="font-mono">
                                                {result.retrievalMetadata.strategy}
                                              </span>
                                            </div>
                                            <div className="flex justify-between">
                                              <span>Reranker</span>
                                              <span className="font-mono">
                                                {
                                                  result.retrievalMetadata
                                                    .rerankerProvider
                                                }
                                              </span>
                                            </div>
                                            <div className="flex justify-between">
                                              <span>Sources Evaluated</span>
                                              <span className="font-mono">
                                                {result.retrievalMetadata.returnedCount} /{" "}
                                                {result.retrievalMetadata.totalCandidates}
                                              </span>
                                            </div>
                                            <div className="flex justify-between">
                                              <span>Latency</span>
                                              <span className="font-mono">
                                                {result.retrievalMetadata.latencyMs} ms
                                              </span>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Legal Disclaimer */}
                                <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5 text-xs text-amber-900 flex gap-3 items-start">
                                  <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
                                  <div className="space-y-0.5">
                                    <p className="font-semibold text-amber-950">
                                      Legal Disclaimer
                                    </p>
                                    <p className="leading-relaxed opacity-90">
                                      {result.disclaimer}
                                    </p>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          )}
                        </motion.div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Sticky Composer */}
      <div className="sticky bottom-3 z-20 pt-2">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg p-3 space-y-2.5 focus-within:border-indigo-400 transition-colors"
        >
          <Textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder="Ask a legal question (Press Enter to send, Shift+Enter for new line)..."
            className="min-h-[58px] max-h-[160px] border-0 bg-transparent shadow-none resize-none focus-visible:ring-0 text-sm sm:text-[15px] p-1"
          />

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                {formatModeLabel(mode)}
              </span>
              {activeFilterCount > 0 && (
                <span className="text-indigo-600 font-medium">
                  {activeFilterCount} filter{activeFilterCount > 1 ? "s" : ""} active
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {loading && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={stopStreaming}
                  className="h-8 gap-1.5 border-red-200 text-red-700 hover:bg-red-50 text-xs"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Stop
                </Button>
              )}
              <Button
                type="submit"
                disabled={loading || question.trim().length < 3}
                size="sm"
                className="h-8 px-4 gap-1.5 bg-slate-950 hover:bg-slate-800 text-white text-xs"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Analyzing
                  </>
                ) : (
                  <>
                    <span>Ask LexAI</span>
                    <Send className="w-3.5 h-3.5" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
