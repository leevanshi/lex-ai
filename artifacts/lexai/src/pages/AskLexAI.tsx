import { useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
} from "lucide-react";
import {
  askLegalQuestion,
  getListLegalSourcesQueryOptions,
  type AskLegalResponse,
  type LegalRetrievalFilters,
  type VerifiedCitation,
} from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";

type RetrievalStage = "retrieving" | "reranking" | "generating" | null;

const STAGE_STEPS: Array<{ id: Exclude<RetrievalStage, null>; label: string }> = [
  { id: "retrieving", label: "Searching legal statutes" },
  { id: "reranking", label: "Ranking & verifying provisions" },
  { id: "generating", label: "Drafting grounded analysis" },
];

const formatModeLabel = (mode: string) => (mode === "lawyer" ? "Lawyer mode" : "Citizen mode");

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
};

const itemVariants = {
  hidden: { y: 16, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: { type: "spring" as const, stiffness: 300, damping: 24 },
  },
};

export default function AskLexAI() {
  const { getToken } = useAuth();
  const [question, setQuestion] = useState("My landlord has refused to return my security deposit.");
  const [mode, setMode] = useState<"citizen" | "lawyer">("citizen");
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<RetrievalStage>(null);
  const [stageMessage, setStageMessage] = useState<string>("");
  const [streamingText, setStreamingText] = useState<string>("");
  const [result, setResult] = useState<AskLegalResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<number | null>(null);
  const [expandedExcerpts, setExpandedExcerpts] = useState<Record<number, boolean>>({});
  const [showFilters, setShowFilters] = useState(false);
  const [showCorpus, setShowCorpus] = useState(false);
  const [filters, setFilters] = useState<LegalRetrievalFilters>({});
  const { data: legalSources, isLoading: isCorpusLoading } = useQuery({
    ...getListLegalSourcesQueryOptions(),
    enabled: showCorpus,
  });
  const citationRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const abortControllerRef = useRef<AbortController | null>(null);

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

  const scrollToCitation = (num: number) => {
    setActiveCitation(num);
    setExpandedExcerpts((prev) => ({ ...prev, [num]: true }));
    citationRefs.current[num]?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const renderAnswerWithCitations = (text: string, citationsCount: number) => {
    const parts = text.split(/(\[\d+\])/g);
    return parts.map((part, idx) => {
      const match = part.match(/^\[(\d+)\]$/);
      if (match) {
        const num = Number.parseInt(match[1], 10);
        if (num >= 1 && num <= citationsCount) {
          return (
            <button
              key={`cite-chip-${idx}`}
              type="button"
              onClick={() => scrollToCitation(num)}
              className={`inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 text-xs font-semibold rounded-md transition-colors align-baseline ${
                activeCitation === num
                  ? "bg-indigo-600 text-white"
                  : "bg-indigo-100 text-indigo-700 hover:bg-indigo-200"
              }`}
              title={`Jump to verified source [${num}]`}
            >
              [{num}]
            </button>
          );
        }
      }
      return <span key={`txt-${idx}`}>{part}</span>;
    });
  };

  const runAskQuery = async () => {
    if (!question.trim() || loading) return;

    setLoading(true);
    setError(null);
    setResult(null);
    setStreamingText("");
    setActiveCitation(null);
    setExpandedExcerpts({});
    setStage("retrieving");
    setStageMessage("Searching legal statutes and precedents...");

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
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify({ question, mode, ...(cleanFilters ? { filters: cleanFilters } : {}) }),
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => null);
        throw new Error(errPayload?.error || `Request failed (${response.status})`);
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/event-stream") || !response.body) {
        const fallbackPayload = await askLegalQuestion({
          question,
          mode,
          ...(cleanFilters ? { filters: cleanFilters } : {}),
        });
        setResult(fallbackPayload);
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
          const payload = JSON.parse(rawData);

          if (eventName === "stage") {
            setStage(payload.stage || null);
            setStageMessage(payload.message || "");
          } else if (eventName === "delta") {
            setStreamingText((prev) => prev + (payload.text || ""));
          } else if (eventName === "final") {
            receivedFinal = true;
            setResult(payload as AskLegalResponse);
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
      if (err?.name === "AbortError") {
        setError("Analysis stopped by user.");
      } else if (err?.data?.error) {
        setError(err.data.error);
      } else {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    } finally {
      abortControllerRef.current = null;
      setLoading(false);
      setStage(null);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await runAskQuery();
  };

  const isDemoResponse = result?.answer?.includes("fallback demo response") || result?.answer?.includes("simulated AI response");
  const displayCitations: VerifiedCitation[] =
    result?.citations && result.citations.length > 0
      ? result.citations
      : result?.sources || [];

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="flex flex-col gap-2"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-sm font-medium w-fit mb-2">
          <Sparkles className="w-4 h-4" />
          AI Legal Assistant
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">Ask LexAI</h1>
        <p className="text-lg text-slate-500 max-w-2xl">
          Get grounded Indian legal guidance with verified statutory citations, retrieval diagnostics, and clear disclaimers.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35 }}
      >
        <Card className="border-slate-200 shadow-md overflow-hidden relative">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500" />
          <CardHeader className="bg-slate-50/50">
            <CardTitle className="flex items-center gap-2">
              <BookOpenText className="w-5 h-5 text-indigo-600" />
              Legal Question
            </CardTitle>
            <CardDescription>Describe your legal issue and choose the level of analysis required.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex gap-3 flex-wrap">
                  {(["citizen", "lawyer"] as const).map((option) => (
                    <Button
                      key={option}
                      type="button"
                      variant={mode === option ? "default" : "outline"}
                      className={mode === option ? "bg-indigo-600 hover:bg-indigo-700 shadow-md" : "hover:bg-slate-100"}
                      onClick={() => setMode(option)}
                    >
                      {formatModeLabel(option)}
                    </Button>
                  ))}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowCorpus((v) => !v)}
                    className="text-slate-600 gap-1.5"
                  >
                    <BookOpenText className="w-4 h-4" />
                    {showCorpus ? "Hide Corpus" : "Indexed Corpus"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowFilters((v) => !v)}
                    className="text-slate-600 gap-1.5"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    {showFilters ? "Hide Filters" : "Filter Sources"}
                  </Button>
                </div>
              </div>

              {showCorpus && (
                <div className="p-4 rounded-xl bg-indigo-50/40 border border-indigo-100 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-800">
                      Indexed Indian Legal Knowledge Base
                    </p>
                    <span className="text-xs text-slate-500">
                      Click an Act to filter retrieval
                    </span>
                  </div>
                  {isCorpusLoading ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading indexed statutes...
                    </div>
                  ) : legalSources && legalSources.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                      {legalSources.map((src) => (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => {
                            setShowFilters(true);
                            setFilters((f) => ({ ...f, actName: src.actName || src.title }));
                          }}
                          className="text-left p-2.5 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">{src.title}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {src.documentType} • {src.jurisdiction}
                              {src.court ? ` • ${src.court}` : ""}
                            </p>
                          </div>
                          <Badge variant="outline" className="text-[10px] shrink-0 bg-slate-50">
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
              )}

              {showFilters && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <Input
                    placeholder="Act name (e.g. NI Act)"
                    value={filters.actName || ""}
                    onChange={(e) => setFilters((f) => ({ ...f, actName: e.target.value }))}
                    className="bg-white"
                  />
                  <Input
                    placeholder="Section (e.g. 138)"
                    value={filters.sectionNumber || ""}
                    onChange={(e) => setFilters((f) => ({ ...f, sectionNumber: e.target.value }))}
                    className="bg-white"
                  />
                  <Input
                    placeholder="Type (act, rule, judgment)"
                    value={filters.documentType || ""}
                    onChange={(e) => setFilters((f) => ({ ...f, documentType: e.target.value }))}
                    className="bg-white"
                  />
                  <Input
                    placeholder="Court (e.g. Supreme Court)"
                    value={filters.court || ""}
                    onChange={(e) => setFilters((f) => ({ ...f, court: e.target.value }))}
                    className="bg-white"
                  />
                  <Input
                    placeholder="Jurisdiction (e.g. India)"
                    value={filters.jurisdiction || ""}
                    onChange={(e) => setFilters((f) => ({ ...f, jurisdiction: e.target.value }))}
                    className="bg-white"
                  />
                </div>
              )}

              <div className="relative group">
                <Textarea
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder="Example: My landlord has refused to return my security deposit. What are my rights under Indian law?"
                  className="min-h-[140px] text-base resize-y border-slate-200 focus-visible:ring-indigo-500 transition-all shadow-sm group-hover:border-indigo-300"
                />
              </div>

              <div className="flex justify-end gap-2">
                {loading && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={stopStreaming}
                    className="gap-2 border-red-200 text-red-700 hover:bg-red-50"
                  >
                    <Square className="w-4 h-4 fill-current" /> Stop
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={loading || question.trim().length < 3}
                  size="lg"
                  className="gap-2 bg-slate-900 hover:bg-slate-800 transition-all shadow-md relative overflow-hidden group"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Analyzing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" /> Ask LexAI
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </motion.div>

      <AnimatePresence mode="wait">
        {error && (
          <motion.div
            key="error"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <Card className="border-red-200 bg-red-50/90 shadow-sm overflow-hidden">
              <CardContent className="p-4 flex items-center justify-between gap-4 text-red-800 flex-wrap">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold">Unable to complete legal query</div>
                    <div className="text-sm text-red-700 mt-0.5">{error}</div>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={runAskQuery}
                  className="border-red-300 bg-white text-red-700 hover:bg-red-100 gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  Retry
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {loading && (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-4"
          >
            <Card className="border-indigo-100 bg-indigo-50/40">
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-2 text-indigo-900 font-medium text-sm">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    <span>{stageMessage || "Processing legal query..."}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {STAGE_STEPS.map((step, index) => {
                      const activeIdx = STAGE_STEPS.findIndex((s) => s.id === stage);
                      const isDone = activeIdx > index;
                      const isCurrent = step.id === stage;
                      return (
                        <Badge
                          key={step.id}
                          variant={isCurrent ? "default" : "outline"}
                          className={
                            isCurrent
                              ? "bg-indigo-600 text-white"
                              : isDone
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-white text-slate-400 border-slate-200"
                          }
                        >
                          {isDone ? "✓ " : ""}
                          {step.label}
                        </Badge>
                      );
                    })}
                  </div>
                </div>

                {streamingText ? (
                  <div className="text-slate-800 text-base whitespace-pre-wrap bg-white p-5 rounded-xl border border-indigo-100 shadow-inner">
                    {streamingText}
                    <span className="inline-block w-2 h-4 ml-1 bg-indigo-500 animate-pulse align-middle" />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="h-28 bg-slate-100 rounded-xl animate-pulse" />
                    <div className="grid grid-cols-2 gap-4">
                      <div className="h-24 bg-slate-100 rounded-xl animate-pulse" />
                      <div className="h-24 bg-slate-100 rounded-xl animate-pulse" />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {result && !loading && (
          <motion.div
            key="result"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-6"
          >
            {isDemoResponse && (
              <motion.div variants={itemVariants}>
                <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-100 flex gap-3 text-indigo-900 shadow-sm">
                  <Info className="w-6 h-6 text-indigo-600 shrink-0" />
                  <div>
                    <h4 className="font-semibold text-indigo-800">Demo Mode Active</h4>
                    <p className="text-sm mt-1 opacity-90">
                      No active external LLM provider was available, so LexAI returned a fallback demonstration response.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {!result.hasSufficientEvidence ? (
              <motion.div variants={itemVariants}>
                <Card className="border-amber-200 bg-amber-50/40 shadow-md">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-amber-950">
                      <FileSearch className="w-5 h-5 text-amber-600" />
                      Insufficient Verified Evidence
                    </CardTitle>
                    <CardDescription className="text-amber-900/80">
                      LexAI could not match sufficiently relevant statutory provisions or precedents to answer reliably without speculation.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="p-4 rounded-xl bg-white border border-amber-200 text-slate-800">
                      {result.answer}
                    </div>
                    <div className="text-sm text-slate-600 space-y-1">
                      <p className="font-medium text-slate-800">How to improve results:</p>
                      <ul className="list-disc pl-5 space-y-1">
                        <li>Specify the relevant Indian Act, section number, or dispute type (e.g., rental deposit, cheque bounce, consumer defect).</li>
                        <li>Include your state or jurisdiction and key dates.</li>
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ) : (
              <motion.div variants={itemVariants}>
                <Card className="border-slate-200 shadow-lg overflow-hidden bg-white">
                  <CardHeader className="border-b border-slate-100 bg-slate-50/50">
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <CardTitle className="flex items-center gap-2 text-xl">
                        <Scale className="w-5 h-5 text-indigo-600" />
                        LexAI Grounded Analysis
                      </CardTitle>
                      <div className="flex items-center gap-2 flex-wrap">
                        {typeof result.confidence === "number" && (
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">
                            Confidence: {Math.round(result.confidence * 100)}%
                          </Badge>
                        )}
                        <Badge variant="secondary" className="bg-indigo-100 text-indigo-800 hover:bg-indigo-100 text-xs px-2 py-1">
                          {formatModeLabel(result.mode)}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-6 md:p-8 space-y-8">
                    <div className="prose prose-slate max-w-none prose-p:leading-relaxed">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-indigo-500" /> What this means
                      </h3>
                      <div className="text-slate-800 text-base md:text-lg whitespace-pre-wrap bg-slate-50 p-6 rounded-2xl border border-slate-100 shadow-inner leading-relaxed">
                        {renderAnswerWithCitations(result.answer, result.sources?.length || displayCitations.length)}
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-8">
                      <div>
                        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-blue-500" /> Verified Citation Cards
                        </h3>
                        <div className="space-y-3">
                          {(result.sources && result.sources.length > 0 ? result.sources : displayCitations).length > 0 ? (
                            (result.sources && result.sources.length > 0 ? result.sources : displayCitations).map((cite) => {
                              const isExpanded = Boolean(expandedExcerpts[cite.citationNumber]);
                              const isHighlighted = activeCitation === cite.citationNumber;
                              const safeUrl = isSafeHttpUrl(cite.sourceUrl) ? cite.sourceUrl : "";

                              return (
                                <motion.div
                                  key={`${cite.chunkId}-${cite.citationNumber}`}
                                  ref={(el) => {
                                    citationRefs.current[cite.citationNumber] = el;
                                  }}
                                  whileHover={{ scale: 1.01 }}
                                  className={`rounded-xl border p-4 shadow-sm transition-all relative overflow-hidden ${
                                    isHighlighted
                                      ? "border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-200"
                                      : "border-slate-200 bg-white hover:shadow-md"
                                  }`}
                                >
                                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-500" />
                                  <div className="flex items-start justify-between gap-2 mb-2">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <Badge className="bg-indigo-600 text-white text-xs">
                                        [{cite.citationNumber}]
                                      </Badge>
                                      <Badge variant="outline" className="text-xs bg-slate-50 text-slate-700 border-slate-200">
                                        {cite.actName || cite.documentTitle} • {cite.section}
                                      </Badge>
                                      {cite.verified && (
                                        <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200 gap-1">
                                          <CheckCircle2 className="w-3 h-3" /> Verified
                                        </Badge>
                                      )}
                                    </div>
                                    <span className="text-xs font-medium text-slate-400 shrink-0">
                                      {Math.round((cite.relevanceScore || 0) * 100)}% match
                                    </span>
                                  </div>

                                  <p className="font-semibold text-slate-900 text-sm mb-1.5">
                                    {cite.documentTitle}
                                  </p>

                                  {cite.chunkExcerpt && (
                                    <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                                      <p className={isExpanded ? "" : "line-clamp-2"}>{cite.chunkExcerpt}</p>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedExcerpts((prev) => ({
                                            ...prev,
                                            [cite.citationNumber]: !prev[cite.citationNumber],
                                          }))
                                        }
                                        className="mt-1 inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700 font-medium"
                                      >
                                        {isExpanded ? (
                                          <>
                                            Show less <ChevronUp className="w-3 h-3" />
                                          </>
                                        ) : (
                                          <>
                                            Read excerpt <ChevronDown className="w-3 h-3" />
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  )}

                                  <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                                    <span className="text-slate-400">
                                      {cite.pageNumber ? `Page ${cite.pageNumber}` : "Statutory Provision"}
                                    </span>
                                    {safeUrl && (
                                      <a
                                        href={safeUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700"
                                      >
                                        View Source <ExternalLink className="w-3.5 h-3.5" />
                                      </a>
                                    )}
                                  </div>
                                </motion.div>
                              );
                            })
                          ) : (
                            <p className="text-sm text-slate-500 italic">No verified legal sources retrieved.</p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-6">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-emerald-500" /> Clarifying Questions
                          </h3>
                          <ul className="space-y-3">
                            {(
                              result.clarifyingQuestions || [
                                "Consult a qualified legal professional to verify the specifics of your situation.",
                              ]
                            ).map((item: string, index: number) => (
                              <li
                                key={index}
                                className="flex gap-3 text-slate-700 bg-emerald-50/50 p-3 rounded-lg border border-emerald-100"
                              >
                                <span className="text-emerald-500 mt-0.5">•</span>
                                <span className="text-sm">{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {result.retrievalMetadata && (
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 space-y-1.5">
                            <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                              <Search className="w-3.5 h-3.5 text-indigo-500" /> Retrieval Diagnostics
                            </div>
                            <div className="flex justify-between">
                              <span>Strategy</span>
                              <span className="font-mono">{result.retrievalMetadata.strategy}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Reranker</span>
                              <span className="font-mono">{result.retrievalMetadata.rerankerProvider}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Sources Evaluated</span>
                              <span>
                                {result.retrievalMetadata.returnedCount} of {result.retrievalMetadata.totalCandidates}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Latency</span>
                              <span>{result.retrievalMetadata.latencyMs} ms</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-amber-100/50 p-5 text-sm text-amber-900 flex gap-4 items-start shadow-sm mt-4">
                      <ShieldAlert className="w-6 h-6 mt-0.5 shrink-0 text-amber-600" />
                      <div className="space-y-1">
                        <p className="font-semibold text-amber-950">Legal Disclaimer</p>
                        <p className="leading-relaxed opacity-90">{result.disclaimer}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
