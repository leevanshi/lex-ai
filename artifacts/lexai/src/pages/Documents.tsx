import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useGetDocumentTypes, useListDocuments } from "@workspace/api-client-react";
import { format } from "date-fns";
import {
  FileText,
  Search,
  Filter,
  Clock,
  Plus,
  LayoutGrid,
  List as ListIcon,
  ArrowUpDown,
  ArrowUpRight,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/lexai/PageHeader";
import { StatusBadge } from "@/components/lexai/StatusBadge";
import { EmptyState } from "@/components/lexai/EmptyState";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

export default function Documents() {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title">("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const { data: documentTypes } = useGetDocumentTypes();
  const { data: documents, isLoading } = useListDocuments({
    status: statusFilter !== "all" ? statusFilter : undefined,
    type: typeFilter !== "all" ? typeFilter : undefined,
  });

  const filteredDocs = useMemo(() => {
    const matches = (documents || []).filter(
      (doc) =>
        doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.type.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return [...matches].sort((a, b) => {
      if (sortBy === "title") {
        return a.title.localeCompare(b.title);
      }
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return sortBy === "oldest" ? timeA - timeB : timeB - timeA;
    });
  }, [documents, searchTerm, sortBy]);

  const hasActiveFilters =
    Boolean(searchTerm) || statusFilter !== "all" || typeFilter !== "all";

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        eyebrow="Document Library"
        title="Documents"
        serifTitle
        description="Browse, filter, edit, and export your AI-generated legal agreements."
        actions={
          <Link to="/documents/new">
            <Button className="gap-2 bg-slate-950 hover:bg-slate-800 text-white shadow-sm">
              <Plus className="w-4 h-4 text-indigo-300" />
              New Document
            </Button>
          </Link>
        }
      />

      {/* Search, Filters & Sort */}
      <div className="flex flex-col lg:flex-row gap-3 bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-xs">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Search documents by title or type..."
            className="pl-9 bg-slate-50/70 border-slate-200 h-9 text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[135px] bg-slate-50/70 h-9 text-xs">
              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-500" />
                <SelectValue placeholder="Status" />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[165px] bg-slate-50/70 h-9 text-xs">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {documentTypes && documentTypes.length > 0 ? (
                documentTypes.map((dt) => (
                  <SelectItem key={dt.id} value={dt.id}>
                    {dt.name}
                  </SelectItem>
                ))
              ) : (
                <>
                  <SelectItem value="nda">NDA</SelectItem>
                  <SelectItem value="service-agreement">Service Agreement</SelectItem>
                  <SelectItem value="ip-assignment">IP Assignment</SelectItem>
                  <SelectItem value="employment-contract">Employment Contract</SelectItem>
                  <SelectItem value="terms-of-service">Terms of Service</SelectItem>
                  <SelectItem value="privacy-policy">Privacy Policy</SelectItem>
                  <SelectItem value="founder-agreement">Co-Founder Agreement</SelectItem>
                </>
              )}
            </SelectContent>
          </Select>

          <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
            <SelectTrigger className="w-[140px] bg-slate-50/70 h-9 text-xs">
              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
                <SelectValue placeholder="Sort" />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="oldest">Oldest first</SelectItem>
              <SelectItem value="title">Title A–Z</SelectItem>
            </SelectContent>
          </Select>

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

      {/* Document List / Grid */}
      {isLoading ? (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs divide-y divide-slate-100">
          {[1, 2, 3, 4].map((i) => (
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
      ) : filteredDocs.length === 0 ? (
        <Card className="border-slate-200/90 bg-white shadow-xs">
          <EmptyState
            variant={hasActiveFilters ? "search" : "documents"}
            title={
              hasActiveFilters
                ? "No matching documents found"
                : "Your document library is empty"
            }
            description={
              hasActiveFilters
                ? "We couldn't find any documents matching your filters. Try adjusting or clearing them."
                : "Generate your first NDA, service agreement, or employment contract in minutes."
            }
            action={
              hasActiveFilters ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchTerm("");
                    setStatusFilter("all");
                    setTypeFilter("all");
                  }}
                >
                  Clear Filters
                </Button>
              ) : (
                <Link to="/documents/new">
                  <Button className="bg-slate-950 hover:bg-slate-800 text-white gap-2">
                    <Plus className="w-4 h-4" />
                    Create Document
                  </Button>
                </Link>
              )
            }
          />
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDocs.map((doc, idx) => (
            <motion.div
              key={doc.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
            >
              <Link to={`/documents/${doc.id}`} className="block h-full">
                <Card className="h-full border-slate-200/90 bg-white shadow-xs hover:shadow-md hover:border-indigo-200 transition-all group">
                  <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <StatusBadge status={doc.status} />
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-950 group-hover:text-indigo-700 transition-colors line-clamp-1">
                          {doc.title}
                        </h3>
                        <p className="text-xs text-slate-500 capitalize mt-1">
                          {doc.type.replace(/[-_]/g, " ")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {doc.createdAt
                          ? format(new Date(doc.createdAt), "MMM d, yyyy")
                          : "Unknown date"}
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden divide-y divide-slate-100">
          {filteredDocs.map((doc) => (
            <Link key={doc.id} to={`/documents/${doc.id}`}>
              <div className="p-4 sm:px-6 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors truncate">
                      {doc.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5 text-xs text-slate-500">
                      <span className="capitalize">
                        {doc.type.replace(/[-_]/g, " ")}
                      </span>
                      <span>•</span>
                      <span className="text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {doc.createdAt
                          ? format(new Date(doc.createdAt), "MMM d, yyyy")
                          : "Unknown date"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 sm:ml-auto ml-14 shrink-0">
                  <StatusBadge status={doc.status} />
                  <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 transition-colors hidden sm:block" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
