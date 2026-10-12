import pdfParse from "pdf-parse";
import { DocumentFormat, IngestionSource } from "./types";
import { logger } from "../logger";

export interface ParsedDocument {
  text: string;
  pageCount?: number;
  metadata?: Record<string, any>;
}

export class LegalDocumentParser {
  /**
   * Parses the source based on its format (PDF, HTML, TXT)
   */
  public async parse(source: IngestionSource): Promise<ParsedDocument> {
    switch (source.format) {
      case "pdf":
        return this.parsePdf(source);
      case "html":
        return this.parseHtml(source);
      case "txt":
      default:
        return this.parseTxt(source);
    }
  }

  private async parsePdf(source: IngestionSource): Promise<ParsedDocument> {
    if (!source.buffer) {
      throw new Error("PDF parsing requires a binary buffer.");
    }

    try {
      const data = await pdfParse(source.buffer);
      const cleaned = this.cleanIndianLegalText(data.text);
      return {
        text: cleaned,
        pageCount: data.numpages,
        metadata: {
          info: data.info,
          version: data.version,
        },
      };
    } catch (error: any) {
      logger.error({ err: error }, "Failed to parse PDF document");
      throw new Error(`PDF Parsing Error: ${error.message}`);
    }
  }

  private parseHtml(source: IngestionSource): ParsedDocument {
    const rawHtml = source.text || (source.buffer ? source.buffer.toString("utf-8") : "");
    if (!rawHtml) {
      throw new Error("HTML content is empty.");
    }

    // 1. Remove scripts, styles, nav, footer, headers
    let cleaned = rawHtml
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
      .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, " ")
      .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, " ")
      .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, " ");

    // 2. Convert common block breaks to newlines
    cleaned = cleaned
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<br\s*[\/]?>/gi, "\n")
      .replace(/<\/div>/gi, "\n")
      .replace(/<\/h[1-6]>/gi, "\n\n")
      .replace(/<\/li>/gi, "\n");

    // 3. Strip all remaining HTML tags
    cleaned = cleaned.replace(/<[^>]+>/g, " ");

    // 4. Decode common HTML entities
    cleaned = cleaned
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&sect;/gi, "§");

    return {
      text: this.cleanIndianLegalText(cleaned),
    };
  }

  private parseTxt(source: IngestionSource): ParsedDocument {
    const rawText = source.text || (source.buffer ? source.buffer.toString("utf-8") : "");
    return {
      text: this.cleanIndianLegalText(rawText),
    };
  }

  /**
   * Cleans recurring artifacts in Indian court judgments, Acts, and Kanoon exports:
   * - "Page X of Y" / "Page X"
   * - Gazette header lines
   * - Margin line numbers: e.g. "5", "10", "15" on separate lines
   */
  private cleanIndianLegalText(text: string): string {
    return text
      // Remove page numbering lines: "Page 1 of 42", "[Page 12]", etc.
      .replace(/^(?:\[?\s*Page\s+\d+(?:\s+of\s+\d+)?\s*\]?)$/gim, "")
      // Remove repetitive court watermarks / headers
      .replace(/^IN THE SUPREME COURT OF INDIA$/gim, "IN THE SUPREME COURT OF INDIA")
      .replace(/^HIGH COURT OF JUDICATURE AT [A-Z\s]+$/gim, "")
      // Remove bare margin line numbers (common in law reports)
      .replace(/^\s*\d{1,2}\s*$/gm, "")
      // Normalize multi-spaces
      .replace(/[ \t]+/g, " ")
      // Normalize line breaks
      .replace(/\n\s*\n\s*\n/g, "\n\n")
      .trim();
  }
}

export const documentParser = new LegalDocumentParser();
