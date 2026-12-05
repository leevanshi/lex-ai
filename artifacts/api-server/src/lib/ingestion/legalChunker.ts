import crypto from "crypto";
import type { LegalChunk, ChunkMetadata, ChunkerOptions, ChunkContextInfo } from "./types.ts";

interface SectionBlock {
  parentSection?: string;
  chapter?: string;
  sectionNumber?: string;
  heading?: string;
  lines: string[];
}

interface SubBlock {
  subsection?: string;
  lines: string[];
}

const DEFAULT_MAX_TOKENS = 500;
const DEFAULT_OVERLAP_TOKENS = 60;

export class LegalChunker {
  public chunkDocument(
    text: string,
    documentType: string,
    options: ChunkerOptions = {}
  ): LegalChunk[] {
    const cleaned = this.cleanText(text);
    const maxTokens = Math.max(100, options.maxTokens ?? DEFAULT_MAX_TOKENS);
    const overlapTokens = Math.max(0, Math.min(options.overlapTokens ?? DEFAULT_OVERLAP_TOKENS, Math.floor(maxTokens / 2)));

    if (documentType === "act" || documentType === "rule") {
      return this.chunkAct(cleaned, maxTokens, overlapTokens, options.context);
    }
    return this.chunkGeneric(cleaned, maxTokens, overlapTokens, options.context);
  }

