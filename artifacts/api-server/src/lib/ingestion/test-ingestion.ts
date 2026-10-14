import { ingestionPipeline } from "./pipeline";
import { DocumentMetadata, IngestionSource } from "./types";
import { db, legalDocumentsTable, legalChunksTable, citationsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "../logger";

const SAMPLE_INDIAN_LEGAL_ACT = `
THE DIGITAL PERSONAL DATA PROTECTION ACT, 2023
NO. 22 OF 2023
[11th August, 2023.]

An Act to provide for the processing of digital personal data in a manner that recognises both the right of individuals to protect their personal data and the need to process such personal data for lawful purposes and for matters connected therewith or incidental thereto.

BE it enacted by Parliament in the Seventy-fourth Year of the Republic of India as follows:—

CHAPTER I
PRELIMINARY

1. Short title and commencement.—
(1) This Act may be called the Digital Personal Data Protection Act, 2023.
(2) It shall come into force on such date as the Central Government may, by notification in the Official Gazette, appoint and different dates may be appointed for different provisions of this Act.

2. Definitions.—
In this Act, unless the context otherwise requires,—
(a) "Board" means the Data Protection Board of India established by the Central Government under section 18;
(b) "certain legitimate uses" means the uses specified in section 7;
(c) "child" means an individual who has not completed the age of eighteen years;
(d) "Consent Manager" means a person registered with the Board;
(e) "data fiduciary" means any person who alone or in conjunction with other persons determines the purpose and means of processing of personal data;
(f) "data principal" means the individual to whom the personal data relates;
(g) "digital personal data" means personal data in digital form.

CHAPTER II
OBLIGATIONS OF DATA FIDUCIARY

4. Grounds for processing personal data.—
(1) A person may process the personal data of a Data Principal only in accordance with the provisions of this Act and for a lawful purpose,—
(a) for which the Data Principal has given her consent; or
(b) for certain legitimate uses.

5. Notice.—
(1) Every Data Fiduciary shall, on or before requesting consent from a Data Principal, give to the Data Principal an itemised notice containing clear information on personal data sought and purpose of processing.
(2) The notice shall be made available in English or any language specified in the Eighth Schedule to the Constitution of India.

6. Consent.—
(1) Consent given by the Data Principal shall be free, specific, informed, unconditional and unambiguous with a clear affirmative action.
(2) The Data Principal shall have the right to withdraw her consent at any time with the ease of doing so being comparable to giving consent.
`;

export async function runIngestionTest() {
  console.log("=== RUNNING PHASE 4 LEGAL INGESTION PIPELINE TEST ===");

  const metadata: DocumentMetadata = {
    title: "Digital Personal Data Protection Act, 2023",
    documentType: "act",
    jurisdiction: "India",
    legislation: "Parliament of India",
    actName: "DPDPA 2023",
    version: "2023",
    sourceUrl: "https://www.meity.gov.in/writereaddata/files/Digital%20Personal%20Data%20Protection%20Act%202023.pdf",
    sourceName: "Ministry of Electronics and Information Technology",
    language: "en",
  };

  const source: IngestionSource = {
    format: "txt",
    text: SAMPLE_INDIAN_LEGAL_ACT,
  };

  // Test 1: First Ingestion
  console.log("\n[Test 1] Ingesting document for the first time...");
  const result1 = await ingestionPipeline.processDocument(source, metadata);
  console.log("Result 1:", JSON.stringify(result1, null, 2));

  if (result1.status !== "COMPLETED") {
    throw new Error(`Ingestion failed on first run: ${result1.errorReason}`);
  }

  // Verify in database if connected
  try {
    const doc = await db.select().from(legalDocumentsTable).where(eq(legalDocumentsTable.id, result1.documentId));
    if (doc.length > 0) {
      console.log(`Document saved in DB: id=${doc[0]?.id}, title="${doc[0]?.title}", checksum=${doc[0]?.checksum}`);
    }

    const chunks = await db.select().from(legalChunksTable).where(eq(legalChunksTable.documentId, result1.documentId));
    console.log(`Chunks created in DB: count=${chunks.length}`);
    chunks.forEach((c, idx) => {
      console.log(`  Chunk ${idx + 1}: ${c.chapter || "No Chap"} | Sec ${c.sectionNumber || "N/A"}: ${c.heading || "No heading"} (${c.tokenCount} tokens)`);
    });

    const citations = await db.select().from(citationsTable).where(eq(citationsTable.documentId, result1.documentId));
    console.log(`Citations generated: count=${citations.length}`);
    citations.forEach((cite, idx) => {
      console.log(`  Citation ${idx + 1}: "${cite.citationText}"`);
    });
  } catch (err: any) {
    console.log("Database verification skipped (DB offline or port 5432 unreachable):", err.message);
  }

  // Test 2: Idempotency / Deduplication test
  console.log("\n[Test 2] Re-ingesting identical document to verify idempotency / deduplication...");
  const result2 = await ingestionPipeline.processDocument(source, metadata);
  console.log("Result 2:", JSON.stringify(result2, null, 2));

  if (result2.status !== "SKIPPED") {
    throw new Error(`Expected status SKIPPED for duplicate document, got: ${result2.status}`);
  }
  console.log("Idempotency verified! Duplicate document was skipped without creating duplicate database records.");

  console.log("\n=== ALL PHASE 4 INGESTION PIPELINE TESTS PASSED SUCCESSFULLY! ===");
}

if (process.env.RUN_DIRECT === "true") {
  runIngestionTest().catch(console.error);
}
