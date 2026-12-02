import "server-only";
import type { AiProvider, AiFailureReason } from "../../shared/ai-provider";
import type { SampleAiErrorCode } from "../../shared/sample-ai";

export const AI_LIMITS = { inputTokens: 4096, outputTokens: 1600, timeoutMs: 25_000 } as const;

export class SampleAiError extends Error {
  constructor(readonly code: SampleAiErrorCode, readonly reason?: AiFailureReason) {
    super(code);
  }
}

export function getAiProvider(): AiProvider | null {
  const configured = process.env.AI_PROVIDER?.trim();
  const provider = configured || (process.env.OPENAI_API_KEY?.trim() ? "openai" : "gemini");

  if (provider === "openai" && process.env.OPENAI_API_KEY?.trim()) return "openai";

  if (provider === "gemini" && process.env.GEMINI_API_KEY?.trim()) return "gemini";

  return null;
}

export function getSearchQueryProvider(): AiProvider | null {
  return process.env.ENABLE_REMOTE_QUERY_PLAN === "true" ? getAiProvider() : null;
}

export function getSampleAiProvider(): AiProvider | null {
  const enabled = process.env.ENABLE_PUBLIC_SAMPLE_AI?.trim();

  if (enabled === "true") return getAiProvider();

  if (enabled || process.env.VERCEL === "1" || process.env.VERCEL_ENV) return null;

  try {
    const origin = new URL(process.env.BETTER_AUTH_URL ?? "");

    if (origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname)) return getAiProvider();
  } catch { /* Missing configuration leaves sample generation disabled. */ }

  return null;
}

export function requireSampleAiProvider(expected: unknown = getSampleAiProvider()): AiProvider {
  const provider = getSampleAiProvider();

  if (!provider || provider !== expected) throw new SampleAiError("unavailable");

  return provider;
}

export function requireAiProvider(expected: unknown = getAiProvider()): AiProvider {
  const configured = getAiProvider();

  if (!configured || expected !== configured) throw new SampleAiError("unavailable");

  return configured;
}

export async function readProviderJson(response: Response, maximumBytes = 65_536,
  diagnostic?: { provider: AiProvider; operation: "input_tokens" | "generation" }): Promise<unknown> {
  if (!response.ok) {
    if (diagnostic) {
      const value = await readProviderJson(new Response(response.body), 8192).catch(error => {
        if (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name)) throw error;
        return null;
      });
      const error = value && typeof value === "object" && "error" in value ? value.error : null;
      const tags = error && typeof error === "object" ? error as Record<string, unknown> : {};
      const safeTag = (name: string, value: unknown) => {
        if (typeof value !== "string") return undefined;
        if (name === "requestId") return /^req_[a-zA-Z0-9_-]{1,100}$/u.test(value) ? value : undefined;
        if (name === "param") return /^(model|input|instructions|text\.format(?:\.schema)?|reasoning\.effort|max_output_tokens)$/u.test(value) ? value : undefined;
        const known = name === "type"
          ? ["invalid_request_error", "authentication_error", "permission_error", "rate_limit_error", "server_error", "not_found_error"]
          : ["invalid_json_schema", "invalid_value", "unsupported_parameter", "model_not_found", "context_length_exceeded", "invalid_api_key", "rate_limit_exceeded", "insufficient_quota"];
        return known.includes(value) ? value : undefined;
      };
      const details = Object.fromEntries(Object.entries({ type: tags.type, code: tags.code, param: tags.param,
        requestId: response.headers.get("x-request-id") }).flatMap(([name, value]) => {
        const safe = safeTag(name, value);
        return safe ? [[name, safe]] : [];
      }));
      console.info("AI provider request rejected.", { ...diagnostic, status: response.status, ...details });
    }
    await response.body?.cancel().catch(() => undefined);

    throw new SampleAiError(response.status === 429 ? "limit" : "unavailable", response.status === 429 ? undefined : [401, 403].includes(response.status) ? "authorization" : [400, 404].includes(response.status) ? "configuration" : "upstream");
  }

  const reader = response.body?.getReader();

  if (!reader) throw new SampleAiError("unavailable");

  const chunks: Uint8Array[] = [];
  let length = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();

      if (done) break;

      length += value.length;

      if (length > maximumBytes) throw new SampleAiError("unavailable", "output-limit");

      chunks.push(value);
    }

    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch (error) {
    if (error instanceof SyntaxError) throw new SampleAiError("unavailable", "invalid-json");
    throw error;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
