import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  iconOnly?: boolean;
  theme?: "light" | "dark";
  size?: "sm" | "md" | "lg";
}

/**
 * Custom geometric LexAI emblem combining a balanced legal scale beam with a precision prism frame.
 */
export function BrandLogo({
  className,
  iconOnly = false,
  theme = "light",
  size = "md",
}: BrandLogoProps) {
  const iconDims =
    size === "sm" ? "w-7 h-7" : size === "lg" ? "w-10 h-10" : "w-8 h-8";
  const textSize =
    size === "sm" ? "text-base" : size === "lg" ? "text-xl" : "text-[17px]";

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div
        className={cn(
          iconDims,
          "rounded-lg flex items-center justify-center relative overflow-hidden shrink-0 shadow-sm",
          theme === "dark"
            ? "bg-white/10 border border-white/15 text-white"
            : "bg-slate-950 border border-slate-800 text-white"
        )}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/30 via-transparent to-emerald-400/15 pointer-events-none" />
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-4/6 h-4/6 relative z-10"
          aria-hidden="true"
        >
          <path
            d="M12 4V19M8 19H16"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M5 7.5L12 5.5L19 7.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5 7.5L3.25 12.25C3.25 13.35 4.35 14.25 5.5 14.25C6.65 14.25 7.75 13.35 7.75 12.25L6 7.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M18 7.5L16.25 12.25C16.25 13.35 17.35 14.25 18.5 14.25C19.65 14.25 20.75 13.35 20.75 12.25L19 7.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="5.5" r="1.25" fill="#818CF8" />
        </svg>
      </div>
      {!iconOnly && (
        <div className="flex items-baseline gap-1.5">
          <span
            className={cn(
              textSize,
              "font-semibold tracking-tight leading-none",
              theme === "dark" ? "text-white" : "text-slate-950"
            )}
          >
            LexAI
          </span>
          <span
            className={cn(
              "text-[10px] font-medium uppercase tracking-[0.14em] px-1.5 py-0.5 rounded border",
              theme === "dark"
                ? "text-indigo-200 border-indigo-400/25 bg-indigo-500/15"
                : "text-slate-500 border-slate-200 bg-slate-50"
            )}
          >
            Legal
          </span>
        </div>
      )}
    </div>
  );
}
