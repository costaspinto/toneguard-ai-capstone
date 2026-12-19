import "server-only";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import {
  analysisResultSchema,
  geminiResponseJsonSchema,
  type AnalysisRequest,
  type AnalysisResult,
} from "@/lib/schemas";
import { buildAnalysisPrompt, TONEGUARD_SYSTEM_INSTRUCTION } from "@/lib/prompt";

const DEFAULT_OPENROUTER_MODEL = "mistralai/mistral-5-nano";
const DEFAULT_OPENROUTER_FALLBACK = "openai/gpt-oss-120b";
const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

export class AiConfigurationError extends Error {
  constructor() {
    super("The selected AI provider is not configured.");
    this.name = "AiConfigurationError";
  }
}

export class AiTimeoutError extends Error {
  constructor() {
    super("The AI request exceeded its configured time limit.");
    this.name = "AiTimeoutError";
  }
}

/** Safe provider metadata only. Never store prompts, completions, or API keys here. */
export class AiProviderError extends Error {
  readonly providerStatus?: number;
  readonly providerCode?: string;
  readonly providerErrorName?: string;

  constructor(details: {
    providerStatus?: number;
    providerCode?: string;
    providerErrorName?: string;
  } = {}) {
    super("The AI provider request failed.");
    this.name = "AiProviderError";
    this.providerStatus = details.providerStatus;
    this.providerCode = details.providerCode;
    this.providerErrorName = details.providerErrorName;
  }
}

export class AiOutputError extends Error {
  constructor() {
    super("The AI provider returned output that did not match the required structure.");
    this.name = "AiOutputError";
  }
}

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new AiConfigurationError();
  geminiClient ??= new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: { retryOptions: { attempts: 1 } },
  });
  return geminiClient;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getGeminiTimeoutMs(): number {
  const configured = Number.parseInt(process.env.AI_REQUEST_TIMEOUT_MS || "45000", 10);
  return Number.isFinite(configured) ? Math.min(Math.max(configured, 5000), 60000) : 45000;
}

function getOpenRouterTimeoutMs(): number {
  const configured = Number.parseInt(process.env.OPENROUTER_TIMEOUT_MS || "45000", 10);
  return Number.isFinite(configured) ? Math.min(Math.max(configured, 5000), 60000) : 45000;
}

function getSafeErrorCode(value: unknown): string | undefined {
  if (typeof value === "string" || typeof value === "number") return String(value).slice(0, 80);
  return undefined;
}

function getOpenRouterModels(): string[] {
  const primary = (process.env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL).trim();
  const fallbackValue = process.env.OPENROUTER_FALLBACK_MODELS || DEFAULT_OPENROUTER_FALLBACK;
  const fallbacks = fallbackValue.split(",").map((model) => model.trim()).filter(Boolean);
  return Array.from(new Set([primary, ...fallbacks])).slice(0, 4);
}

function extractMessageText(content: unknown): string | null {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const parts = content
      .filter((part): part is Record<string, unknown> => isRecord(part))
      .map((part) => part.text)
      .filter((part): part is string => typeof part === "string");
    return parts.length ? parts.join("\n") : null;
  }
  return null;
}

