import { useState } from "react";
import { useNegotiateClause } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Scale,
  Sparkles,
  Loader2,
  ThumbsUp,
  ThumbsDown,
  Copy,
  Check,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/lexai/PageHeader";
import { EmptyState } from "@/components/lexai/EmptyState";
import { AiOrb } from "@/components/lexai/AiOrb";
import { cn } from "@/lib/utils";

const SAMPLE_NEGOTIATION_CLAUSES = [
  {
    label: "Uncapped Indemnity",
    text: "The Service Provider shall indemnify and hold harmless the Client from any and all indirect, consequential, or punitive damages without monetary cap.",
  },
  {
    label: "Broad Non-Compete",
    text: "Contractor agrees not to provide similar services to any business worldwide for a period of five (5) years following termination of this Agreement.",
  },
];

export default function NegotiationAssistant() {
  const negotiateClause = useNegotiateClause();
  const { toast } = useToast();
  const [clause, setClause] = useState("");
  const [position, setPosition] = useState<"favorable" | "unfavorable">("unfavorable");
  const [suggestions, setSuggestions] = useState<
    Array<{ originalText: string; suggestedText: string; reasoning: string }>
  >([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleGenerate = async () => {
    if (clause.trim().length < 5) return;
    setSuggestions([]);
    try {
      const res = await negotiateClause.mutateAsync({
        data: { clause, position },
      });
      setSuggestions(res.suggestions || []);
      if (!res.suggestions?.length) {
        toast({
          title: "No revisions generated",
          description: "Try providing a more complete contract clause.",
        });
      }
    } catch (err: any) {
      toast({
        title: "Negotiation failed",
        description:
          err?.data?.error ||
          "Could not generate counter-proposals. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleCopy = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      <PageHeader
        backTo="/dashboard"
        backLabel="Dashboard"
        eyebrow="Redline Workbench"
        eyebrowIcon={<Scale className="w-3 h-3" />}
        title="Negotiation Assistant"
        serifTitle
        description="Generate balanced or protective counter-proposals with side-by-side before/after clause comparisons and legal reasoning."
      />

      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Input & Position */}
        <Card className="lg:col-span-5 border-slate-200/90 bg-white shadow-xs flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-950 flex items-center gap-2">
                <Scale className="w-4 h-4 text-indigo-600" />
                Clause &amp; Negotiation Stance
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose your bargaining objective and paste the clause.
              </p>
            </div>
            {clause && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setClause("")}
                className="h-7 text-xs text-slate-500 gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Clear
              </Button>
            )}
          </div>

          <CardContent className="p-5 flex-1 flex flex-col gap-4">
            {/* Position Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setPosition("unfavorable")}
                className={cn(
                  "flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-all",
                  position === "unfavorable"
                    ? "bg-white text-amber-800 shadow-xs border border-amber-200/70"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
                Unfavorable to Me
              </button>
              <button
                type="button"
                onClick={() => setPosition("favorable")}
                className={cn(
                  "flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-all",
                  position === "favorable"
                    ? "bg-white text-indigo-700 shadow-xs border border-indigo-200/70"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                Strengthen Further
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 mr-1">Samples:</span>
              {SAMPLE_NEGOTIATION_CLAUSES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => setClause(sample.text)}
                  className="text-xs px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200/80 text-slate-600 transition-colors"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <Textarea
              value={clause}
              onChange={(e) => setClause(e.target.value)}
              placeholder="Paste the contract clause you want to negotiate..."
              className="flex-1 min-h-[250px] resize-none text-sm sm:text-[15px] font-serif leading-relaxed border-slate-200 bg-slate-50/40 focus-visible:ring-indigo-500"
            />

            <Button
              onClick={handleGenerate}
              disabled={clause.trim().length < 5 || negotiateClause.isPending}
              className="bg-slate-950 hover:bg-slate-800 text-white w-full gap-2 h-10"
            >
              {negotiateClause.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Drafting Counter-Proposals...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-indigo-300" />
                  Generate Counter-Proposals
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Right: Before/After Comparisons */}
        <Card className="lg:col-span-7 border-slate-200/90 bg-white shadow-xs flex flex-col overflow-hidden">
          <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500" />
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-950 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                Redline Comparison &amp; Reasoning
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare original terms against suggested revisions before sending.
              </p>
            </div>
            {suggestions.length > 0 && (
              <Badge variant="outline" className="bg-white text-xs">
                {suggestions.length} option{suggestions.length > 1 ? "s" : ""}
              </Badge>
            )}
          </div>

          <CardContent className="p-5 flex-1 flex flex-col bg-slate-50/30">
            <AnimatePresence mode="wait">
              {negotiateClause.isPending ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center flex-1 min-h-[320px] text-slate-500 space-y-4"
                >
                  <AiOrb size="md" active />
                  <p className="text-sm font-medium">
                    Drafting balanced negotiation redlines...
                  </p>
                </motion.div>
              ) : suggestions.length > 0 ? (
                <motion.div
                  key="results"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-4"
                >
                  {suggestions.map((sug, idx) => (
                    <div
                      key={idx}
                      className="bg-white rounded-xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="outline"
                          className="bg-indigo-50 text-indigo-700 border-indigo-200 text-xs"
                        >
                          Counter-Proposal {idx + 1}
                        </Badge>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1.5 bg-white"
                          onClick={() => handleCopy(sug.suggestedText, idx)}
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              Copied Revision
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy Revision
                            </>
                          )}
                        </Button>
                      </div>

                      {/* Before / After Comparison */}
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 p-3 space-y-1.5">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                            Before (Original)
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed font-serif">
                            {sug.originalText || clause}
                          </p>
                        </div>

                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-1.5">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 flex items-center gap-1 font-semibold">
                            <ArrowRight className="w-3 h-3" />
                            After (Proposed)
                          </div>
                          <p className="text-xs sm:text-[13px] text-slate-900 leading-relaxed font-serif">
                            {sug.suggestedText}
                          </p>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2.5 border border-slate-100 leading-relaxed">
                        <span className="font-semibold text-slate-800">
                          Legal Reasoning:{" "}
                        </span>
                        {sug.reasoning}
                      </div>
                    </div>
                  ))}

                  <div className="flex gap-3 p-3.5 bg-amber-50/70 rounded-xl border border-amber-200/70 text-amber-900 text-xs">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <p className="leading-relaxed">
                      AI negotiation drafts are informational aids and should be reviewed by qualified counsel before execution.
                    </p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex-1 flex items-center justify-center min-h-[320px]"
                >
                  <EmptyState
                    variant="analysis"
                    title="No counter-proposals generated yet"
                    description="Paste a contract clause on the left, choose your negotiation position, and generate redline options."
                    className="py-6"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
