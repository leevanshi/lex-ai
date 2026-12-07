import test from "node:test";
import assert from "node:assert/strict";
import { parseSqsIngestionTasks, processSqsBatch } from "./worker.ts";

test("parseSqsIngestionTasks decodes S3 ObjectCreated events and direct payloads", () => {
  const s3Tasks = parseSqsIngestionTasks({
    messageId: "msg-1",
    body: JSON.stringify({
      Records: [
        {
          s3: {
            bucket: { name: "lexai-docs" },
            object: { key: "legal-sources/Indian_Contract_Act_1872.pdf" },
          },
        },
      ],
    }),
  });

  assert.equal(s3Tasks.length, 1);
  assert.equal(s3Tasks[0].kind, "s3");
  if (s3Tasks[0].kind === "s3") {
    assert.equal(s3Tasks[0].format, "pdf");
    assert.equal(s3Tasks[0].metadata.title, "Indian Contract Act 1872");
  }

  const directTasks = parseSqsIngestionTasks({
    messageId: "msg-2",
    body: JSON.stringify({
      text: "Section 10. What agreements are contracts...",
      format: "txt",
      metadata: {
        title: "Indian Contract Act, 1872",
        documentType: "act",
      },
    }),
  });

  assert.equal(directTasks.length, 1);
  assert.equal(directTasks[0].kind, "direct");
});

test("processSqsBatch reports partial batchItemFailures cleanly", async () => {
  const calls: string[] = [];
  const result = await processSqsBatch(
    {
      Records: [
        {
          messageId: "ok-1",
          body: JSON.stringify({
            text: "Section 138. Dishonour of cheque for insufficiency of funds.",
            format: "txt",
            metadata: { title: "NI Act", documentType: "act" },
          }),
        },
        {
          messageId: "bad-2",
          body: JSON.stringify({ invalid: true }),
        },
      ],
    },
    {
      downloadFromStorage: async () => Buffer.from("sample"),
      processDocument: async (_source, metadata) => {
        calls.push(metadata.title);
        return {
          jobId: "job_1",
          documentId: "doc_1",
          status: "COMPLETED",
          totalChunks: 2,
        };
      },
    }
  );

  assert.deepEqual(calls, ["NI Act"]);
  assert.equal(result.processed, 1);
  assert.equal(result.failed, 1);
  assert.deepEqual(result.batchItemFailures, [{ itemIdentifier: "bad-2" }]);
});
