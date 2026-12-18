import { CheckCircle2, Clock, AlertCircle, ShieldAlert, ShieldCheck, Shield } from "lucide-react";
import { cn } from "@/lib/utils";

type StatusKind =
  | "completed"
  | "ready"
  | "active"
  | "draft"
  | "processing"
  | "error"
  | "cancelled"
  | "past_due"
  | "high"
  | "medium"
  | "low"
  | string;

interface StatusBadgeProps {
  status: StatusKind;
  label?: string;
  className?: string;
}

const STATUS_STYLES: Record<
  string,
  { container: string; dot: string; icon: "check" | "clock" | "alert" | "shield-high" | "shield-med" | "shield-low" }
> = {
  completed: {
    container: "bg-emerald-50/90 text-emerald-700 border-emerald-200/80",
    dot: "bg-emerald-500",
    icon: "check",
  },
  ready: {
    container: "bg-emerald-50/90 text-emerald-700 border-emerald-200/80",
    dot: "bg-emerald-500",
    icon: "check",
  },
  active: {
    container: "bg-emerald-50/90 text-emerald-700 border-emerald-200/80",
    dot: "bg-emerald-500",
    icon: "check",
  },
  low: {
    container: "bg-emerald-50/90 text-emerald-700 border-emerald-200/80",
    dot: "bg-emerald-500",
    icon: "shield-low",
  },
  draft: {
    container: "bg-amber-50/90 text-amber-700 border-amber-200/80",
    dot: "bg-amber-500",
    icon: "clock",
  },
  processing: {
    container: "bg-indigo-50/90 text-indigo-700 border-indigo-200/80",
    dot: "bg-indigo-500",
    icon: "clock",
  },
  medium: {
    container: "bg-amber-50/90 text-amber-700 border-amber-200/80",
    dot: "bg-amber-500",
    icon: "shield-med",
  },
  error: {
    container: "bg-red-50/90 text-red-700 border-red-200/80",
    dot: "bg-red-500",
    icon: "alert",
  },
  high: {
    container: "bg-red-50/90 text-red-700 border-red-200/80",
    dot: "bg-red-500",
    icon: "shield-high",
  },
  cancelled: {
    container: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
    icon: "alert",
  },
  past_due: {
    container: "bg-red-50/90 text-red-700 border-red-200/80",
    dot: "bg-red-500",
    icon: "alert",
  },
};

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const key = status?.toLowerCase() || "draft";
  const style = STATUS_STYLES[key] || {
    container: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400",
    icon: "clock",
  };

  const renderIcon = () => {
    switch (style.icon) {
      case "check":
        return <CheckCircle2 className="w-3 h-3 shrink-0" />;
      case "alert":
        return <AlertCircle className="w-3 h-3 shrink-0" />;
      case "shield-high":
        return <ShieldAlert className="w-3 h-3 shrink-0" />;
      case "shield-med":
        return <Shield className="w-3 h-3 shrink-0" />;
      case "shield-low":
        return <ShieldCheck className="w-3 h-3 shrink-0" />;
      default:
        return <Clock className="w-3 h-3 shrink-0" />;
    }
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize whitespace-nowrap",
        style.container,
        className
      )}
    >
      {renderIcon()}
      <span>{label || status.replace(/_/g, " ")}</span>
    </span>
  );
}
