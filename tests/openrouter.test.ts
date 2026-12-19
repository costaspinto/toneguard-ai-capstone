import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class { models = { generateContent: vi.fn() }; },
  ThinkingLevel: { LOW: "LOW" },
}));

import { AiConfigurationError, AiOutputError, analyzeMessage } from "@/lib/ai";

const request = {
  message: "Could you please share the updated report today?",
  audience: "colleague" as const,
  channel: "work_chat" as const,
  desiredTone: "professional" as const,
  intent: "request" as const,
  context: "The report is needed for a client meeting.",
};

const validResult = {
  detectedTone: "professional",
  toneLabel: "Professional and direct",
  summary: "The message is clear and polite, with a specific request and deadline.",
  overallScore: 88,
  scores: { professionalism: 90, clarity: 91, empathy: 78, confidence: 89 },
  strengths: ["The request is specific."],
  risks: [],
  rewrite: { text: "Could you please share the updated report today?", rationale: "This keeps the deadline while sounding courteous." },
  alternatives: {
    warmer: "When you have a moment, could you please share the updated report today?",
    moreConcise: "Please share the updated report today.",
    moreAssertive: "Please send the updated report by the end of today.",
  },
  improvementTips: ["Keep deadlines explicit when timing matters."],
  audienceFit: "good_fit",
};

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe("OpenRouter provider", () => {
  beforeEach(() => {
    vi.stubEnv("AI_PROVIDER", "openrouter");
    vi.stubEnv("OPENROUTER_API_KEY", "unit-test-openrouter-key");
    vi.stubEnv("OPENROUTER_MODEL", "mistralai/mistral-5-nano");
    vi.stubEnv("OPENROUTER_FALLBACK_MODELS", "openai/gpt-oss-120b");
    vi.stubEnv("OPENROUTER_TIMEOUT_MS", "45000");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends strict structured output with ordered model fallbacks", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({
      model: "mistralai/mistral-5-nano",
      choices: [{ message: { content: JSON.stringify(validResult) }, finish_reason: "stop" }],
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await analyzeMessage(request);
    expect(result).toEqual(validResult);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer unit-test-openrouter-key");
    const body = JSON.parse(String(init.body));
    expect(body.models).toEqual(["mistralai/mistral-5-nano", "openai/gpt-oss-120b"]);
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.provider).toMatchObject({ allow_fallbacks: true, sort: "throughput", require_parameters: true });
  });

  it("maps OpenRouter HTTP errors to safe provider metadata", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ error: { code: "rate_limit_exceeded", message: "redacted" } }, 429));
    vi.stubGlobal("fetch", fetchMock);

    await expect(analyzeMessage(request)).rejects.toMatchObject({
      name: "AiProviderError",
      providerStatus: 429,
      providerCode: "rate_limit_exceeded",
      providerErrorName: "OpenRouterApiError",
    });
  });

  it("rejects malformed model output", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ choices: [{ message: { content: "not-json" } }] }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(analyzeMessage(request)).rejects.toBeInstanceOf(AiOutputError);
  });

  it("requires an OpenRouter key when OpenRouter is selected", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    await expect(analyzeMessage(request)).rejects.toBeInstanceOf(AiConfigurationError);
  });
});