  private cleanText(text: string): string {
    return text
      .replace(/\r\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .trim();
  }

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  private buildContextHeader(meta: ChunkMetadata, context?: ChunkContextInfo): string {
    const parts: string[] = [];
    if (context?.actName || context?.title) {
      parts.push((context.actName || context.title)!);
    }
    if (context?.jurisdiction) {
      parts.push(context.jurisdiction);
    }
    if (meta.parentSection) parts.push(meta.parentSection);
    if (meta.chapter) parts.push(meta.chapter);
    if (meta.sectionNumber) {
      parts.push(`Section ${meta.sectionNumber}${meta.subsection ? meta.subsection : ""}`);
    } else if (meta.subsection) {
      parts.push(`Subsection ${meta.subsection}`);
    }
    if (meta.heading) parts.push(meta.heading);
    return parts.join(" | ");
  }

  private chunkAct(
    text: string,
    maxTokens: number,
    overlapTokens: number,
    context?: ChunkContextInfo
  ): LegalChunk[] {
    const lines = text.split("\n");
    const blocks: SectionBlock[] = [];

    let currentPart = "";
    let currentChapter = "";
    let currentSection = "";
    let currentHeading = "";
    let currentLines: string[] = [];

    const partRegex = /^PART\s+([A-Z0-9IVX]+)(?:\s*[-—:\u2014]\s*(.*))?$/i;
    const chapterRegex = /^CHAPTER\s+([A-Z0-9IVX]+)(?:\s*[-—:\u2014]\s*(.*))?$/i;
    const sectionRegex = /^(?:Section\s+)?([0-9]+[A-Z]?)\.\s+(.*)$/i;

    const flushBlock = () => {
      if (currentLines.length > 0) {
        blocks.push({
          parentSection: currentPart || undefined,
          chapter: currentChapter || undefined,
          sectionNumber: currentSection || undefined,
          heading: currentHeading || undefined,
          lines: [...currentLines],
        });
        currentLines = [];
      }
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      const partMatch = trimmed.match(partRegex);
      if (partMatch) {
        flushBlock();
        currentPart = `PART ${partMatch[1].toUpperCase()}`;
        currentChapter = "";
        currentSection = "";
        currentHeading = partMatch[2]?.trim() || trimmed;
        currentLines.push(trimmed);
        continue;
      }

      const chapterMatch = trimmed.match(chapterRegex);
      if (chapterMatch) {
        flushBlock();
        currentChapter = `CHAPTER ${chapterMatch[1].toUpperCase()}`;
        currentSection = "";
        currentHeading = chapterMatch[2]?.trim() || trimmed;
        currentLines.push(trimmed);
        continue;
      }

      const sectionMatch = trimmed.match(sectionRegex);
      if (sectionMatch && trimmed.length < 500) {
        flushBlock();
        currentSection = sectionMatch[1];
        currentHeading = sectionMatch[2].replace(/[.\u2014—-]+$/, "").trim();
        currentLines.push(trimmed);
        continue;
      }

      currentLines.push(trimmed);
    }

    flushBlock();

    const chunks: LegalChunk[] = [];
    for (const block of blocks) {
      chunks.push(...this.splitSectionBlock(block, maxTokens, overlapTokens, context));
    }
    return chunks;
  }

  private splitSectionBlock(
    block: SectionBlock,
    maxTokens: number,
    overlapTokens: number,
    context?: ChunkContextInfo
  ): LegalChunk[] {
    const fullText = block.lines.join("\n").trim();
    if (fullText.length <= 20) return [];

    const subBlocks = this.parseSubBlocks(block.lines);
    const detectedSubsections = subBlocks
      .map((sb) => sb.subsection)
      .filter((s): s is string => Boolean(s));

    if (this.estimateTokens(fullText) <= maxTokens) {
      const subsectionLabel =
        detectedSubsections.length === 1
          ? detectedSubsections[0]
          : detectedSubsections.length > 1
            ? `${detectedSubsections[0]}-${detectedSubsections[detectedSubsections.length - 1]}`
            : undefined;

      return [
        this.createChunk(
          fullText,
          {
            parentSection: block.parentSection,
            chapter: block.chapter,
            sectionNumber: block.sectionNumber,
            subsection: subsectionLabel,
            heading: block.heading,
          },
          context
        ),
      ];
    }

    // Section exceeds maxTokens: pack sub-blocks cleanly along subsection/clause boundaries
    const chunks: LegalChunk[] = [];
    const headerLine = block.sectionNumber
      ? `${block.sectionNumber}. ${block.heading || ""}`.trim()
      : block.heading || "";

    let currentTexts: string[] = [];
    let currentSubsections: string[] = [];
    let currentTokens = 0;

    const flushSubChunk = () => {
      if (currentTexts.length === 0) return;
      const joined = currentTexts.join("\n").trim();
      if (joined.length > 20) {
        const subLabel =
          currentSubsections.length === 1
            ? currentSubsections[0]
            : currentSubsections.length > 1
              ? `${currentSubsections[0]}-${currentSubsections[currentSubsections.length - 1]}`
              : undefined;

        chunks.push(
          this.createChunk(
            joined,
            {
              parentSection: block.parentSection,
              chapter: block.chapter,
              sectionNumber: block.sectionNumber,
              subsection: subLabel,
              heading: block.heading,
            },
            context
          )
        );
      }
      currentTexts = [];
      currentSubsections = [];
      currentTokens = 0;
    };

    for (const sb of subBlocks) {
      const sbText = sb.lines.join("\n").trim();
      if (!sbText) continue;
      const sbTokens = this.estimateTokens(sbText);

      if (sbTokens > maxTokens) {
        flushSubChunk();
        const oversizedParts = this.splitBySentencesWithOverlap(sbText, maxTokens, overlapTokens);
        for (const part of oversizedParts) {
          const withHeader = headerLine && !part.startsWith(headerLine) ? `${headerLine}\n${part}` : part;
          if (withHeader.length > 20) {
            chunks.push(
              this.createChunk(
                withHeader,
                {
                  parentSection: block.parentSection,
                  chapter: block.chapter,
                  sectionNumber: block.sectionNumber,
                  subsection: sb.subsection,
                  heading: block.heading,
                },
                context
              )
            );
          }
        }
        continue;
      }

      if (currentTokens + sbTokens > maxTokens && currentTexts.length > 0) {
        const prevTail = this.extractOverlapTail(currentTexts.join("\n"), overlapTokens);
        flushSubChunk();
        const prefixParts: string[] = [];
        if (headerLine && !sbText.startsWith(headerLine)) {
          prefixParts.push(headerLine);
        }
        if (prevTail) {
          prefixParts.push(prevTail);
        }
        if (prefixParts.length > 0) {
          const prefix = prefixParts.join("\n");
          currentTexts.push(prefix);
          currentTokens += this.estimateTokens(prefix);
        }
      }

      currentTexts.push(sbText);
      if (sb.subsection) {
        currentSubsections.push(sb.subsection);
      }
      currentTokens += sbTokens;
    }

    flushSubChunk();
    return chunks;
  }

  private parseSubBlocks(lines: string[]): SubBlock[] {
    const subsectionRegex = /^\((\d+[A-Z]?)\)\s*(.*)$/;
    const clauseRegex = /^\(([a-z]{1,3}|[ivx]+)\)\s*(.*)$/;

    const subBlocks: SubBlock[] = [];
    let currentTopSub = "";
    let currentSub: string | undefined;
    let currentLines: string[] = [];

    const flush = () => {
      if (currentLines.length > 0) {
        subBlocks.push({ subsection: currentSub, lines: [...currentLines] });
        currentLines = [];
      }
    };

    for (const line of lines) {
      const trimmed = line.trim();
      const subMatch = trimmed.match(subsectionRegex);
      if (subMatch) {
        flush();
        currentTopSub = `(${subMatch[1]})`;
        currentSub = currentTopSub;
        currentLines.push(trimmed);
        continue;
      }

      const clauseMatch = trimmed.match(clauseRegex);
      if (clauseMatch) {
        flush();
        currentSub = currentTopSub ? `${currentTopSub}(${clauseMatch[1]})` : `(${clauseMatch[1]})`;
        currentLines.push(trimmed);
        continue;
      }

      currentLines.push(trimmed);
    }

    flush();
    return subBlocks;
  }

  private extractOverlapTail(text: string, overlapTokens: number): string {
    if (overlapTokens <= 0) return "";
    const overlapChars = overlapTokens * 4;
    if (text.length <= overlapChars) return text;
    const tail = text.slice(-overlapChars);
    const firstSpace = tail.indexOf(" ");
    return firstSpace > 0 ? tail.slice(firstSpace + 1).trim() : tail.trim();
  }

  private splitBySentencesWithOverlap(
    text: string,
    maxTokens: number,
    overlapTokens: number
  ): string[] {
    const parts: string[] = [];
    const chunkSize = Math.max(100, maxTokens * 4);
    const overlapChars = Math.min(overlapTokens * 4, Math.floor(chunkSize / 2));

    let index = 0;
    while (index < text.length) {
      const end = Math.min(index + chunkSize, text.length);
      let slice = text.slice(index, end);

      if (end < text.length) {
        const lastNewline = slice.lastIndexOf("\n");
        if (lastNewline > chunkSize * 0.5) {
          slice = slice.slice(0, lastNewline);
        } else {
          const lastPeriod = slice.lastIndexOf(". ");
          if (lastPeriod > chunkSize * 0.5) {
            slice = slice.slice(0, lastPeriod + 1);
          }
        }
      }

      const trimmed = slice.trim();
      if (trimmed.length > 0) {
        parts.push(trimmed);
      }

      if (end >= text.length) break;
      const step = Math.max(1, slice.length - overlapChars);
      index += step;
    }

    return parts;
  }

  private chunkGeneric(
    text: string,
    maxTokens: number,
    overlapTokens: number,
    context?: ChunkContextInfo
  ): LegalChunk[] {
    const chunks: LegalChunk[] = [];
    const parts = this.splitBySentencesWithOverlap(text, maxTokens, overlapTokens);
    for (let i = 0; i < parts.length; i++) {
      const chunkText = parts[i];
      if (chunkText.length > 20) {
        chunks.push(
          this.createChunk(
            chunkText,
            {
              customData: { chunkIndex: i },
            },
            context
          )
        );
      }
    }
    return chunks;
  }

  private createChunk(
    content: string,
    metadata: ChunkMetadata,
    context?: ChunkContextInfo
  ): LegalChunk {
    const normalizedContent = content.toLowerCase().replace(/[^a-z0-9]/g, "");
    const contextHeader = this.buildContextHeader(metadata, context);
    const customData: Record<string, any> = {
      ...(metadata.customData || {}),
      ...(context?.actName ? { actName: context.actName } : {}),
      ...(context?.title ? { title: context.title } : {}),
      ...(context?.jurisdiction ? { jurisdiction: context.jurisdiction } : {}),
      ...(context?.sourceUrl ? { sourceUrl: context.sourceUrl } : {}),
      ...(contextHeader ? { contextHeader } : {}),
    };

    return {
      content,
      normalizedContent,
      tokenCount: this.estimateTokens(content),
      contentHash: crypto.createHash("sha256").update(content).digest("hex"),
      metadata: {
        ...metadata,
        customData: Object.keys(customData).length > 0 ? customData : undefined,
      },
    };
  }
}
