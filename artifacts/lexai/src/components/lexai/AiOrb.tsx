import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

interface AiOrbProps {
  size?: "sm" | "md" | "lg";
  active?: boolean;
  className?: string;
}

/**
 * Lightweight neural-network inspired SVG/Framer orb for LexAI focal areas.
 * Automatically disables continuous motion when the user prefers reduced motion.
 */
export function AiOrb({ size = "md", active = false, className }: AiOrbProps) {
  const shouldReduceMotion = useReducedMotion();
  const dims =
    size === "sm" ? "w-10 h-10" : size === "lg" ? "w-24 h-24" : "w-14 h-14";

  return (
    <div
      className={cn(
        "relative flex items-center justify-center shrink-0 select-none",
        dims,
        className
      )}
      aria-hidden="true"
    >
      {/* Ambient radial glow */}
      <motion.div
        className="absolute inset-0 rounded-full bg-gradient-to-tr from-indigo-500/35 via-violet-500/25 to-emerald-400/25 blur-md"
        animate={
          shouldReduceMotion
            ? undefined
            : {
                scale: active ? [1, 1.18, 1] : [1, 1.08, 1],
                opacity: active ? [0.65, 0.95, 0.65] : [0.45, 0.7, 0.45],
              }
        }
        transition={{
          duration: active ? 2.4 : 4.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />

      {/* Precision SVG neural rings */}
      <svg viewBox="0 0 80 80" className="w-full h-full relative z-10">
        <defs>
          <linearGradient id="lexOrbGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="55%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>

        <motion.circle
          cx="40"
          cy="40"
          r="34"
          fill="none"
          stroke="url(#lexOrbGrad)"
          strokeOpacity="0.35"
          strokeWidth="1.2"
          strokeDasharray="6 6"
          animate={shouldReduceMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: "40px 40px" }}
        />

        <motion.circle
          cx="40"
          cy="40"
          r="25"
          fill="none"
          stroke="url(#lexOrbGrad)"
          strokeOpacity="0.55"
          strokeWidth="1.3"
          strokeDasharray="18 8 4 8"
          animate={shouldReduceMotion ? undefined : { rotate: -360 }}
          transition={{ duration: 16, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: "40px 40px" }}
        />

        <circle
          cx="40"
          cy="40"
          r="15"
          fill="url(#lexOrbGrad)"
          fillOpacity="0.16"
          stroke="url(#lexOrbGrad)"
          strokeWidth="1.5"
        />

        {/* Neural nodes */}
        <circle cx="40" cy="6" r="2.2" fill="#818CF8" />
        <circle cx="65" cy="40" r="2" fill="#34D399" />
        <circle cx="22" cy="58" r="1.8" fill="#A5B4FC" />

        {/* Inner core */}
        <motion.circle
          cx="40"
          cy="40"
          r="5.5"
          fill="url(#lexOrbGrad)"
          animate={
            shouldReduceMotion
              ? undefined
              : { scale: active ? [1, 1.22, 1] : [1, 1.1, 1] }
          }
          transition={{
            duration: active ? 1.6 : 3.2,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          style={{ transformOrigin: "40px 40px" }}
        />
      </svg>
    </div>
  );
}
