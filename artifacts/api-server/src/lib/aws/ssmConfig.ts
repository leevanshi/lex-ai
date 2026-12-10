export interface SsmFetchOptions {
  sessionToken?: string;
  extensionBaseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface SsmParameterResult {
  name: string;
  value: string;
}

const DEFAULT_EXTENSION_URL = "http://localhost:2773";

/**
 * Fetches a decrypted parameter from the AWS Systems Manager Parameter Store
 * via the AWS Parameters and Secrets Lambda Extension (port 2773).
 * Returns null gracefully when not running in Lambda or when the parameter is absent.
 */
export async function getSsmParameter(
  parameterName: string,
  options: SsmFetchOptions = {}
): Promise<SsmParameterResult | null> {
  const sessionToken = options.sessionToken ?? process.env.AWS_SESSION_TOKEN;
  if (!sessionToken || !parameterName.trim()) {
    return null;
  }

  const baseUrl = (options.extensionBaseUrl || DEFAULT_EXTENSION_URL).replace(/\/+$/, "");
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 3000;
  const url = `${baseUrl}/systemsmanager/parameters/get?name=${encodeURIComponent(parameterName)}&withDecryption=true`;

  try {
    const response = await fetchFn(url, {
      method: "GET",
      headers: {
        "X-Aws-Parameters-Secrets-Token": sessionToken,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      Parameter?: { Name?: string; Value?: string };
    };

    if (!payload?.Parameter?.Value) {
      return null;
    }

    return {
      name: payload.Parameter.Name || parameterName,
      value: payload.Parameter.Value,
    };
  } catch {
    return null;
  }
}

/**
 * Loads a list of SSM parameter names and populates missing keys in targetEnv.
 * Never overwrites explicitly injected environment variables.
 */
export async function hydrateEnvFromSsm(
  envToParamName: Record<string, string>,
  targetEnv: Record<string, string | undefined> = process.env,
  options: SsmFetchOptions = {}
): Promise<string[]> {
  const loadedKeys: string[] = [];
  const entries = Object.entries(envToParamName).filter(
    ([envKey, paramName]) => Boolean(paramName) && !targetEnv[envKey]
  );

  if (entries.length === 0) {
    return loadedKeys;
  }

  const results = await Promise.all(
    entries.map(async ([envKey, paramName]) => {
      const param = await getSsmParameter(paramName, options);
      return { envKey, param };
    })
  );

  for (const { envKey, param } of results) {
    if (param?.value) {
      targetEnv[envKey] = param.value;
      loadedKeys.push(envKey);
    }
  }

  return loadedKeys;
}

/**
 * Default cold-start SSM hydration when SSM_PARAM_PREFIX (e.g. `/lexai/prod`) is configured
 * inside an AWS Lambda environment.
 */
export async function hydrateDefaultLexAiSecrets(
  targetEnv: Record<string, string | undefined> = process.env,
  options: SsmFetchOptions = {}
): Promise<string[]> {
  const prefix = (targetEnv.SSM_PARAM_PREFIX || "").replace(/\/+$/, "");
  if (!prefix) {
    return [];
  }

  const secretKeys = [
    "DATABASE_URL",
    "CLERK_PUBLISHABLE_KEY",
    "CLERK_SECRET_KEY",
    "GEMINI_API_KEY",
    "GROQ_API_KEY",
    "OPENAI_API_KEY",
    "COHERE_API_KEY",
  ];

  const mapping: Record<string, string> = {};
  for (const key of secretKeys) {
    mapping[key] = `${prefix}/${key}`;
  }

  return hydrateEnvFromSsm(mapping, targetEnv, options);
}
