import { useState, useRef, useEffect } from "react";
import { useParams, Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getGetDocumentQueryOptions,
  getListDocumentsQueryKey,
  getGetRecentDocumentsQueryKey,
  getGetDashboardStatsQueryKey,
  useUpdateDocument,
  useDeleteDocument,
  downloadDocument,
} from "@workspace/api-client-react";
import { format } from "date-fns";
import {
  ArrowLeft,
  Download,
  Printer,
  Share2,
  FileText,
  Clock,
  AlertCircle,
  Save,
  Trash2,
  Pencil,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/lexai/StatusBadge";
import { MarkdownRenderer } from "@/components/lexai/MarkdownRenderer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function DocumentDetail() {
  const params = useParams();
  const id = Number(params.id);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: document, isLoading } = useQuery(
    getGetDocumentQueryOptions(id)
  );
  const updateDocument = useUpdateDocument();
  const deleteDocument = useDeleteDocument();

  const [isEditing, setIsEditing] = useState(false);
  const [content, setContent] = useState("");
  const initializedRef = useRef<number | null>(null);

  useEffect(() => {
    if (document && document.content && initializedRef.current !== document.id) {
      setContent(document.content);
      initializedRef.current = document.id;
    }
  }, [document]);

  const handleSave = async () => {
    try {
      await updateDocument.mutateAsync({
        id,
        data: { content, status: "completed" },
      });

      queryClient.setQueryData(
        getGetDocumentQueryOptions(id).queryKey,
        (old: any) =>
          old ? { ...old, content, status: "completed" } : old
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey() }),
        queryClient.invalidateQueries({
          queryKey: getGetRecentDocumentsQueryKey(),
        }),
      ]);

      setIsEditing(false);
      toast({
        title: "Document saved",
        description: "Your changes have been saved successfully.",
      });
    } catch {
      toast({
        title: "Error",
        description: "Failed to save document.",
        variant: "destructive",
      });
    }
  };

  const handleDownload = async () => {
    try {
      toast({
        title: "Preparing download...",
        description: "Your document is being prepared.",
      });
      const result = await downloadDocument(id);
      const blob = new Blob([result.content], { type: "text/markdown;charset=utf-8" });
      const blobUrl = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      const safeName = (result.title || document?.title || "document")
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
        .trim();
      link.href = blobUrl;
      link.download = `${safeName || "document"}.md`;
      link.click();
      URL.revokeObjectURL(blobUrl);
      toast({
        title: "Download ready",
        description: "Your document has been downloaded.",
      });
    } catch {
      toast({
        title: "Error",
        description: "Failed to download document.",
        variant: "destructive",
      });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = async () => {
    const shareText = document?.content || "";
    const shareTitle = document?.title || "LexAI Document";
    try {
      if (navigator.share) {
        await navigator.share({ title: shareTitle, text: shareText });
        return;
      }
      await navigator.clipboard.writeText(shareText || window.location.href);
      toast({
        title: "Copied to clipboard",
        description:
          "Document content has been copied so you can paste or share it.",
      });
    } catch {
      toast({
        title: "Share cancelled",
        description: "Could not share or copy document content.",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteDocument.mutateAsync({ id });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey() }),
        queryClient.invalidateQueries({
          queryKey: getGetRecentDocumentsQueryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetDashboardStatsQueryKey(),
        }),
      ]);
      toast({
        title: "Document deleted",
        description: "The document has been permanently removed.",
      });
      setLocation("/documents");
    } catch {
      toast({
        title: "Delete failed",
        description: "Could not delete this document.",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-32" />
          <div className="flex gap-2">
            <Skeleton className="h-9 w-24" />
            <Skeleton className="h-9 w-36" />
          </div>
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-[580px] w-full rounded-xl" />
      </div>
    );
  }

  if (!document) {
    return (
      <div className="text-center py-20 space-y-4">
        <h2 className="font-serif text-2xl font-medium text-slate-950">
          Document not found
        </h2>
        <Link to="/documents">
          <Button>Back to Documents</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 no-print">
        <Link to="/documents">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-slate-500 hover:text-slate-900 -ml-2.5 h-8 px-2.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Documents
          </Button>
        </Link>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          {isEditing ? (
            <>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 bg-white h-9"
                onClick={() => {
                  setContent(document.content || "");
                  setIsEditing(false);
                }}
              >
                <X className="w-4 h-4" />
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                size="sm"
                className="gap-1.5 bg-slate-950 hover:bg-slate-800 text-white h-9"
                disabled={updateDocument.isPending}
              >
                <Save className="w-4 h-4" />
                {updateDocument.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 bg-white h-9"
                onClick={() => setIsEditing(true)}
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Draft
              </Button>
              <Button
                onClick={handleDownload}
                size="sm"
                className="gap-1.5 bg-slate-950 hover:bg-slate-800 text-white h-9"
              >
                <Download className="w-3.5 h-3.5" />
                Download Markdown
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Document Info Card */}
      <Card className="p-5 sm:p-6 border-slate-200/90 shadow-xs bg-white no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-serif text-2xl sm:text-[28px] font-medium text-slate-950 tracking-tight">
                {document.title}
              </h1>
              <StatusBadge status={document.status} />
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-500 flex-wrap">
              <span className="capitalize inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                {document.type.replace(/[-_]/g, " ")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Generated{" "}
                {document.createdAt
                  ? format(new Date(document.createdAt), "MMMM d, yyyy")
                  : "Unknown"}
              </span>
            </div>
          </div>

          <div className="flex gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 text-slate-500 bg-white"
              title="Print"
              onClick={handlePrint}
            >
              <Printer className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 text-slate-500 bg-white"
              title="Copy / Share"
              onClick={handleShare}
            >
              <Share2 className="w-4 h-4" />
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 text-slate-500 bg-white hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                  title="Delete document"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this document?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently deletes &ldquo;{document.title}&rdquo; and
                    cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleDelete}
                    className="bg-red-600 hover:bg-red-700 text-white"
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </Card>

      {/* Document Viewer / Editor */}
      <Card className="border-slate-200/90 shadow-xs bg-white min-h-[600px] flex flex-col overflow-hidden">
        {isEditing ? (
          <div className="p-0 flex-1 flex flex-col h-[720px]">
            <div className="bg-slate-50 border-b border-slate-200 px-5 py-2.5 text-xs font-medium text-slate-600 uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                Markdown Draft Editor
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {content.length} chars
              </span>
            </div>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="flex-1 resize-none border-0 focus-visible:ring-0 rounded-none p-6 sm:p-10 font-mono text-sm leading-relaxed bg-white"
              placeholder="Document content goes here..."
            />
          </div>
        ) : (
          <div className="p-6 sm:p-12 md:p-16 bg-white">
            {document.content ? (
              <div className="max-w-3xl mx-auto">
                <MarkdownRenderer
                  content={document.content}
                  variant="editorial"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <AlertCircle className="w-10 h-10 text-slate-300 mb-4" />
                <h3 className="text-lg font-medium text-slate-900 mb-1.5">
                  Content pending
                </h3>
                <p className="text-sm text-slate-500 max-w-md mb-5">
                  This document is still being generated or is empty. Click Edit Draft to manually add content.
                </p>
                <Button variant="outline" onClick={() => setIsEditing(true)}>
                  Edit Draft
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
