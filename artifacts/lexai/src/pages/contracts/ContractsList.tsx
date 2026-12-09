import { useState } from "react";
import { Link } from "wouter";
import { getListMyContractsQueryKey, useListMyContracts, useDeleteContract } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  FileText,
  Search,
  Clock,
  CheckCircle2,
  AlertCircle,
  UploadCloud,
  Trash2,
  Loader2,
  FileWarning,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";

export default function ContractsList() {
  const [searchTerm, setSearchTerm] = useState("");
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: contracts, isLoading } = useListMyContracts();
  const deleteContract = useDeleteContract();
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const filtered = contracts?.filter(
    (c) =>
      c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.fileName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDeletingId(id);
    try {
      await deleteContract.mutateAsync({ id });
      await queryClient.invalidateQueries({ queryKey: getListMyContractsQueryKey() });
      toast({ title: "Contract deleted", description: "Removed contract and indexed chunks." });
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
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Contracts</h1>
          <p className="text-slate-500 mt-1">
            Review uploaded agreements, run risk analysis, and query indexed clauses.
          </p>
        </div>
        <Link to="/contracts/review">
          <Button className="gap-2 shadow-sm bg-indigo-600 hover:bg-indigo-700">
            <UploadCloud className="w-4 h-4" />
            Upload Contract
          </Button>
        </Link>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Search uploaded contracts..."
            className="pl-9 bg-slate-50 border-slate-200"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-4 flex items-center gap-4">
                <Skeleton className="w-10 h-10 rounded" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-1/3" />
                  <Skeleton className="h-4 w-1/4" />
                </div>
                <Skeleton className="h-8 w-20" />
              </div>
            ))}
          </div>
        ) : !filtered || filtered.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center px-4">
            <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
              <FileText className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-medium text-slate-900 mb-1">No contracts found</h3>
            <p className="text-slate-500 max-w-sm mb-6">
              {searchTerm
                ? "No uploaded contracts match your search."
                : "Upload a PDF, DOCX, or TXT contract to run risk analysis and page-cited RAG queries."}
            </p>
            {searchTerm ? (
              <Button variant="outline" onClick={() => setSearchTerm("")}>
                Clear Search
              </Button>
            ) : (
              <Link to="/contracts/review">
                <Button className="bg-indigo-600 hover:bg-indigo-700">Upload Contract</Button>
              </Link>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((contract) => (
              <Link key={contract.id} to={`/contracts/${contract.id}`}>
                <div className="p-4 sm:p-5 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer group">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
                        {contract.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-slate-500">
                        <span>{contract.fileName}</span>
                        <span>{(contract.fileSize / 1024).toFixed(0)} KB</span>
                        <span className="text-slate-400 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          {contract.uploadedAt
                            ? format(new Date(contract.uploadedAt), "MMM d, yyyy")
                            : "Unknown date"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:ml-auto ml-14">
                    <div
                      className={`text-xs px-2.5 py-1 rounded-full font-medium inline-flex items-center gap-1.5 ${
                        contract.status === "ready"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                          : contract.status === "error"
                            ? "bg-red-50 text-red-700 border border-red-100"
                            : "bg-amber-50 text-amber-700 border border-amber-100"
                      }`}
                    >
                      {contract.status === "ready" ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : contract.status === "error" ? (
                        <FileWarning className="w-3 h-3" />
                      ) : (
                        <AlertCircle className="w-3 h-3" />
                      )}
                      <span className="capitalize">{contract.status}</span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-slate-400 hover:text-red-600 hover:bg-red-50"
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
    </div>
  );
}
