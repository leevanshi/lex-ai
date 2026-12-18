import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  getListMyContractsQueryKey,
  useConfirmContractUpload,
  usePresignContractUpload,
  useUploadContract,
} from "@workspace/api-client-react";
import { useUser } from "@clerk/react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  ArrowRight,
  X,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/lexai/PageHeader";
import { AiOrb } from "@/components/lexai/AiOrb";
import { cn } from "@/lib/utils";

const PROCESSING_STEPS = [
  "Uploading document securely",
  "Extracting text via AI pipeline",
  "Chunking clauses for semantic search",
  "Generating vector embeddings",
  "Indexing into legal database",
  "Finalizing risk & RAG readiness",
];

export default function ContractUpload() {
  const { user } = useUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const presignUpload = usePresignContractUpload();
  const confirmUpload = useConfirmContractUpload();
  const uploadContract = useUploadContract();

  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadState, setUploadState] = useState<"idle" | "processing" | "done">("idle");
  const [stepIdx, setStepIdx] = useState(0);
  const [uploadedId, setUploadedId] = useState<number | null>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) validateAndSetFile(droppedFile);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const validateAndSetFile = (f: File) => {
    const ext = f.name.split(".").pop()?.toLowerCase() || "";
    const allowedExt = ["pdf", "doc", "docx", "txt"];
    if (!allowedExt.includes(ext)) {
      toast({
        title: "Unsupported file",
        description: "Please upload a PDF, DOC, DOCX, or TXT document.",
        variant: "destructive",
      });
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Maximum file size is 10MB.",
        variant: "destructive",
      });
      return;
    }
    setFile(f);
  };

  const inferMimeType = (f: File): string => {
    if (f.type) return f.type;
    const ext = f.name.split(".").pop()?.toLowerCase();
    if (ext === "pdf") return "application/pdf";
    if (ext === "docx")
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (ext === "doc") return "application/msword";
    return "text/plain";
  };

  const handleUpload = async () => {
    if (!file || !user?.id) return;

    setUploadState("processing");
    setStepIdx(0);

    const stepInterval = setInterval(() => {
      setStepIdx((prev) => Math.min(prev + 1, PROCESSING_STEPS.length - 1));
    }, 1100);

    try {
      const mimeType = inferMimeType(file);
      let contractId: number;

      const presign = await presignUpload.mutateAsync({
        data: {
          fileName: file.name,
          mimeType,
          fileSize: file.size,
        },
      });

      if (presign.storageEnabled && presign.uploadUrl && presign.storageKey) {
        const putResponse = await fetch(presign.uploadUrl, {
          method: "PUT",
          headers: presign.requiredHeaders || { "Content-Type": mimeType },
          body: file,
        });
        if (!putResponse.ok) {
          throw new Error(`Direct object storage upload failed (${putResponse.status})`);
        }
        const confirmed = await confirmUpload.mutateAsync({
          data: {
            storageKey: presign.storageKey,
            fileName: file.name,
            mimeType,
            fileSize: file.size,
            title: file.name,
          },
        });
        contractId = confirmed.contractId;
      } else {
        const data = await uploadContract.mutateAsync({
          data: { file, title: file.name },
        });
        contractId = data.contractId;
      }

      await queryClient.invalidateQueries({
        queryKey: getListMyContractsQueryKey(),
      });
      clearInterval(stepInterval);
      setStepIdx(PROCESSING_STEPS.length - 1);

      setTimeout(() => {
        setUploadState("done");
        setUploadedId(contractId);
      }, 500);
    } catch (error: any) {
      clearInterval(stepInterval);
      setUploadState("idle");
      const message =
        error?.data?.error ||
        (error instanceof Error ? error.message : "Could not process your contract.");
      toast({ title: "Upload failed", description: message, variant: "destructive" });
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <PageHeader
        backTo="/contracts"
        backLabel="All Contracts"
        eyebrow="Contract Intelligence"
        eyebrowIcon={<ShieldCheck className="w-3 h-3" />}
        title="Review Contract"
        serifTitle
        description="Upload an agreement to extract clauses, index semantic embeddings, and detect potential legal risks."
      />

      <Card className="border-slate-200/90 bg-white shadow-sm overflow-hidden">
        <AnimatePresence mode="wait">
          {uploadState === "idle" && (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <CardContent className="p-6 sm:p-8 space-y-6">
                <div
                  className={cn(
                    "relative border-2 border-dashed rounded-2xl p-10 sm:p-14 text-center transition-all",
                    isDragging
                      ? "border-indigo-500 bg-indigo-50/70 scale-[1.01]"
                      : "border-slate-200 bg-slate-50/60 hover:bg-slate-50 hover:border-slate-300"
                  )}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                >
                  <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-center">
                    <UploadCloud
                      className={cn(
                        "w-7 h-7 transition-colors",
                        isDragging ? "text-indigo-600" : "text-slate-600"
                      )}
                    />
                  </div>

                  <h3 className="text-base sm:text-lg font-semibold text-slate-950 mb-1">
                    Drag &amp; drop your contract here
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mb-5">
                    or select a file from your computer (max 10 MB)
                  </p>

                  <input
                    type="file"
                    id="file-upload"
                    className="hidden"
                    accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                    onChange={handleFileChange}
                  />
                  <Button
                    asChild
                    variant="outline"
                    className="bg-white border-slate-200 hover:bg-slate-50 shadow-xs"
                  >
                    <label htmlFor="file-upload" className="cursor-pointer">
                      Browse Files
                    </label>
                  </Button>

                  <div className="flex items-center justify-center gap-2 mt-6 flex-wrap">
                    {["PDF", "DOC", "DOCX", "TXT"].map((ext) => (
                      <span
                        key={ext}
                        className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-500"
                      >
                        {ext}
                      </span>
                    ))}
                  </div>
                </div>

                {file && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-indigo-50/60 border border-indigo-200/70 rounded-xl"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 bg-white rounded-lg border border-indigo-100 shadow-xs text-indigo-600 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 text-sm truncate">
                          {file.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {(file.size / 1024 / 1024).toFixed(2)} MB • Ready to index
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 text-slate-400 hover:text-slate-700"
                        onClick={() => setFile(null)}
                        title="Remove file"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                      <Button
                        onClick={handleUpload}
                        className="bg-slate-950 hover:bg-slate-800 text-white gap-2"
                      >
                        <Sparkles className="w-4 h-4 text-indigo-300" />
                        Analyze Contract
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </motion.div>
                )}
              </CardContent>
            </motion.div>
          )}

          {uploadState === "processing" && (
            <motion.div
              key="processing"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="p-8 sm:p-14 flex flex-col items-center justify-center text-center space-y-6"
            >
              <AiOrb size="lg" active />

              <div className="space-y-1.5">
                <h3 className="text-lg font-semibold text-slate-950">
                  {PROCESSING_STEPS[stepIdx]}
                </h3>
                <p className="text-xs text-slate-500">
                  Step {stepIdx + 1} of {PROCESSING_STEPS.length}
                </p>
              </div>

              <div className="w-full max-w-md space-y-3">
                <Progress
                  value={((stepIdx + 1) / PROCESSING_STEPS.length) * 100}
                  className="h-2"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left pt-2">
                  {PROCESSING_STEPS.map((label, idx) => {
                    const done = idx < stepIdx;
                    const current = idx === stepIdx;
                    return (
                      <div
                        key={label}
                        className={cn(
                          "flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-lg border",
                          done
                            ? "bg-emerald-50/70 border-emerald-200/70 text-emerald-700"
                            : current
                              ? "bg-indigo-50/80 border-indigo-200 text-indigo-800 font-medium"
                              : "bg-slate-50 border-slate-100 text-slate-400"
                        )}
                      >
                        <CheckCircle2
                          className={cn(
                            "w-3.5 h-3.5 shrink-0",
                            done
                              ? "text-emerald-600"
                              : current
                                ? "text-indigo-600 animate-pulse"
                                : "text-slate-300"
                          )}
                        />
                        <span className="truncate">{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {uploadState === "done" && (
            <motion.div
              key="done"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-10 sm:p-16 flex flex-col items-center justify-center text-center space-y-5"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", damping: 14 }}
                className="w-16 h-16 bg-emerald-50 border border-emerald-200 text-emerald-600 rounded-2xl flex items-center justify-center shadow-xs"
              >
                <CheckCircle2 className="w-8 h-8" />
              </motion.div>
              <div className="space-y-1.5">
                <h2 className="font-serif text-2xl font-medium text-slate-950">
                  Contract Indexed &amp; Ready
                </h2>
                <p className="text-sm text-slate-500 max-w-sm">
                  Your contract has been parsed, chunked, and prepared for risk analysis and page-cited Q&amp;A.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link to={`/contracts/${uploadedId}`}>
                  <Button
                    size="lg"
                    className="bg-slate-950 text-white hover:bg-slate-800 gap-2"
                  >
                    Open Contract Workspace
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  onClick={() => {
                    setFile(null);
                    setUploadState("idle");
                    setUploadedId(null);
                  }}
                >
                  Upload Another
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
    </div>
  );
}
