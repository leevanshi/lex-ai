import { useRef, useState } from "react";
import { useParams, Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getGetContractQueryOptions,
  getGetContractQueryKey,
  getGetContractAnalysisQueryOptions,
  getGetContractAnalysisQueryKey,
  getContractDownloadUrl,
  useQueryContract,
  useAnalyzeContract,
  useNegotiateClause,
  useReprocessContract,
  type ContractAnalysisResponse,
  type ContractQuerySource,
} from "@workspace/api-client-react";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Send,
  MessageSquareText,
  Scale,
  FileText,
  AlertCircle,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Shield,
  Lightbulb,
  MessageCircle,
  ThumbsUp,
  Loader2,
  Download,
  RefreshCw,
  Copy,
  Check,
  Sparkles,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/lexai/StatusBadge";
import { MarkdownRenderer } from "@/components/lexai/MarkdownRenderer";
import { cn } from "@/lib/utils";

const QUICK_CONTRACT_PROMPTS = [
  "Summarize the key obligations of both parties",
  "Are there any uncapped indemnity or liability clauses?",
  "What are the termination notice periods and penalties?",
];

export default function ContractDetail() {
  const params = useParams();
  const id = Number(params.id);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: contract, isLoading } = useQuery({
    ...getGetContractQueryOptions(id),
    refetchInterval: (query) =>
      query.state.data?.status === "processing" ? 2000 : false,
  });
  const { data: savedAnalysis } = useQuery({
    ...getGetContractAnalysisQueryOptions(id),
    enabled: Boolean(id) && contract?.status === "ready",
    retry: false,
  });

  const queryContract = useQueryContract();
  const analyzeContract = useAnalyzeContract();
  const negotiateClause = useNegotiateClause();
  const reprocessContract = useReprocessContract();

  const [mobilePane, setMobilePane] = useState<"document" | "chat" | "risks">("chat");
  const [messages, setMessages] = useState<
    { role: "user" | "ai"; content: string; sources?: ContractQuerySource[] }[]
  >([
    {
      role: "ai",
      content:
        "I have indexed this contract. Ask any question about its obligations, payment terms, termination rights, or liabilities.",
    },
  ]);
  const [question, setQuestion] = useState("");
  const [analysisOverride, setAnalysisOverride] =
    useState<ContractAnalysisResponse | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [copiedContent, setCopiedContent] = useState(false);
  const [activeCitationKey, setActiveCitationKey] = useState<string | null>(null);
  const excerptRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [negotiatingClauseIdx, setNegotiatingClauseIdx] = useState<number | null>(
    null
  );
  const [negotiationResult, setNegotiationResult] = useState<any>(null);
  const [copiedRevisionKey, setCopiedRevisionKey] = useState<string | null>(null);

  const analysis = analysisOverride ?? savedAnalysis ?? null;

  const handleReprocess = async () => {
    if (!id || reprocessContract.isPending) return;
    try {
      await reprocessContract.mutateAsync({ id });
      await queryClient.invalidateQueries({
        queryKey: getGetContractQueryKey(id),
      });
      toast({
        title: "Re-indexing started",
        description: "Contract chunks and vector embeddings are being rebuilt.",
      });
    } catch (err: any) {
      toast({
        title: "Reprocessing failed",
        description: err?.data?.error || "Could not restart contract indexing.",
        variant: "destructive",
      });
    }
  };

  const handleCopyContractText = async () => {
    if (!contract?.content) return;
    await navigator.clipboard.writeText(contract.content);
    setCopiedContent(true);
    setTimeout(() => setCopiedContent(false), 2000);
  };

  const handleDownloadOriginal = async () => {
    if (!id || isDownloading) return;
    setIsDownloading(true);
    try {
      const res = await getContractDownloadUrl(id);
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch {
      toast({
        title: "Download unavailable",
        description: "Original binary is not stored in external object storage.",
        variant: "destructive",
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const submitQuestion = async (userQ: string) => {
    const trimmed = userQ.trim();
    if (trimmed.length < 3 || queryContract.isPending) return;
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setQuestion("");

    try {
      const res = await queryContract.mutateAsync({
        id,
        data: { question: trimmed },
      });
      setMessages((prev) => [
        ...prev,
        { role: "ai", content: res.answer, sources: res.sources || [] },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          content:
            err?.data?.error ||
            "Sorry, I encountered an error analyzing the contract for that question.",
        },
      ]);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitQuestion(question);
  };

  const handleRunAnalysis = async (force = false) => {
    if (!id || isAnalyzing || (!force && analysis)) return;
    setIsAnalyzing(true);
    try {
      const result = await analyzeContract.mutateAsync({
        id,
        ...(force ? { params: { force: true } } : {}),
      });
      setAnalysisOverride(result);
      queryClient.setQueryData(getGetContractAnalysisQueryKey(id), result);
    } catch (err: any) {
      toast({
        title: "Analysis failed",
        description:
          err?.data?.error || "Could not complete contract risk analysis.",
        variant: "destructive",
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleNegotiate = async (
    clauseText: string,
    idx: number,
    position: "favorable" | "unfavorable"
  ) => {
    setNegotiatingClauseIdx(idx);
    setNegotiationResult(null);
    try {
      const result = await negotiateClause.mutateAsync({
        data: { clause: clauseText, position },
      });
      setNegotiationResult(result);
    } catch (err: any) {
      toast({
        title: "Negotiation failed",
        description:
          err?.data?.error || "Could not generate counter-proposals.",
        variant: "destructive",
      });
    }
  };

  const handleCopyRevision = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedRevisionKey(key);
    setTimeout(() => setCopiedRevisionKey(null), 2000);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-64" />
        <div className="grid lg:grid-cols-2 gap-4 h-[640px]">
          <Skeleton className="rounded-xl" />
          <Skeleton className="rounded-xl" />
        </div>
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="text-center py-20 space-y-4">
        <h2 className="font-serif text-2xl font-medium text-slate-950">
          Contract not found
        </h2>
        <Link to="/contracts">
          <Button>Back to Contracts</Button>
        </Link>
      </div>
    );
  }

  const renderDocumentViewer = () => (
    <div className="h-full flex flex-col bg-white">
      <div className="h-12 border-b border-slate-200/80 bg-slate-50/70 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
          <FileText className="w-4 h-4 text-slate-400" />
          Extracted Contract Text
        </div>
        {contract.content && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopyContractText}
            className="h-7 text-xs gap-1.5 text-slate-600"
          >
            {copiedContent ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" /> Copy text
              </>
            )}
          </Button>
        )}
      </div>
      <ScrollArea className="flex-1 bg-white">
        <div className="p-6 sm:p-10 max-w-2xl mx-auto text-slate-800 font-serif leading-[1.75] whitespace-pre-wrap text-[15.5px]">
          {contract.content || "No content extracted."}
        </div>
      </ScrollArea>
    </div>
  );

  const renderChatPane = () => (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/50">
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4 pb-4">
          {messages.length === 1 && contract.status === "ready" && (
            <div className="grid gap-2 pb-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Suggested contract questions
              </p>
              {QUICK_CONTRACT_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitQuestion(q)}
                  className="text-left text-xs p-2.5 rounded-xl bg-white border border-slate-200/90 hover:border-indigo-300 hover:bg-indigo-50/40 text-slate-700 transition-colors flex items-center justify-between gap-2"
                >
                  <span>{q}</span>
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                </button>
              ))}
            </div>
          )}

          <AnimatePresence>
            {messages.map((msg, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "flex gap-2.5 max-w-[90%]",
                  msg.role === "user" ? "ml-auto flex-row-reverse" : ""
                )}
              >
                <div
                  className={cn(
                    "w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 shadow-xs",
                    msg.role === "user"
                      ? "bg-slate-950 text-white"
                      : "bg-indigo-600 text-white"
                  )}
                >
                  {msg.role === "user" ? (
                    <span className="font-semibold text-[11px]">U</span>
                  ) : (
                    <Scale className="w-3.5 h-3.5" />
                  )}
                </div>

                <div
                  className={cn(
                    "p-3.5 rounded-2xl text-sm leading-relaxed shadow-xs space-y-2.5",
                    msg.role === "user"
                      ? "bg-slate-950 text-white rounded-tr-sm"
                      : "bg-white border border-slate-200/90 text-slate-800 rounded-tl-sm"
                  )}
                >
                  {msg.role === "ai" ? (
                    <MarkdownRenderer
                      content={msg.content}
                      citationsCount={msg.sources?.length || 0}
                      activeCitation={
                        activeCitationKey?.startsWith(`${idx}-`)
                          ? Number(activeCitationKey.split("-")[1])
                          : null
                      }
                      onCitationClick={(num) => {
                        const key = `${idx}-${num}`;
                        setActiveCitationKey(key);
                        excerptRefs.current[key]?.scrollIntoView({
                          behavior: "smooth",
                          block: "nearest",
                        });
                      }}
                      className="text-sm"
                    />
                  ) : (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  )}

                  {msg.role === "ai" && msg.sources && msg.sources.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Grounded Contract Excerpts
                      </p>
                      {msg.sources.map((src) => {
                        const citeKey = `${idx}-${src.citationNumber}`;
                        const isHighlighted = activeCitationKey === citeKey;
                        return (
                          <div
                            key={`${src.citationNumber}-${src.chunkIndex}`}
                            ref={(el) => {
                              excerptRefs.current[citeKey] = el;
                            }}
                            className={cn(
                              "text-xs rounded-lg p-2.5 text-slate-600 border transition-all",
                              isHighlighted
                                ? "bg-indigo-50/80 border-indigo-300 ring-1 ring-indigo-200"
                                : "bg-slate-50 border-slate-200/70"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-mono font-semibold text-indigo-700 text-[11px]">
                                [{src.citationNumber}] Page {src.pageNumber}
                              </span>
                              {typeof src.relevanceScore === "number" && (
                                <span className="text-[11px] font-mono text-slate-400">
                                  {Math.round(src.relevanceScore * 100)}% match
                                </span>
                              )}
                            </div>
                            <p className="line-clamp-3 leading-relaxed">
                              {src.excerpt}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {queryContract.isPending && (
            <div className="flex gap-2.5">
              <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Scale className="w-3.5 h-3.5" />
              </div>
              <div className="bg-white border border-slate-200 px-4 py-3 rounded-2xl rounded-tl-sm flex items-center gap-1.5 shadow-xs">
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
                <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce" />
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      <div className="p-3.5 bg-white border-t border-slate-200/80 shrink-0">
        <form onSubmit={handleAsk} className="flex gap-2">
          <Input
            placeholder="Ask about clauses, obligations, or risks..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="flex-1 bg-slate-50 border-slate-200 focus-visible:ring-indigo-600 h-9 text-sm"
            disabled={queryContract.isPending || contract.status !== "ready"}
          />
          <Button
            type="submit"
            size="icon"
            className="h-9 w-9 bg-slate-950 hover:bg-slate-800 text-white shrink-0"
            disabled={
              question.trim().length < 3 ||
              queryContract.isPending ||
              contract.status !== "ready"
            }
          >
            <Send className="w-4 h-4" />
          </Button>
        </form>

        {contract.status === "processing" && (
          <p className="text-xs text-amber-600 mt-2 flex items-center justify-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" />
            Contract is still indexing. Chat enables automatically once ready.
          </p>
        )}
        {contract.status === "error" && (
          <div className="text-xs text-red-600 mt-2 flex items-center justify-center gap-2">
            <span className="flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" /> Contract indexing failed.
            </span>
            <button
              type="button"
              onClick={handleReprocess}
              disabled={reprocessContract.isPending}
              className="underline font-semibold hover:text-red-800"
            >
              {reprocessContract.isPending ? "Retrying..." : "Retry indexing"}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const renderRisksPane = () => (
    <ScrollArea className="flex-1 p-4 bg-slate-50/50 h-full">
      {!analysis && !isAnalyzing && (
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-400">
            <Shield className="w-6 h-6 text-indigo-600" />
          </div>
          <div className="space-y-1 max-w-sm">
            <h3 className="text-sm font-semibold text-slate-900">
              AI Contract Risk Audit
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Automatically flag unfavorable terms, missing protections, and generate negotiation counter-proposals.
            </p>
          </div>
          <Button
            onClick={() => handleRunAnalysis(false)}
            size="sm"
            className="bg-slate-950 hover:bg-slate-800 text-white gap-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
            Run Risk Analysis
          </Button>
        </div>
      )}

      {isAnalyzing && (
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <div className="w-9 h-9 border-2 border-slate-200 border-t-indigo-600 rounded-full animate-spin" />
          <p className="text-xs font-medium text-slate-500">
            Auditing contract clauses for risks...
          </p>
        </div>
      )}

      {analysis && !isAnalyzing && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5 pb-4"
        >
          {/* Overall Summary Card */}
          <Card className="p-4 border-slate-200/90 bg-white shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                {analysis.riskLevel === "high" ? (
                  <ShieldAlert className="text-red-500 w-5 h-5" />
                ) : analysis.riskLevel === "medium" ? (
                  <Shield className="text-amber-500 w-5 h-5" />
                ) : (
                  <ShieldCheck className="text-emerald-500 w-5 h-5" />
                )}
                <span className="text-sm font-semibold text-slate-950">
                  Overall Assessment
                </span>
                <StatusBadge
                  status={analysis.riskLevel}
                  label={`${analysis.riskLevel} Risk`}
                />
              </div>

              <div className="flex items-center gap-2">
                {analysis.analyzedAt && (
                  <span className="text-[11px] text-slate-400">
                    {format(new Date(analysis.analyzedAt), "MMM d, yyyy")}
                  </span>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1 bg-white"
                  onClick={() => handleRunAnalysis(true)}
                  disabled={isAnalyzing}
                >
                  <RefreshCw className="w-3 h-3" /> Re-run
                </Button>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {analysis.summary}
            </p>
          </Card>

          {/* Flagged Clauses */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">
              Flagged Clauses ({analysis.riskyClauses?.length || 0})
            </h4>

            {analysis.riskyClauses?.map((clause: any, i: number) => (
              <div
                key={i}
                className="bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-xs"
              >
                <div className="border-b border-slate-100 px-4 py-2.5 bg-slate-50/70 flex items-center justify-between gap-2 flex-wrap">
                  <StatusBadge
                    status={clause.risk?.toLowerCase() || "medium"}
                    label={`${clause.risk || "Medium"} Risk`}
                  />

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs bg-white text-slate-700 hover:text-indigo-700 hover:border-indigo-200 gap-1.5"
                    onClick={() => handleNegotiate(clause.text, i, "unfavorable")}
                    disabled={
                      negotiateClause.isPending && negotiatingClauseIdx === i
                    }
                  >
                    <ThumbsUp className="w-3 h-3" />
                    Counter Clause
                  </Button>
                </div>

                <div className="p-4 space-y-3.5">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      Flagged Provision
                    </p>
                    <p className="text-xs sm:text-sm text-slate-700 font-serif italic border-l-2 border-slate-300 pl-3 py-1 bg-slate-50/60 rounded-r">
                      &ldquo;{clause.text}&rdquo;
                    </p>
                  </div>

                  <div className="flex gap-2.5 items-start bg-indigo-50/60 p-3 rounded-xl border border-indigo-200/60">
                    <Lightbulb className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-semibold text-indigo-900 uppercase tracking-wider">
                        Risk &amp; Recommendation
                      </p>
                      <p className="text-xs sm:text-sm text-indigo-950 leading-relaxed">
                        {clause.suggestion}
                      </p>
                    </div>
                  </div>

                  {/* Inline Negotiation Result */}
                  <AnimatePresence>
                    {negotiatingClauseIdx === i && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="pt-3 border-t border-slate-100 space-y-3"
                      >
                        <h5 className="text-xs font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <MessageCircle className="w-3.5 h-3.5 text-indigo-600" />
                          Redline Counter-Proposals
                        </h5>

                        {negotiateClause.isPending ? (
                          <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                            Generating counter-proposals...
                          </div>
                        ) : (
                          negotiationResult?.suggestions?.map(
                            (sug: any, j: number) => {
                              const copyKey = `${i}-${j}`;
                              return (
                                <div
                                  key={j}
                                  className="bg-emerald-50/40 border border-emerald-200/70 rounded-xl p-3 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <Badge
                                      variant="outline"
                                      className="bg-white text-emerald-700 border-emerald-200 text-[10px]"
                                    >
                                      Option {j + 1}
                                    </Badge>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="h-6 text-xs gap-1 text-slate-600"
                                      onClick={() =>
                                        handleCopyRevision(
                                          sug.suggestedText,
                                          copyKey
                                        )
                                      }
                                    >
                                      {copiedRevisionKey === copyKey ? (
                                        <>
                                          <Check className="w-3 h-3 text-emerald-600" />{" "}
                                          Copied
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3 h-3" /> Copy
                                        </>
                                      )}
                                    </Button>
                                  </div>
                                  <p className="text-xs sm:text-sm text-slate-800 bg-white p-2.5 border border-emerald-100 rounded-lg leading-relaxed">
                                    {sug.suggestedText}
                                  </p>
                                  <p className="text-xs text-slate-600 leading-relaxed">
                                    <span className="font-semibold text-slate-800">
                                      Reasoning:{" "}
                                    </span>
                                    {sug.reasoning}
                                  </p>
                                </div>
                              );
                            }
                          )
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </ScrollArea>
  );

  return (
    <div className="h-[calc(100vh-8rem)] min-h-[600px] flex flex-col space-y-4">
      {/* Header */}
      <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap shrink-0">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link to="/contracts">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-slate-500 hover:text-slate-900 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-serif text-xl sm:text-2xl font-medium text-slate-950 truncate">
                {contract.title}
              </h1>
              <StatusBadge status={contract.status} />
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" />
                {contract.fileName}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Uploaded {format(new Date(contract.uploadedAt), "MMM d, yyyy")}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {contract.status === "error" && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleReprocess}
              disabled={reprocessContract.isPending}
              className="gap-1.5 border-red-200 text-red-700 hover:bg-red-50 h-8 text-xs"
            >
              {reprocessContract.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Retry Indexing
            </Button>
          )}
          {contract.storageKey && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadOriginal}
              disabled={isDownloading}
              className="gap-1.5 bg-white h-8 text-xs"
            >
              {isDownloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Download Original
            </Button>
          )}
        </div>
      </div>

      {/* Mobile View Switcher (< lg) */}
      <div className="lg:hidden grid grid-cols-3 rounded-xl bg-slate-100 p-1 border border-slate-200 shrink-0">
        {[
          { id: "document", label: "Document" },
          { id: "chat", label: "Assistant" },
          { id: "risks", label: "Risk Audit" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMobilePane(tab.id as any);
              if (tab.id === "risks") handleRunAnalysis(false);
            }}
            className={cn(
              "py-1.5 rounded-lg text-xs font-medium transition-all",
              mobilePane === tab.id
                ? "bg-white text-slate-950 shadow-xs"
                : "text-slate-600"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Mobile Single-Pane Card */}
      <Card className="lg:hidden flex-1 border-slate-200/90 shadow-xs overflow-hidden flex flex-col bg-white">
        {mobilePane === "document" && renderDocumentViewer()}
        {mobilePane === "chat" && renderChatPane()}
        {mobilePane === "risks" && renderRisksPane()}
      </Card>

      {/* Desktop Resizable Split Workspace (lg+) */}
      <Card className="hidden lg:flex flex-1 border-slate-200/90 shadow-xs overflow-hidden bg-white">
        <ResizablePanelGroup direction="horizontal">
          <ResizablePanel defaultSize={50} minSize={30}>
            {renderDocumentViewer()}
          </ResizablePanel>

          <ResizableHandle withHandle />

          <ResizablePanel defaultSize={50} minSize={28}>
            <Tabs
              defaultValue="chat"
              className="h-full flex flex-col bg-slate-50/50"
            >
              <div className="h-12 border-b border-slate-200/80 bg-white flex items-center px-3 shrink-0">
                <TabsList className="w-full justify-start bg-transparent gap-1">
                  <TabsTrigger
                    value="chat"
                    className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700 text-xs gap-1.5 rounded-lg"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    Contract Assistant
                  </TabsTrigger>
                  <TabsTrigger
                    value="risks"
                    className="data-[state=active]:bg-amber-50 data-[state=active]:text-amber-800 text-xs gap-1.5 rounded-lg"
                    onClick={() => handleRunAnalysis(false)}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Risk Analysis &amp; Redlines
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent
                value="chat"
                className="flex-1 flex flex-col m-0 h-full overflow-hidden border-none outline-none"
              >
                {renderChatPane()}
              </TabsContent>

              <TabsContent
                value="risks"
                className="flex-1 m-0 h-full overflow-hidden flex flex-col border-none outline-none"
              >
                {renderRisksPane()}
              </TabsContent>
            </Tabs>
          </ResizablePanel>
        </ResizablePanelGroup>
      </Card>
    </div>
  );
}
