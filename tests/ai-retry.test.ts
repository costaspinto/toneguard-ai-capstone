import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { generateContent, constructorOptions } = vi.hoisted(() => ({
  generateContent: vi.fn(),
  constructorOptions: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
    constructor(options: unknown) {
      constructorOptions(options);
    }
  },
  ThinkingLevel: { LOW: "LOW" },
}));

import { analyzeMessage } from "@/lib/ai";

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
  rewrite: {
    text: "Could you please share the updated report today?",
    rationale: "This keeps the deadline while sounding courteous.",
  },
  alternatives: {
    warmer: "When you have a moment, could you please share the updated report today?",
    moreConcise: "Please share the updated report today.",
    moreAssertive: "Please send the updated report by the end of today.",
  },
  improvementTips: ["Keep deadlines explicit when timing matters."],
  audienceFit: "good_fit",
};

describe("Gemini retry and timeout configuration", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "unit-test-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
    // Deliberately test that an over-limit value is capped at 70 seconds.
    vi.stubEnv("AI_REQUEST_TIMEOUT_MS", "90000");
    generateContent.mockReset();
    constructorOptions.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses one bounded attempt and a 70-second provider timeout", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(validResult) });

    const result = await analyzeMessage(request);

    expect(result).toEqual(validResult);
    expect(constructorOptions).toHaveBeenCalledWith({
      apiKey: "unit-test-key",
      apiVersion: "v1beta",
      httpOptions: {
        retryOptions: { attempts: 1 },
      },
    });
    expect(generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-3.5-flash-lite",
        config: expect.objectContaining({
          httpOptions: expect.objectContaining({ timeout: 70000 }),
        }),
      }),
    );
  });

  it("preserves safe status metadata when Gemini returns DEADLINE_EXCEEDED", async () => {
    const providerError = Object.assign(
      new Error(JSON.stringify({ error: { status: "DEADLINE_EXCEEDED" } })),
      { name: "ApiError", status: 504 },
    );
    generateContent.mockRejectedValue(providerError);

    await expect(analyzeMessage(request)).rejects.toMatchObject({
      name: "AiProviderError",
      providerStatus: 504,
      providerCode: "DEADLINE_EXCEEDED",
    });
  });
});