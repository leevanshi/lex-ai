import { ReactNode } from "react";
import { cn } from "@/lib/utils";

type IllustrationVariant = "documents" | "contracts" | "search" | "analysis" | "chat";

interface EmptyStateProps {
  variant?: IllustrationVariant;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

function EmptyIllustration({ variant }: { variant: IllustrationVariant }) {
  return (
    <div className="relative w-24 h-20 mx-auto mb-5 flex items-center justify-center">
      <div className="absolute inset-2 rounded-full bg-indigo-500/8 blur-md" />
      <svg viewBox="0 0 96 80" fill="none" className="w-full h-full relative z-10" aria-hidden="true">
        <rect x="18" y="14" width="46" height="56" rx="6" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
        <rect x="28" y="8" width="48" height="58" rx="6" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.3" />
        <line x1="37" y1="22" x2="65" y2="22" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
        <line x1="37" y1="31" x2="67" y2="31" stroke="#E2E8F0" strokeWidth="2" strokeLinecap="round" />
        <line x1="37" y1="39" x2="58" y2="39" stroke="#E2E8F0" strokeWidth="2" strokeLinecap="round" />

        {variant === "search" && (
          <g>
            <circle cx="66" cy="52" r="11" fill="#EEF2FF" stroke="#4F46E5" strokeWidth="1.8" />
            <line x1="74" y1="60" x2="82" y2="68" stroke="#4F46E5" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
        {variant === "contracts" && (
          <g>
            <circle cx="67" cy="52" r="11" fill="#ECFDF5" stroke="#059669" strokeWidth="1.6" />
            <path d="M62.5 52.5L65.5 55.5L71.5 49" stroke="#059669" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
        {variant === "analysis" && (
          <g>
            <circle cx="67" cy="52" r="11" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.6" />
            <path d="M67 47V53M67 56.5V57" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}
        {variant === "chat" && (
          <g>
            <rect x="52" y="42" width="28" height="20" rx="6" fill="#EEF2FF" stroke="#4F46E5" strokeWidth="1.6" />
            <circle cx="61" cy="52" r="1.6" fill="#4F46E5" />
            <circle cx="66" cy="52" r="1.6" fill="#4F46E5" />
            <circle cx="71" cy="52" r="1.6" fill="#4F46E5" />
          </g>
        )}
        {variant === "documents" && (
          <g>
            <circle cx="67" cy="52" r="11" fill="#EEF2FF" stroke="#4F46E5" strokeWidth="1.6" />
            <path d="M67 47.5V56.5M62.5 52H71.5" stroke="#4F46E5" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </div>
  );
}

/**
 * Refined empty state with custom minimalist legal vector graphic.
 */
export function EmptyState({
  variant = "documents",
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center py-14 px-6",
        className
      )}
    >
      <EmptyIllustration variant={variant} />
      <h3 className="text-base font-semibold text-slate-900 mb-1.5">{title}</h3>
      <p className="text-sm text-slate-500 max-w-md mb-6 leading-relaxed">
        {description}
      </p>
      {action}
    </div>
  );
}
