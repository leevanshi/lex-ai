import { DocumentMetadata } from "./types";

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  sanitizedText?: string;
  sanitizedMetadata?: DocumentMetadata;
}

export class LegalDocumentValidator {
  private static readonly MIN_DOCUMENT_LENGTH = 30; // Chars
  private static readonly ALLOWED_DOC_TYPES = new Set([
    "act",
    "rule",
    "guideline",
    "judgment",
    "order",
    "circular",
    "notification",
    "contract",
  ]);

  /**
   * Validates metadata and raw text before ingestion starts.
   */
  public validate(rawText: string, metadata: DocumentMetadata): ValidationResult {
    const errors: string[] = [];

    // 1. Text validations
    if (!rawText || typeof rawText !== "string") {
      errors.push("Document content is empty or not a valid string.");
    } else {
      const trimmed = rawText.trim();
      if (trimmed.length < LegalDocumentValidator.MIN_DOCUMENT_LENGTH) {
        errors.push(
          `Document text length (${trimmed.length}) is below minimum threshold of ${LegalDocumentValidator.MIN_DOCUMENT_LENGTH} characters.`
        );
      }
    }

    // 2. Metadata validations
    if (!metadata.title || metadata.title.trim().length === 0) {
      errors.push("Document title is mandatory.");
    }

    const docType = (metadata.documentType || "").toLowerCase().trim();
    if (!docType || !LegalDocumentValidator.ALLOWED_DOC_TYPES.has(docType)) {
      errors.push(
        `Invalid document type "${metadata.documentType}". Allowed types: ${Array.from(
          LegalDocumentValidator.ALLOWED_DOC_TYPES
        ).join(", ")}`
      );
    }

    if (errors.length > 0) {
      return {
        isValid: false,
        errors,
      };
    }

    // 3. Sanitization
    const sanitizedText = this.sanitizeText(rawText);
    const sanitizedMetadata: DocumentMetadata = {
      ...metadata,
      title: metadata.title.trim(),
      documentType: docType,
      jurisdiction: metadata.jurisdiction?.trim() || "India",
      language: metadata.language?.trim().toLowerCase() || "en",
    };

    return {
      isValid: true,
      errors: [],
      sanitizedText,
      sanitizedMetadata,
    };
  }

  private sanitizeText(text: string): string {
    return text
      // Normalize Unicode quotation marks & dashes
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, "-")
      // Remove null bytes and non-printable control characters (except newline, tab, carriage return)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
      // Normalize line breaks
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      // Collapse excessive blank lines
      .replace(/\n{4,}/g, "\n\n\n")
      .trim();
  }
}

export const documentValidator = new LegalDocumentValidator();
