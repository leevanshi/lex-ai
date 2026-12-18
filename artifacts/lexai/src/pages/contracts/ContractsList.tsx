import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  getListMyContractsQueryKey,
  useListMyContracts,
  useDeleteContract,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  FileText,
  Search,
  Clock,
  UploadCloud,
  Trash2,
  Loader2,
  LayoutGrid,
  List as ListIcon,
  ArrowUpRight,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/lexai/PageHeader";
import { StatusBadge } from "@/components/lexai/StatusBadge";
import { EmptyState } from "@/components/lexai/EmptyState";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

export default function ContractsList() {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: contracts, isLoading } = useListMyContracts();
  const deleteContract = useDeleteContract();
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    return (contracts || []).filter((c) => {
      const matchesSearch =
        c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.fileName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus =
        statusFilter === "all" || c.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [contracts, searchTerm, statusFilter]);

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDeletingId(id);
    try {
      await deleteContract.mutateAsync({ id });
      await queryClient.invalidateQueries({
        queryKey: getListMyContractsQueryKey(),
      });
      toast({
        title: "Contract deleted",
        description: "Removed contract and indexed chunks.",
      });
    } catch {
      toast({
        title: "Delete failed",
        description: "Could not delete the selected contract.",
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        eyebrow="Contract Vault"
        title="Contracts"
        serifTitle
        description="Review uploaded agreements, inspect AI risk findings, and query indexed page citations."
        actions={
          <Link to="/contracts/review">
            <Button className="gap-2 bg-slate-950 hover:bg-slate-800 text-white shadow-sm">
              <UploadCloud className="w-4 h-4 text-indigo-300" />
              Upload Contract
            </Button>
          </Link>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-xs">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Search uploaded contracts by title or filename..."
            className="pl-9 bg-slate-50/70 border-slate-200 h-9 text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2.5 flex-wrap">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200/70">
            {(["all", "ready", "processing", "error"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors",
                  statusFilter === status
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-600 hover:text-slate-950"
                )}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200/70">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "p-1.5 rounded-md transition-colors",
                viewMode === "list"
                  ? "bg-white text-slate-950 shadow-xs"
                  : "text-slate-500 hover:text-slate-900"
              )}
              aria-label="List view"
            >
              <ListIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={cn(
                "p-1.5 rounded-md transition-colors",
                viewMode === "grid"
                  ? "bg-white text-slate-950 shadow-xs"
                  : "text-slate-500 hover:text-slate-900"
              )}
              aria-label="Grid view"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs divide-y divide-slate-100">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-4 flex items-center gap-4">
              <Skeleton className="w-10 h-10 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3.5 w-1/4" />
              </div>
              <Skeleton className="h-7 w-20 rounded-full" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="border-slate-200/90 bg-white shadow-xs">
          <EmptyState
            variant={searchTerm || statusFilter !== "all" ? "search" : "contracts"}
            title={
              searchTerm || statusFilter !== "all"
                ? "No matching contracts"
                : "No contracts uploaded yet"
            }
            description={
              searchTerm || statusFilter !== "all"
                ? "Try clearing your search query or adjusting the status filter."
                : "Upload a PDF, DOCX, or TXT contract to run AI risk analysis and page-cited RAG queries."
            }
            action={
              searchTerm || statusFilter !== "all" ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchTerm("");
                    setStatusFilter("all");
                  }}
                >
                  Clear Filters
                </Button>
              ) : (
                <Link to="/contracts/review">
                  <Button className="bg-slate-950 hover:bg-slate-800 text-white gap-2">
                    <UploadCloud className="w-4 h-4" />
                    Upload Contract
                  </Button>
                </Link>
              )
            }
          />
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((contract, idx) => (
            <motion.div
              key={contract.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
            >
              <Link to={`/contracts/${contract.id}`} className="block h-full">
                <Card className="h-full border-slate-200/90 bg-white shadow-xs hover:shadow-md hover:border-indigo-200 transition-all group">
                  <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <StatusBadge status={contract.status} />
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-950 group-hover:text-indigo-700 transition-colors line-clamp-1">
                          {contract.title}
                        </h3>
                        <p className="text-xs text-slate-500 mt-1 truncate">
                          {contract.fileName} •{" "}
                          {Math.max(1, Math.round(contract.fileSize / 1024))} KB
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {contract.uploadedAt
                          ? format(new Date(contract.uploadedAt), "MMM d, yyyy")
                          : "Unknown"}
                      </span>

                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50"
                          disabled={deletingId === contract.id}
                          onClick={(e) => handleDelete(e, contract.id)}
                          title="Delete contract"
                        >
                          {deletingId === contract.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </Button>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden divide-y divide-slate-100">
          {filtered.map((contract) => (
            <Link key={contract.id} to={`/contracts/${contract.id}`}>
              <div className="p-4 sm:px-6 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer group">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors truncate">
                      {contract.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5 text-xs text-slate-500">
                      <span className="truncate max-w-[240px]">{contract.fileName}</span>
                      <span>•</span>
                      <span>{Math.max(1, Math.round(contract.fileSize / 1024))} KB</span>
                      <span>•</span>
                      <span className="text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {contract.uploadedAt
                          ? format(new Date(contract.uploadedAt), "MMM d, yyyy")
                          : "Unknown date"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 sm:ml-auto ml-14 shrink-0">
                  <StatusBadge status={contract.status} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                    disabled={deletingId === contract.id}
                    onClick={(e) => handleDelete(e, contract.id)}
                    title="Delete contract"
                  >
                    {deletingId === contract.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
