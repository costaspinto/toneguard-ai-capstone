import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateContent, constructorOptions } = vi.hoisted(() => ({
  generateContent: vi.fn(),
  constructorOptions: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
    constructor(options: unknown) { constructorOptions(options); }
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
  rewrite: { text: "Could you please share the updated report today?", rationale: "This keeps the deadline while sounding courteous." },
  alternatives: {
    warmer: "When you have a moment, could you please share the updated report today?",
    moreConcise: "Please share the updated report today.",
    moreAssertive: "Please send the updated report by the end of today.",
  },
  improvementTips: ["Keep deadlines explicit when timing matters."],
  audienceFit: "good_fit",
};

describe("Gemini rollback provider", () => {
  beforeEach(() => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "unit-test-gemini-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.8-flash");
    vi.stubEnv("AI_REQUEST_TIMEOUT_MS", "45000");
    generateContent.mockReset();
    constructorOptions.mockClear();
  });

  it("keeps the explicit Gemini rollback path working", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(validResult) });
    const result = await analyzeMessage(request);

    expect(result).toEqual(validResult);
    expect(constructorOptions).toHaveBeenCalledWith(expect.objectContaining({
      apiKey: "unit-test-gemini-key",
      apiVersion: "v1beta",
      httpOptions: { retryOptions: { attempts: 1 } },
    }));
    expect(generateContent).toHaveBeenCalledWith(expect.objectContaining({
      model: "gemini-3.8-flash",
      config: expect.objectContaining({ httpOptions: expect.objectContaining({ timeout: 45000 }) }),
    }));
  });
});