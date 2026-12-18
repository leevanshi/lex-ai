import { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  eyebrowIcon?: ReactNode;
  backTo?: string;
  backLabel?: string;
  actions?: ReactNode;
  serifTitle?: boolean;
  className?: string;
}

/**
 * Standardized editorial page header across all LexAI workspace views.
 */
export function PageHeader({
  title,
  description,
  eyebrow,
  eyebrowIcon,
  backTo,
  backLabel = "Back",
  actions,
  serifTitle = false,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {backTo && (
        <div>
          <Link to={backTo}>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-slate-500 hover:text-slate-900 -ml-2.5 h-8 px-2.5"
            >
              <ArrowLeft className="w-4 h-4" />
              {backLabel}
            </Button>
          </Link>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          {eyebrow && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50/90 border border-indigo-200/70 text-indigo-700 text-xs font-medium mb-1">
              {eyebrowIcon}
              <span>{eyebrow}</span>
            </div>
          )}
          <h1
            className={cn(
              "text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 leading-tight",
              serifTitle && "font-serif text-3xl sm:text-[34px] font-medium"
            )}
          >
            {title}
          </h1>
          {description && (
            <p className="text-sm sm:text-[15px] text-slate-500 max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
