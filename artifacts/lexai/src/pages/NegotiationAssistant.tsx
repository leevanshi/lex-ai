import { useState } from "react";
import { Link } from "wouter";
import { useNegotiateClause } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Scale,
  Sparkles,
  Loader2,
  ThumbsUp,
  ThumbsDown,
  Copy,
  Check,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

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
        description: err?.data?.error || "Could not generate counter-proposals. Please try again.",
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
    <div className="max-w-5xl mx-auto space-y-6 pb-12 animate-in fade-in duration-500">
      <div className="flex items-center gap-4">
        <Link to="/dashboard">
          <Button variant="ghost" size="icon" className="text-slate-500 hover:text-slate-900">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
            Negotiation Assistant
          </h1>
          <p className="text-slate-500">
            Paste a contract clause and generate balanced or favorable redline counter-proposals.
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="border-slate-200 shadow-sm flex flex-col">
          <CardHeader className="bg-slate-50/50 pb-4">
            <CardTitle className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-indigo-600" />
              Clause & Position
            </CardTitle>
            <CardDescription>
              Specify whether the clause currently favors your side or the counterparty.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 flex-1 flex flex-col gap-4">
            <div className="flex gap-2">
              <Button
                type="button"
                variant={position === "unfavorable" ? "default" : "outline"}
                className={
                  position === "unfavorable"
                    ? "bg-amber-600 hover:bg-amber-700 text-white flex-1 gap-2"
                    : "flex-1 gap-2"
                }
                onClick={() => setPosition("unfavorable")}
              >
                <ThumbsDown className="w-4 h-4" /> Unfavorable to Me
              </Button>
              <Button
                type="button"
                variant={position === "favorable" ? "default" : "outline"}
                className={
                  position === "favorable"
                    ? "bg-indigo-600 hover:bg-indigo-700 text-white flex-1 gap-2"
                    : "flex-1 gap-2"
                }
                onClick={() => setPosition("favorable")}
              >
                <ThumbsUp className="w-4 h-4" /> Strengthen Further
              </Button>
            </div>

            <Textarea
              value={clause}
              onChange={(e) => setClause(e.target.value)}
              placeholder="e.g., The Service Provider shall indemnify and hold harmless the Client from any and all indirect, consequential, or punitive damages without monetary cap..."
              className="flex-1 min-h-[260px] resize-none text-base border-slate-200 focus-visible:ring-indigo-500"
            />

            <Button
              onClick={handleGenerate}
              disabled={clause.trim().length < 5 || negotiateClause.isPending}
              className="bg-indigo-600 hover:bg-indigo-700 w-full"
            >
              {negotiateClause.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Drafting Counter-Proposals...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" /> Generate Negotiation Suggestions
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm flex flex-col overflow-hidden relative">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 to-cyan-500" />
          <CardHeader className="bg-slate-50/50 pb-4">
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-600" />
              Suggested Revisions
            </CardTitle>
            <CardDescription>Actionable redline options with legal reasoning.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1 bg-slate-50/30">
            <AnimatePresence mode="wait">
              {negotiateClause.isPending ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center h-full min-h-[280px] text-slate-400 space-y-4"
                >
                  <div className="w-10 h-10 border-4 border-slate-200 border-t-blue-500 rounded-full animate-spin" />
                  <p>Drafting balanced negotiation alternatives...</p>
                </motion.div>
              ) : suggestions.length > 0 ? (
                <motion.div
                  key="results"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-4"
                >
                  {suggestions.map((sug, idx) => (
                    <div
                      key={idx}
                      className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200">
                          Option {idx + 1}
                        </Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs gap-1"
                          onClick={() => handleCopy(sug.suggestedText, idx)}
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" /> Copy Revision
                            </>
                          )}
                        </Button>
                      </div>
                      <div className="text-sm text-slate-800 bg-slate-50 border border-slate-100 rounded-lg p-3 leading-relaxed">
                        {sug.suggestedText}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        <span className="font-semibold text-slate-800">Reasoning: </span>
                        {sug.reasoning}
                      </p>
                    </div>
                  ))}
                  <div className="flex gap-3 p-4 bg-amber-50 rounded-xl border border-amber-100 text-amber-800 text-xs">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                    <p>
                      AI negotiation drafts are informational aids and should be reviewed by qualified counsel before execution.
                    </p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex flex-col items-center justify-center h-full min-h-[280px] text-slate-400 text-center p-6"
                >
                  <Scale className="w-12 h-12 mb-4 opacity-20" />
                  <p>Counter-proposals and negotiation reasoning will appear here.</p>
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
