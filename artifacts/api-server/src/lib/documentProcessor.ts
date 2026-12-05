import pdf from "pdf-parse";
import mammoth from "mammoth";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface PageAwareExtraction {
  fullText: string;
  pages: ExtractedPage[];
  pageCount: number;
  isScannedLikely: boolean;
}

export class DocumentProcessor {
  static async extractText(file: Buffer, mimeType: string): Promise<string> {
    const result = await this.extractWithPages(file, mimeType);
    return result.fullText;
  }

  static async extractWithPages(file: Buffer, mimeType: string): Promise<PageAwareExtraction> {
    switch (mimeType) {
      case "application/pdf":
        return this.extractFromPDFWithPages(file);
      case "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
        const text = await this.extractFromDocx(file);
        const cleaned = this.cleanText(text);
        return {
          fullText: cleaned,
          pages: cleaned ? [{ pageNumber: 1, text: cleaned }] : [],
          pageCount: 1,
          isScannedLikely: false,
        };
      }
      case "application/msword":
      case "text/plain": {
        const text = this.cleanText(file.toString("utf-8"));
        return {
          fullText: text,
          pages: text ? [{ pageNumber: 1, text }] : [],
          pageCount: 1,
          isScannedLikely: false,
        };
      }
      default:
        throw new Error(`Unsupported file type: ${mimeType}`);
    }
  }

  private static async extractFromPDFWithPages(buffer: Buffer): Promise<PageAwareExtraction> {
    const pages: ExtractedPage[] = [];
    let pageCounter = 0;

    const data = await pdf(buffer, {
      pagerender: async (pageData: any) => {
        pageCounter += 1;
        const textContent = await pageData.getTextContent();
        let lastY: number | undefined;
        let pageText = "";
        for (const item of textContent.items || []) {
          const y = item.transform?.[5];
          if (lastY === y || lastY === undefined) {
            pageText += item.str;
          } else {
            pageText += `\n${item.str}`;
          }
          lastY = y;
        }
        const cleanedPage = this.cleanText(pageText);
        pages.push({ pageNumber: pageCounter, text: cleanedPage });
        return pageText;
      },
    });

    const pageCount = Math.max(1, data.numpages || pages.length || 1);
    const nonEmptyPages = pages.filter((p) => p.text.length > 0);
    const fullText =
      nonEmptyPages.length > 0
        ? nonEmptyPages.map((p) => p.text).join("\n\n")
        : this.cleanText(data.text || "");

    // Heuristic: scanned PDFs typically yield fewer than 40 extracted chars per page
    const charsPerPage = fullText.length / pageCount;
    const isScannedLikely = charsPerPage < 40;

    return {
      fullText,
      pages: nonEmptyPages.length > 0 ? nonEmptyPages : fullText ? [{ pageNumber: 1, text: fullText }] : [],
      pageCount,
      isScannedLikely,
    };
  }

  private static async extractFromDocx(buffer: Buffer): Promise<string> {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }

  static cleanText(text: string): string {
    return text
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
}
