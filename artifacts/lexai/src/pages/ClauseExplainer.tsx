import { useState } from "react";
import { useExplainClause } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  BookOpenText,
  Loader2,
  AlertTriangle,
  Copy,
  Check,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/lexai/PageHeader";
import { MarkdownRenderer } from "@/components/lexai/MarkdownRenderer";
import { EmptyState } from "@/components/lexai/EmptyState";
import { AiOrb } from "@/components/lexai/AiOrb";

const SAMPLE_CLAUSES = [
  {
    label: "Indemnification",
    text: "The Service Provider shall indemnify, defend, and hold harmless the Client and its affiliates from and against any and all claims, damages, losses, liabilities, costs, and reasonable attorneys' fees arising out of or relating to any breach of this Agreement.",
  },
  {
    label: "IP Assignment",
    text: "All deliverables, inventions, source code, and work product conceived or reduced to practice by Contractor during the Engagement shall constitute works made for hire and are hereby irrevocably assigned to Company worldwide in perpetuity.",
  },
  {
    label: "Limitation of Liability",
    text: "In no event shall either party be liable for any indirect, incidental, consequential, special, or punitive damages, and each party's aggregate liability shall not exceed the fees paid in the preceding twelve (12) months.",
  },
];

export default function ClauseExplainer() {
  const explainClause = useExplainClause();
  const [clause, setClause] = useState("");
  const [explainedSource, setExplainedSource] = useState("");
  const [explanation, setExplanation] = useState("");
  const [copied, setCopied] = useState(false);

  const handleExplain = async () => {
    if (clause.trim().length < 5) return;
    setExplanation("");
    setExplainedSource(clause.trim());
    try {
      const res = await explainClause.mutateAsync({
        data: { clause: clause.trim() },
      });
      setExplanation(res.explanation);
    } catch (err: any) {
      console.error(err);
      setExplanation(
        err?.data?.error ||
          "Failed to generate explanation. Please try again later.",
      );
    }
  };

  const handleCopy = async () => {
    if (!explanation) return;
    await navigator.clipboard.writeText(explanation);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <PageHeader
        backTo="/dashboard"
        backLabel="Dashboard"
        eyebrow="Plain-English Legal Briefs"
        eyebrowIcon={<BookOpenText className="w-3 h-3" />}
        title="Clause Explainer"
        serifTitle
        description="Paste complex contractual language to reveal hidden obligations, rights, and practical implications in plain English."
      />

      <div className="grid lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Legal Clause Input */}
        <Card className="border-slate-200/90 bg-white shadow-xs flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-950 flex items-center gap-2">
                <BookOpenText className="w-4 h-4 text-indigo-600" />
                Original Legal Clause
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Paste any contract provision or select a sample below.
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
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 mr-1">Samples:</span>
              {SAMPLE_CLAUSES.map((sample) => (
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
              placeholder="e.g., Party A shall indemnify and hold harmless Party B from and against any and all claims..."
              className="flex-1 min-h-[270px] resize-none text-sm sm:text-[15px] font-serif leading-relaxed border-slate-200 bg-slate-50/40 focus-visible:ring-indigo-500"
            />

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-mono text-slate-400">
                {clause.length} chars
              </span>
              <Button
                onClick={handleExplain}
                disabled={clause.trim().length < 5 || explainClause.isPending}
                className="bg-slate-950 hover:bg-slate-800 text-white gap-2"
              >
                {explainClause.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-indigo-300" />
                    Explain in Plain English
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Right: Simplified Explanation */}
        <Card className="border-slate-200/90 bg-white shadow-xs flex flex-col overflow-hidden relative">
          <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-500" />
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-950 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Plain-English Breakdown
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Clear distinction between original text and simplified meaning.
              </p>
            </div>
            {explanation && !explainClause.isPending && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopy}
                className="h-7 text-xs gap-1 bg-white"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </>
                )}
              </Button>
            )}
          </div>

          <CardContent className="p-5 flex-1 flex flex-col bg-slate-50/30">
            <AnimatePresence mode="wait">
              {explainClause.isPending ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center flex-1 min-h-[300px] text-slate-500 space-y-4"
                >
                  <AiOrb size="md" active />
                  <p className="text-sm font-medium">
                    Translating legal syntax into plain English...
                  </p>
                </motion.div>
              ) : explanation ? (
                <motion.div
                  key="result"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-4 flex-1 flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    {explainedSource && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          Original Clause
                        </span>
                        <p className="text-xs font-serif italic text-slate-600 line-clamp-3 leading-relaxed">
                          &ldquo;{explainedSource}&rdquo;
                        </p>
                      </div>
                    )}

                    <div className="rounded-xl border border-emerald-200/70 bg-white p-5 shadow-xs space-y-2">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 font-semibold">
                        Simplified Explanation
                      </span>
                      <MarkdownRenderer content={explanation} />
                    </div>
                  </div>

                  <div className="flex gap-3 p-3.5 bg-amber-50/70 rounded-xl border border-amber-200/70 text-amber-900 text-xs">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <p className="leading-relaxed">
                      This explanation is AI-generated for informational purposes and does not constitute formal legal advice.
                    </p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex-1 flex items-center justify-center min-h-[300px]"
                >
                  <EmptyState
                    variant="analysis"
                    title="Ready to translate legalese"
                    description="Enter a contract clause on the left and click Explain to view a structured plain-English breakdown."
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
