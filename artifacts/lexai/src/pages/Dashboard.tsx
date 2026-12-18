import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  useGetDashboardStats,
  useListDocuments,
  useListMyContracts,
} from "@workspace/api-client-react";
import { useUser } from "@clerk/react";
import {
  FileText,
  ArrowRight,
  Plus,
  Clock,
  MessageSquareText,
  FileSignature,
  FileSearch,
  ShieldAlert,
  BookOpen,
  Scale,
  Sparkles,
  CheckCircle2,
  Send,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AiOrb } from "@/components/lexai/AiOrb";
import { AnimatedCounter } from "@/components/lexai/AnimatedCounter";
import { StatusBadge } from "@/components/lexai/StatusBadge";
import { EmptyState } from "@/components/lexai/EmptyState";
import { format } from "date-fns";
import { motion } from "framer-motion";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const SUGGESTED_LEGAL_PROMPTS = [
  "My landlord has refused to return my security deposit.",
  "What is the notice period for a Section 138 cheque bounce?",
  "Key clauses needed in an Indian startup IP assignment.",
];

export default function Dashboard() {
  const { user } = useUser();
  const [, setLocation] = useLocation();
  const [spotlightPrompt, setSpotlightPrompt] = useState("");
  const [activityTab, setActivityTab] = useState<"documents" | "contracts">("documents");

  const { data: stats, isLoading: isStatsLoading } = useGetDashboardStats();
  const { data: recentDocs, isLoading: isDocsLoading } = useListDocuments();
  const { data: contracts, isLoading: isContractsLoading } = useListMyContracts();

  const docsToDisplay = recentDocs?.slice(0, 5) || [];
  const contractsToDisplay = contracts?.slice(0, 5) || [];
  const totalContracts = contracts?.length || 0;
  const readyContracts = contracts?.filter((c) => c.status === "ready").length || 0;
  const planLimit = stats?.planLimits?.limit;
  const planUsed = stats?.planLimits?.used ?? stats?.documentsThisMonth ?? 0;

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const userName = user?.firstName || "there";

  const handleSpotlightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = spotlightPrompt.trim();
    if (!q) {
      setLocation("/ask");
      return;
    }
    setLocation(`/ask?q=${encodeURIComponent(q)}`);
  };

  const statCards = [
    {
      title: "Documents Generated",
      value: stats?.totalDocuments || 0,
      loading: isStatsLoading,
      icon: FileSignature,
      context: "All-time workspace drafts",
      accent: "text-indigo-600 bg-indigo-50 border-indigo-100",
      bar: "from-indigo-500 to-violet-500",
    },
    {
      title: "Contracts Uploaded",
      value: totalContracts,
      loading: isContractsLoading,
      icon: FileSearch,
      context: totalContracts === 1 ? "1 agreement stored" : `${totalContracts} agreements stored`,
      accent: "text-slate-700 bg-slate-100 border-slate-200",
      bar: "from-slate-700 to-slate-500",
    },
    {
      title: "Contracts Indexed",
      value: readyContracts,
      loading: isContractsLoading,
      icon: CheckCircle2,
      context:
        totalContracts > 0
          ? `${readyContracts} of ${totalContracts} ready for RAG`
          : "Upload a contract to index",
      accent: "text-emerald-600 bg-emerald-50 border-emerald-100",
      bar: "from-emerald-500 to-teal-500",
    },
    {
      title: "Usage This Month",
      value: stats?.documentsThisMonth || 0,
      loading: isStatsLoading,
      icon: BookOpen,
      context: planLimit
        ? `${planUsed} of ${planLimit} monthly quota`
        : "Unlimited plan quota",
      accent: "text-amber-600 bg-amber-50 border-amber-100",
      bar: "from-amber-500 to-orange-500",
    },
  ];

  const workspaceFeatures = [
    {
      title: "AI Document Generator",
      desc: "Draft tailored NDAs, service agreements, employment contracts, and IP assignments.",
      link: "/documents/new",
      icon: FileText,
      tag: "Drafting",
      accent: "text-indigo-600 bg-indigo-50 border-indigo-100",
    },
    {
      title: "Contract Review",
      desc: "Upload PDF, DOCX, or TXT contracts to uncover risky clauses and query page citations.",
      link: "/contracts/review",
      icon: ShieldAlert,
      tag: "Risk Audit",
      accent: "text-emerald-600 bg-emerald-50 border-emerald-100",
    },
    {
      title: "Legal Assistant",
      desc: "Research Indian statutes and legal workflows with verified citations and confidence scores.",
      link: "/ask",
      icon: MessageSquareText,
      tag: "Research",
      accent: "text-violet-600 bg-violet-50 border-violet-100",
    },
    {
      title: "Clause Explainer",
      desc: "Break down dense contractual obligations and legalese into clear, plain-English briefs.",
      link: "/explain",
      icon: BookOpen,
      tag: "Clarity",
      accent: "text-amber-600 bg-amber-50 border-amber-100",
    },
    {
      title: "Negotiation Assistant",
      desc: "Generate balanced or favorable redline counter-proposals with actionable legal reasoning.",
      link: "/negotiate",
      icon: Scale,
      tag: "Redlines",
      accent: "text-sky-600 bg-sky-50 border-sky-100",
    },
  ];

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-8 pb-12"
    >
      {/* A. Welcome Section */}
      <motion.section
        variants={itemVariants}
        className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_70%_at_95%_10%,rgba(79,70,229,0.08),transparent_70%)] pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4 sm:gap-5">
            <div className="hidden sm:block pt-0.5">
              <AiOrb size="md" active />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 bg-indigo-50/80 border border-indigo-200/60 px-2.5 py-0.5 rounded-full">
                <Sparkles className="w-3 h-3" />
                LexAI Workspace
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-slate-950">
                {greeting}, {userName}
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-500 max-w-xl leading-relaxed">
                Draft compliant agreements, analyze contract risk, and verify Indian legal provisions from one focused workspace.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link to="/documents/new">
              <Button className="gap-2 bg-slate-950 hover:bg-slate-800 text-white shadow-sm h-10 px-5">
                <Plus className="w-4 h-4 text-indigo-300" />
                Create Document
              </Button>
            </Link>
            <Link to="/contracts/review">
              <Button
                variant="outline"
                className="gap-2 bg-white border-slate-200 text-slate-800 hover:bg-slate-50 h-10 px-4"
              >
                <FileSearch className="w-4 h-4 text-indigo-600" />
                Review Contract
              </Button>
            </Link>
          </div>
        </div>
      </motion.section>

      {/* B. Statistics Section */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat, i) => (
          <motion.div
            key={i}
            variants={itemVariants}
            whileHover={{ y: -3 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
          >
            <Card className="border-slate-200/90 bg-white shadow-xs hover:shadow-md transition-shadow overflow-hidden relative group">
              <div
                className={`absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r ${stat.bar} opacity-75 group-hover:opacity-100 transition-opacity`}
              />
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    {stat.title}
                  </span>
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center ${stat.accent}`}
                  >
                    <stat.icon className="w-4 h-4" />
                  </div>
                </div>
                {stat.loading ? (
                  <Skeleton className="h-8 w-16" />
                ) : (
                  <div className="text-3xl font-semibold tracking-tight text-slate-950">
                    <AnimatedCounter value={stat.value} />
                  </div>
                )}
                <p className="text-xs text-slate-400 truncate">{stat.context}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </section>

      {/* E. AI Assistant Spotlight */}
      <motion.section variants={itemVariants}>
        <div className="rounded-2xl bg-slate-950 text-white p-6 sm:p-8 border border-slate-800 shadow-lg relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-16 w-56 h-56 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 grid lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center gap-3">
                <AiOrb size="sm" active />
                <span className="text-xs font-mono uppercase tracking-[0.14em] text-indigo-300">
                  Ask LexAI Assistant
                </span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-white">
                Source-grounded legal intelligence on demand.
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Query Indian statutory provisions and precedents in Citizen or Lawyer mode with verifiable citation excerpts.
              </p>
            </div>

            <div className="lg:col-span-7 space-y-3.5">
              <form
                onSubmit={handleSpotlightSubmit}
                className="flex flex-col sm:flex-row gap-2.5 bg-white/[0.06] p-2 rounded-xl border border-white/15 focus-within:border-indigo-400/60 transition-colors"
              >
                <Input
                  value={spotlightPrompt}
                  onChange={(e) => setSpotlightPrompt(e.target.value)}
                  placeholder="Ask a legal question (e.g., rights on security deposit withholding)..."
                  className="bg-transparent border-0 text-white placeholder:text-slate-400 focus-visible:ring-0 h-10 text-sm"
                />
                <Button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-500 text-white shrink-0 h-10 px-4 gap-2"
                >
                  <span>Ask LexAI</span>
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-400 mr-1">Suggested:</span>
                {SUGGESTED_LEGAL_PROMPTS.map((prompt) => (
                  <Link
                    key={prompt}
                    to={`/ask?q=${encodeURIComponent(prompt)}`}
                    className="text-xs px-2.5 py-1 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-slate-200 transition-colors truncate max-w-full"
                  >
                    {prompt}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* C. AI Workspace / Quick Actions */}
      <motion.section variants={itemVariants} className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-950 tracking-tight">
              AI Legal Suite
            </h2>
            <p className="text-sm text-slate-500">
              Specialized workflows built for drafting, auditing, and negotiation.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workspaceFeatures.map((action, i) => (
            <motion.div
              key={i}
              whileHover={{ y: -3 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
            >
              <Link to={action.link} className="block h-full">
                <Card className="h-full border-slate-200/90 bg-white shadow-xs hover:shadow-md hover:border-indigo-200/90 transition-all cursor-pointer group">
                  <CardContent className="p-5 flex flex-col h-full justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center ${action.accent} group-hover:scale-105 transition-transform`}
                        >
                          <action.icon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                          {action.tag}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-slate-950 group-hover:text-indigo-700 transition-colors">
                          {action.title}
                        </h3>
                        <p className="text-sm text-slate-500 mt-1 leading-relaxed">
                          {action.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center text-xs font-medium text-slate-600 group-hover:text-indigo-600 transition-colors pt-2 border-t border-slate-100">
                      <span>Open tool</span>
                      <ArrowRight className="w-3.5 h-3.5 ml-1.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      </motion.section>

      {/* D. Recent Activity */}
      <motion.section variants={itemVariants} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-950 tracking-tight">
              Recent Activity
            </h2>
            <p className="text-sm text-slate-500">
              Jump back into your latest generated drafts and uploaded contracts.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setActivityTab("documents")}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  activityTab === "documents"
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Documents ({recentDocs?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setActivityTab("contracts")}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  activityTab === "contracts"
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Contracts ({contracts?.length || 0})
              </button>
            </div>

            <Link to={activityTab === "documents" ? "/documents" : "/contracts"}>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 gap-1"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>

        <Card className="border-slate-200/90 bg-white shadow-xs overflow-hidden">
          <CardContent className="p-0">
            {activityTab === "documents" ? (
              isDocsLoading ? (
                <div className="divide-y divide-slate-100">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="p-4 flex items-center gap-4">
                      <Skeleton className="h-10 w-10 rounded-lg" />
                      <div className="space-y-2 flex-1">
                        <Skeleton className="h-4 w-1/3" />
                        <Skeleton className="h-3.5 w-1/4" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : docsToDisplay.length === 0 ? (
                <EmptyState
                  variant="documents"
                  title="No generated documents yet"
                  description="Launch the guided wizard to draft your first NDA, service agreement, or employment contract."
                  action={
                    <Link to="/documents/new">
                      <Button className="bg-slate-950 hover:bg-slate-800 text-white gap-2">
                        <Plus className="w-4 h-4" />
                        Create Document
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {docsToDisplay.map((doc: any) => (
                    <Link key={doc.id} to={`/documents/${doc.id}`}>
                      <div className="flex items-center justify-between gap-4 p-4 sm:px-6 hover:bg-slate-50/80 transition-colors cursor-pointer group">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 group-hover:bg-indigo-100/80 transition-colors">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate group-hover:text-indigo-700 transition-colors">
                              {doc.title}
                            </p>
                            <p className="text-xs text-slate-500 capitalize mt-0.5 truncate">
                              {doc.type.replace(/[-_]/g, " ")}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-400">
                            <Clock className="w-3.5 h-3.5" />
                            {doc.createdAt
                              ? format(new Date(doc.createdAt), "MMM d, yyyy")
                              : ""}
                          </span>
                          <StatusBadge status={doc.status} />
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )
            ) : isContractsLoading ? (
              <div className="divide-y divide-slate-100">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="p-4 flex items-center gap-4">
                    <Skeleton className="h-10 w-10 rounded-lg" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-3.5 w-1/4" />
                    </div>
                  </div>
                ))}
              </div>
            ) : contractsToDisplay.length === 0 ? (
              <EmptyState
                variant="contracts"
                title="No contracts uploaded yet"
                description="Upload a PDF, DOCX, or TXT contract to run AI risk analysis and page-cited Q&A."
                action={
                  <Link to="/contracts/review">
                    <Button className="bg-slate-950 hover:bg-slate-800 text-white gap-2">
                      <FileSearch className="w-4 h-4" />
                      Review Contract
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {contractsToDisplay.map((contract: any) => (
                  <Link key={contract.id} to={`/contracts/${contract.id}`}>
                    <div className="flex items-center justify-between gap-4 p-4 sm:px-6 hover:bg-slate-50/80 transition-colors cursor-pointer group">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                          <FileSearch className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate group-hover:text-indigo-700 transition-colors">
                            {contract.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {contract.fileName} • {Math.max(1, Math.round(contract.fileSize / 1024))} KB
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-400">
                          <Clock className="w-3.5 h-3.5" />
                          {contract.uploadedAt
                            ? format(new Date(contract.uploadedAt), "MMM d, yyyy")
                            : ""}
                        </span>
                        <StatusBadge status={contract.status} />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.section>
    </motion.div>
  );
}
