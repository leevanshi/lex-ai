import { logger } from "../logger.ts";

export interface ModelCostRates {
  inputPer1kUsd: number;
  outputPer1kUsd: number;
}

// Approximate on-demand USD rates per 1,000 tokens for cost estimation telemetry
const MODEL_COST_TABLE: Array<{ match: string; rates: ModelCostRates }> = [
  { match: "nova-micro", rates: { inputPer1kUsd: 0.000035, outputPer1kUsd: 0.00014 } },
  { match: "nova-lite", rates: { inputPer1kUsd: 0.00006, outputPer1kUsd: 0.00024 } },
  { match: "claude-3-haiku", rates: { inputPer1kUsd: 0.00025, outputPer1kUsd: 0.00125 } },
  { match: "claude-3-5-haiku", rates: { inputPer1kUsd: 0.0008, outputPer1kUsd: 0.004 } },
  { match: "claude-3-5-sonnet", rates: { inputPer1kUsd: 0.003, outputPer1kUsd: 0.015 } },
  { match: "claude-3-sonnet", rates: { inputPer1kUsd: 0.003, outputPer1kUsd: 0.015 } },
  { match: "titan-embed-text-v2", rates: { inputPer1kUsd: 0.00002, outputPer1kUsd: 0 } },
  { match: "titan-embed-text-v1", rates: { inputPer1kUsd: 0.0001, outputPer1kUsd: 0 } },
  // Free-tier / local models have $0 estimated inference cost
  { match: "gemini", rates: { inputPer1kUsd: 0, outputPer1kUsd: 0 } },
  { match: "llama", rates: { inputPer1kUsd: 0, outputPer1kUsd: 0 } },
  { match: "demo", rates: { inputPer1kUsd: 0, outputPer1kUsd: 0 } },
];

export function estimateInferenceCostUsd(
  modelId: string,
  inputTokens: number,
  outputTokens: number
): number {
  const lower = (modelId || "").toLowerCase();
  const matched = MODEL_COST_TABLE.find((entry) => lower.includes(entry.match));
  if (!matched) return 0;

  const cost =
    (Math.max(0, inputTokens) / 1000) * matched.rates.inputPer1kUsd +
    (Math.max(0, outputTokens) / 1000) * matched.rates.outputPer1kUsd;
  return Number(cost.toFixed(6));
}

export interface EmfMetricDatum {
  Name: string;
  Unit: "Count" | "Milliseconds" | "Bytes" | "None";
  Value: number;
}

export class CloudWatchTelemetryService {
  private readonly namespace = "LexAI/Platform";

  /**
   * Emits CloudWatch Embedded Metric Format (EMF) payloads cleanly without
   * exposing legal document text, prompts, or user PII.
   */
  public emitMetric(
    dimensions: Record<string, string>,
    metrics: EmfMetricDatum[],
    extraContext: Record<string, string | number | boolean> = {}
  ): void {
    const dimensionKeys = Object.keys(dimensions);
    const metricPayload: Record<string, unknown> = {
      _aws: {
        Timestamp: Date.now(),
        CloudWatchMetrics: [
          {
            Namespace: this.namespace,
            Dimensions: [dimensionKeys],
            Metrics: metrics.map((m) => ({ Name: m.Name, Unit: m.Unit })),
          },
        ],
      },
      ...dimensions,
      ...extraContext,
    };

    for (const m of metrics) {
      metricPayload[m.Name] = m.Value;
    }

    // Use Pino debug/info structured log (EMF-compatible on AWS Lambda / CloudWatch Logs)
    logger.info({ cwMetric: metricPayload }, "CloudWatch metric emitted");
  }

  public recordApiRequest(params: {
    route: string;
    method: string;
    statusCode: number;
    latencyMs: number;
  }): void {
    this.emitMetric(
      { Route: params.route, Method: params.method },
      [
        { Name: "ApiRequestCount", Unit: "Count", Value: 1 },
        { Name: "ApiResponseLatencyMs", Unit: "Milliseconds", Value: params.latencyMs },
        {
          Name: "ApiErrorCount",
          Unit: "Count",
          Value: params.statusCode >= 500 ? 1 : 0,
        },
      ],
      { statusCode: params.statusCode }
    );
  }

  public recordAiInvocation(params: {
    provider: string;
    modelId: string;
    inputTokens?: number;
    outputTokens?: number;
    latencyMs?: number;
    success: boolean;
    requestId: string;
  }): void {
    const inputTokens = params.inputTokens ?? 0;
    const outputTokens = params.outputTokens ?? 0;
    const estimatedCostUsd = estimateInferenceCostUsd(
      params.modelId,
      inputTokens,
      outputTokens
    );

    this.emitMetric(
      { Provider: params.provider, ModelId: params.modelId },
      [
        { Name: "AIInvocationCount", Unit: "Count", Value: 1 },
        { Name: "AIInvocationErrors", Unit: "Count", Value: params.success ? 0 : 1 },
        { Name: "AIInputTokens", Unit: "Count", Value: inputTokens },
        { Name: "AIOutputTokens", Unit: "Count", Value: outputTokens },
        { Name: "AILatencyMs", Unit: "Milliseconds", Value: params.latencyMs ?? 0 },
        { Name: "EstimatedAICostUsd", Unit: "None", Value: estimatedCostUsd },
      ],
      { requestId: params.requestId, success: params.success }
    );
  }

  public recordDocumentProcessing(params: {
    status: "success" | "failure";
    fileBytes?: number;
    storageProvider: string;
  }): void {
    this.emitMetric(
      { StorageProvider: params.storageProvider },
      [
        {
          Name: "DocumentProcessingFailures",
          Unit: "Count",
          Value: params.status === "failure" ? 1 : 0,
        },
        {
          Name: "StorageBytesUploaded",
          Unit: "Bytes",
          Value: params.fileBytes ?? 0,
        },
      ],
      { status: params.status }
    );
  }
}

export const cloudwatchService = new CloudWatchTelemetryService();
