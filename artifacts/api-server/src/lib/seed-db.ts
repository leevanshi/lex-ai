import { ingestionPipeline } from "./ingestion";
import { INDIAN_LEGAL_SEED_CORPUS } from "./indianLegalCorpus";
import { logger } from "./logger";

export async function seedIndianLegalCorpus() {
  console.log(`Seeding ${INDIAN_LEGAL_SEED_CORPUS.length} authoritative Indian legal sources via IngestionPipeline...`);
  let completed = 0;
  let skipped = 0;
  let failed = 0;

  for (const doc of INDIAN_LEGAL_SEED_CORPUS) {
    const result = await ingestionPipeline.processDocument(
      {
        format: "txt",
        text: doc.text,
        url: doc.metadata.sourceUrl,
      },
      doc.metadata
    );

    if (result.status === "COMPLETED") {
      completed += 1;
      console.log(`  [COMPLETED] ${doc.metadata.title} (${result.totalChunks} chunks)`);
    } else if (result.status === "SKIPPED") {
      skipped += 1;
      console.log(`  [SKIPPED]   ${doc.metadata.title} (already ingested: ${result.documentId})`);
    } else {
      failed += 1;
      logger.error({ title: doc.metadata.title, error: result.errorReason }, "Seed ingestion failed");
      console.error(`  [FAILED]    ${doc.metadata.title}: ${result.errorReason}`);
    }
  }

  console.log(`Seeding complete. Completed=${completed}, Skipped=${skipped}, Failed=${failed}`);
  return { completed, skipped, failed };
}

if (process.env.RUN_DIRECT !== "false") {
  seedIndianLegalCorpus().catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  });
}