async function analyzeWithOpenRouter(input: AnalysisRequest): Promise<AnalysisResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new AiConfigurationError();

  const models = getOpenRouterModels();
  if (models.length === 0) throw new AiConfigurationError();

  const controller = new AbortController();
  const timeoutMs = getOpenRouterTimeoutMs();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "X-Title": "ToneGuard AI",
  };
  const appUrl = process.env.APP_URL;
  if (appUrl) {
    try {
      const parsedAppUrl = new URL(appUrl);
      if (parsedAppUrl.protocol === "https:") headers["HTTP-Referer"] = parsedAppUrl.origin;
    } catch {
      // The origin guard and health endpoint report invalid APP_URL separately.
    }
  }

  try {
    const response = await fetch(OPENROUTER_ENDPOINT, {
      method: "POST",
      headers,
      signal: controller.signal,
      cache: "no-store",
      body: JSON.stringify({
        models,
        messages: [
          { role: "system", content: TONEGUARD_SYSTEM_INSTRUCTION },
          { role: "user", content: buildAnalysisPrompt(input) },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "toneguard_analysis",
            strict: true,
            schema: geminiResponseJsonSchema,
          },
        },
        provider: {
          allow_fallbacks: true,
          sort: "throughput",
          require_parameters: true,
        },
        max_tokens: 1800,
        temperature: 0.2,
        stream: false,
      }),
    });

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new AiOutputError();
    }

    if (!response.ok) {
      const errorBody = isRecord(payload) && isRecord(payload.error) ? payload.error : {};
      throw new AiProviderError({
        providerStatus: response.status,
        providerCode: getSafeErrorCode(errorBody.code) || getSafeErrorCode(errorBody.type),
        providerErrorName: "OpenRouterApiError",
      });
    }

    if (!isRecord(payload) || !Array.isArray(payload.choices)) throw new AiOutputError();
    const firstChoice = payload.choices[0];
    if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) throw new AiOutputError();

    const rawText = extractMessageText(firstChoice.message.content);
    if (!rawText || rawText.length > 18000) throw new AiOutputError();

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new AiOutputError();
    }

    const validated = analysisResultSchema.safeParse(parsed);
    if (!validated.success) throw new AiOutputError();
    return validated.data;
  } catch (error) {
    if (
      error instanceof AiConfigurationError ||
      error instanceof AiTimeoutError ||
      error instanceof AiOutputError ||
      error instanceof AiProviderError
    ) {
      throw error;
    }
    if (controller.signal.aborted || (isRecord(error) && typeof error.name === "string" && error.name === "AbortError")) {
      throw new AiTimeoutError();
    }
    throw new AiProviderError({ providerErrorName: isRecord(error) && typeof error.name === "string" ? error.name : "OpenRouterNetworkError" });
  } finally {
    clearTimeout(timeoutHandle);
  }
}

async function analyzeWithGemini(input: AnalysisRequest): Promise<AnalysisResult> {
  const ai = getGeminiClient();
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const timeoutMs = getGeminiTimeoutMs();

  try {
    const response = await ai.models.generateContent({
      model,
      contents: buildAnalysisPrompt(input),
      config: {
        systemInstruction: TONEGUARD_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseJsonSchema: geminiResponseJsonSchema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        maxOutputTokens: 2048,
        httpOptions: { timeout: timeoutMs },
      },
    });

    const rawText = response.text;
    if (!rawText || rawText.length > 18000) throw new AiOutputError();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new AiOutputError();
    }
    const validated = analysisResultSchema.safeParse(parsed);
    if (!validated.success) throw new AiOutputError();
    return validated.data;
  } catch (error) {
    if (
      error instanceof AiConfigurationError ||
      error instanceof AiTimeoutError ||
      error instanceof AiOutputError ||
      error instanceof AiProviderError
    ) {
      throw error;
    }
    if (isRecord(error)) {
      const name = typeof error.name === "string" ? error.name.toLowerCase() : "";
      const message = typeof error.message === "string" ? error.message.toLowerCase() : "";
      if (name.includes("timeout") || name === "aborterror" || /timed? ?out|timeout|aborted/.test(message)) {
        throw new AiTimeoutError();
      }
      const providerStatus = typeof error.status === "number" ? error.status : typeof error.statusCode === "number" ? error.statusCode : undefined;
      const providerCode = getSafeErrorCode(error.code);
      throw new AiProviderError({ providerStatus, providerCode, providerErrorName: typeof error.name === "string" ? error.name : "GeminiApiError" });
    }
    throw new AiProviderError({ providerErrorName: "GeminiApiError" });
  }
}

export async function analyzeMessage(input: AnalysisRequest): Promise<AnalysisResult> {
  const selectedProvider = (process.env.AI_PROVIDER || "openrouter").trim().toLowerCase();
  if (selectedProvider === "openrouter") return analyzeWithOpenRouter(input);
  if (selectedProvider === "gemini") return analyzeWithGemini(input);
  throw new AiConfigurationError();
}