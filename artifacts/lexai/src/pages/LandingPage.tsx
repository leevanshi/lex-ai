import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  Scale,
  CheckCircle2,
  FileText,
  Lock,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  BookOpen,
  FileSearch,
  MessageSquareText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/lexai/BrandLogo";
import { AiOrb } from "@/components/lexai/AiOrb";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      {/* Navbar */}
      <nav className="sticky top-0 w-full bg-white/85 backdrop-blur-md border-b border-slate-200/80 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/">
            <BrandLogo size="md" />
          </Link>

          <div className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-slate-950 transition-colors">
              Capabilities
            </a>
            <a href="#workflow" className="hover:text-slate-950 transition-colors">
              Workflow
            </a>
            <a href="#pricing" className="hover:text-slate-950 transition-colors">
              Pricing
            </a>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/sign-in">
              <Button variant="ghost" size="sm" className="text-slate-700 hover:text-slate-950">
                Sign In
              </Button>
            </Link>
            <Link to="/sign-up">
              <Button size="sm" className="bg-slate-950 hover:bg-slate-800 text-white shadow-sm px-4">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      <main>
        {/* Hero Section */}
        <section className="relative pt-16 pb-24 lg:pt-24 lg:pb-28 overflow-hidden lex-grid-bg">
          <div className="absolute inset-0 lex-ambient-glow pointer-events-none" />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="grid lg:grid-cols-12 gap-12 items-center">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="lg:col-span-7 space-y-6"
              >
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200/90 shadow-xs text-xs font-medium text-slate-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  AI Legal Intelligence &amp; Document Platform
                </div>

                <h1 className="font-serif text-4xl sm:text-5xl lg:text-[62px] font-medium tracking-tight text-slate-950 leading-[1.08]">
                  Understand Indian law.{" "}
                  <span className="text-slate-500 italic">
                    Draft smarter. Research with verified sources.
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  LexAI equips founders and legal teams to generate tailored agreements, audit contracts for hidden risk, negotiate clauses, and ask legal questions grounded in statutory citations.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <Link to="/sign-up">
                    <Button
                      size="lg"
                      className="w-full sm:w-auto h-12 px-7 bg-slate-950 hover:bg-slate-800 text-white shadow-sm gap-2 text-sm font-medium"
                    >
                      Start Generating Free
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </Link>
                  <Link to="/sign-in">
                    <Button
                      size="lg"
                      variant="outline"
                      className="w-full sm:w-auto h-12 px-6 bg-white border-slate-200 text-slate-800 hover:bg-slate-50 gap-2 text-sm font-medium"
                    >
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      Open Ask LexAI
                    </Button>
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    No credit card required for free tier
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-indigo-600" />
                    Isolated per-user Clerk workspace
                  </span>
                </div>
              </motion.div>

              {/* Editorial Product Preview Card */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.12 }}
                className="lg:col-span-5"
              >
                <div className="rounded-2xl bg-slate-950 text-white p-6 sm:p-7 shadow-2xl border border-slate-800 relative overflow-hidden">
                  <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
                  <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-5">
                    <div className="flex items-center gap-3">
                      <AiOrb size="sm" active />
                      <div>
                        <p className="text-sm font-semibold text-white">LexAI Research Engine</p>
                        <p className="text-xs text-slate-400">Hybrid Retrieval &amp; Contract Audit</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                      Grounded
                    </span>
                  </div>

                  <div className="space-y-3.5">
                    {[
                      {
                        icon: MessageSquareText,
                        title: "Citation-Backed Legal Q&A",
                        desc: "Citizen & Lawyer modes with verified statutory excerpts and diagnostic confidence.",
                        tag: "RAG",
                      },
                      {
                        icon: FileSearch,
                        title: "Contract Risk & Redlining",
                        desc: "Upload PDF, DOCX, or TXT contracts to flag risky clauses and generate counter-proposals.",
                        tag: "Review",
                      },
                      {
                        icon: FileText,
                        title: "Guided Document Drafting",
                        desc: "Interactive multi-step questionnaires for NDAs, Service Agreements, IP & Employment.",
                        tag: "Drafting",
                      },
                    ].map((row, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-start gap-3.5"
                      >
                        <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center shrink-0 mt-0.5">
                          <row.icon className="w-4 h-4 text-indigo-300" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-white">{row.title}</p>
                            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                              {row.tag}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                            {row.desc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section id="capabilities" className="py-20 bg-white border-y border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-14 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">
                Platform Capabilities
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-slate-950">
                Engineered for legal clarity and speed.
              </h2>
              <p className="text-slate-600 text-base leading-relaxed">
                Move beyond static templates. LexAI combines structured document drafting, semantic contract analysis, and verified legal retrieval in one workspace.
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                {
                  icon: FileText,
                  title: "Dynamic Document Generator",
                  desc: "Step-by-step questionnaires tailored to your business context, ready to edit, print, or export to Markdown.",
                },
                {
                  icon: ShieldCheck,
                  title: "Contract Risk Detection",
                  desc: "Upload PDF, Word, or text agreements for automated chunking, vector indexing, and clause-level risk assessment.",
                },
                {
                  icon: MessageSquareText,
                  title: "Ask LexAI Legal Assistant",
                  desc: "Switch between Citizen and Lawyer modes to receive grounded answers with clickable statutory citation cards.",
                },
                {
                  icon: BookOpen,
                  title: "Clause Explainer",
                  desc: "Translate dense indemnification, IP, or liability clauses into clear plain-English explanations.",
                },
                {
                  icon: Scale,
                  title: "Negotiation Assistant",
                  desc: "Generate balanced or favorable counter-proposals with legal reasoning and one-click redline copying.",
                },
                {
                  icon: Lock,
                  title: "Verified Workspace Isolation",
                  desc: "Every document, contract chunk, and AI draft is scoped strictly to your authenticated Clerk account.",
                },
              ].map((feat, i) => (
                <div
                  key={i}
                  className="p-6 rounded-2xl bg-slate-50/70 border border-slate-200/80 hover:border-indigo-200 hover:bg-white hover:shadow-sm transition-all"
                >
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-center mb-4 text-slate-900">
                    <feat.icon className="w-5 h-5 text-indigo-600" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-950 mb-2">{feat.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Workflow Strip */}
        <section id="workflow" className="py-20 bg-slate-50/70 border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">
                Workflow
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-slate-950">
                From question to executed draft in minutes.
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  step: "01",
                  title: "Choose or Upload",
                  desc: "Select a legal agreement template or upload an existing PDF/DOCX contract for indexing.",
                },
                {
                  step: "02",
                  title: "Analyze & Ground",
                  desc: "Review flagged risks, query page-cited contract excerpts, or verify statutory provisions.",
                },
                {
                  step: "03",
                  title: "Refine & Export",
                  desc: "Generate negotiation counter-proposals, edit directly in the workspace, and export cleanly.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3"
                >
                  <span className="font-mono text-xs font-semibold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-100 inline-block">
                    STEP {item.step}
                  </span>
                  <h3 className="text-lg font-semibold text-slate-950">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-16 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">
                Plans
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-slate-950">
                Transparent pricing as your team grows.
              </h2>
              <p className="text-slate-600 text-base">
                Start free and upgrade when you need expanded agreement types and higher monthly limits.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto items-stretch">
              {/* Free Plan */}
              <div className="p-7 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col">
                <h3 className="text-lg font-semibold text-slate-950 mb-1">Free</h3>
                <p className="text-xs text-slate-500 mb-5">For individuals &amp; early exploration</p>
                <div className="flex items-baseline gap-1 mb-6">
                  <span className="text-4xl font-semibold tracking-tight text-slate-950">$0</span>
                  <span className="text-sm text-slate-500">/mo</span>
                </div>
                <ul className="space-y-3 mb-8 flex-1 text-sm text-slate-600">
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    3 documents per month
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    Non-Disclosure Agreements
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    Standard email support
                  </li>
                </ul>
                <Link to="/sign-up">
                  <Button className="w-full" variant="outline">
                    Get Started
                  </Button>
                </Link>
              </div>

              {/* Pro Plan */}
              <div className="p-7 rounded-2xl bg-slate-950 text-white border border-slate-800 shadow-xl flex flex-col relative">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-lg font-semibold">Pro</h3>
                  <span className="bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 text-[11px] font-medium px-2.5 py-0.5 rounded-full">
                    Most Popular
                  </span>
                </div>
                <p className="text-xs text-slate-400 mb-5">For active founders &amp; startups</p>
                <div className="flex items-baseline gap-1 mb-6">
                  <span className="text-4xl font-semibold tracking-tight">$29</span>
                  <span className="text-sm text-slate-400">/mo</span>
                </div>
                <ul className="space-y-3 mb-8 flex-1 text-sm text-slate-300">
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    20 documents per month
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    Service Agreements
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    IP Assignments
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    Employment Contracts
                  </li>
                </ul>
                <Link to="/sign-up">
                  <Button className="w-full bg-indigo-600 hover:bg-indigo-500 text-white border-0">
                    Upgrade to Pro
                  </Button>
                </Link>
              </div>

              {/* Enterprise Plan */}
              <div className="p-7 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col">
                <h3 className="text-lg font-semibold text-slate-950 mb-1">Enterprise</h3>
                <p className="text-xs text-slate-500 mb-5">For scaling organizations &amp; counsel</p>
                <div className="flex items-baseline gap-1 mb-6">
                  <span className="text-4xl font-semibold tracking-tight text-slate-950">$99</span>
                  <span className="text-sm text-slate-500">/mo</span>
                </div>
                <ul className="space-y-3 mb-8 flex-1 text-sm text-slate-600">
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    Unlimited documents
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    All document types
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    Custom Terms of Service
                  </li>
                  <li className="flex gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    Priority legal review
                  </li>
                </ul>
                <Link to="/sign-up">
                  <Button className="w-full" variant="outline">
                    Upgrade to Enterprise
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="bg-slate-950 text-slate-400 py-12 border-t border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center gap-6">
            <BrandLogo theme="dark" size="md" />
            <p className="text-xs text-center md:text-left max-w-md text-slate-400 leading-relaxed">
              LexAI provides AI-assisted legal document drafting and research software. We are not a law firm and do not provide formal legal representation.
            </p>
            <div className="text-xs text-slate-500">
              &copy; {new Date().getFullYear()} LexAI Inc. All rights reserved.
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
