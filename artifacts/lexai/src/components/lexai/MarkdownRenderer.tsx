import React from "react";
import { cn } from "@/lib/utils";

interface MarkdownRendererProps {
  content: string;
  citationsCount?: number;
  activeCitation?: number | null;
  onCitationClick?: (citationNum: number) => void;
  variant?: "default" | "editorial";
  className?: string;
}

/**
 * XSS-safe React Markdown renderer supporting headings, lists, code blocks,
 * blockquotes, bold/italic/inline-code, and interactive [1] citation chips.
 */
export function MarkdownRenderer({
  content,
  citationsCount = 0,
  activeCitation = null,
  onCitationClick,
  variant = "default",
  className,
}: MarkdownRendererProps) {
  const renderInline = (text: string, keyPrefix: string): React.ReactNode[] => {
    // Split on inline code, bold, italic, and [n] citations
    const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[\d+\])/g;
    const segments = text.split(tokenRegex);

    return segments.map((seg, i) => {
      const key = `${keyPrefix}-${i}`;
      if (!seg) return null;

      if (seg.startsWith("`") && seg.endsWith("`") && seg.length > 2) {
        return (
          <code
            key={key}
            className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[0.86em] border border-slate-200/70"
          >
            {seg.slice(1, -1)}
          </code>
        );
      }

      if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
        return (
          <strong key={key} className="font-semibold text-slate-950">
            {renderInline(seg.slice(2, -2), `${key}-b`)}
          </strong>
        );
      }

      if (seg.startsWith("*") && seg.endsWith("*") && seg.length > 2) {
        return (
          <em key={key} className="italic">
            {seg.slice(1, -1)}
          </em>
        );
      }

      const citeMatch = seg.match(/^\[(\d+)\]$/);
      if (citeMatch && citationsCount > 0) {
        const num = Number.parseInt(citeMatch[1], 10);
        if (num >= 1 && num <= citationsCount) {
          return (
            <button
              key={key}
              type="button"
              onClick={() => onCitationClick?.(num)}
              title={`Jump to verified source [${num}]`}
              className={cn(
                "inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 text-[11px] font-mono font-semibold rounded transition-all align-baseline cursor-pointer",
                activeCitation === num
                  ? "bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-300"
                  : "bg-indigo-50 text-indigo-700 border border-indigo-200/80 hover:bg-indigo-100"
              )}
            >
              [{num}]
            </button>
          );
        }
      }

      return <React.Fragment key={key}>{seg}</React.Fragment>;
    });
  };

  const lines = (content || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing fence
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-4 rounded-xl border border-slate-200 bg-slate-950 text-slate-100 overflow-hidden"
        >
          {lang && (
            <div className="px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800 bg-slate-900/70">
              {lang}
            </div>
          )}
          <pre className="p-4 overflow-x-auto text-xs font-mono leading-relaxed">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-6 border-slate-200" />);
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      if (level === 1) {
        blocks.push(
          <h1
            key={`h1-${i}`}
            className={cn(
              "text-2xl font-semibold text-slate-950 tracking-tight mt-6 mb-3 first:mt-0",
              variant === "editorial" &&
                "font-serif text-3xl text-center pb-4 mb-6 border-b border-slate-200"
            )}
          >
            {renderInline(text, `h1-${i}`)}
          </h1>
        );
      } else if (level === 2) {
        blocks.push(
          <h2
            key={`h2-${i}`}
            className={cn(
              "text-lg font-semibold text-slate-900 tracking-tight mt-6 mb-2.5 first:mt-0",
              variant === "editorial" && "font-serif text-xl"
            )}
          >
            {renderInline(text, `h2-${i}`)}
          </h2>
        );
      } else {
        blocks.push(
          <h3
            key={`h3-${i}`}
            className="text-base font-semibold text-slate-900 mt-4 mb-2 first:mt-0"
          >
            {renderInline(text, `h3-${i}`)}
          </h3>
        );
      }
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-4 pl-4 border-l-2 border-indigo-400 bg-indigo-50/40 py-2.5 pr-4 rounded-r-lg text-slate-700 italic text-sm"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx} className="leading-relaxed">
              {renderInline(ql, `bq-${i}-${idx}`)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-3 space-y-1.5 pl-5 list-disc marker:text-indigo-500">
          {items.map((item, idx) => (
            <li key={idx} className="text-slate-700 leading-relaxed pl-1">
              {renderInline(item, `ul-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-3 space-y-1.5 pl-5 list-decimal marker:text-slate-500 marker:font-medium">
          {items.map((item, idx) => (
            <li key={idx} className="text-slate-700 leading-relaxed pl-1">
              {renderInline(item, `ol-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (gather consecutive non-empty, non-block lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith(">") &&
      !lines[i].trim().startsWith("```") &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^[-*_]{3,}$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-3 first:mt-0 last:mb-0 text-slate-700 leading-relaxed">
        {renderInline(paraLines.join(" "), `p-${i}`)}
      </p>
    );
  }

  return (
    <div
      className={cn(
        "text-[15px] leading-relaxed text-slate-800",
        variant === "editorial" && "font-serif text-[16px] leading-[1.75]",
        className
      )}
    >
      {blocks}
    </div>
  );
}
