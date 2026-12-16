import { describe, expect, it } from "vitest";
import { analysisRequestSchema, analysisResultSchema } from "@/lib/schemas";

const validRequest = {
  message: "Could you please send the updated report today?",
  audience: "colleague",
  channel: "work_chat",
  desiredTone: "professional",
  intent: "request",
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

describe("analysisRequestSchema", () => {
  it("accepts a valid review request", () => {
    expect(analysisRequestSchema.safeParse(validRequest).success).toBe(true);
  });

  it("rejects oversized message content", () => {
    const result = analysisRequestSchema.safeParse({ ...validRequest, message: "x".repeat(6001) });
    expect(result.success).toBe(false);
  });

  it("rejects unsupported audience values", () => {
    const result = analysisRequestSchema.safeParse({ ...validRequest, audience: "everyone" });
    expect(result.success).toBe(false);
  });
});

describe("analysisResultSchema", () => {
  it("accepts the expected structured AI result", () => {
    expect(analysisResultSchema.safeParse(validResult).success).toBe(true);
  });

  it("rejects out-of-range scores and malformed risk levels", () => {
    const result = analysisResultSchema.safeParse({
      ...validResult,
      overallScore: 140,
      risks: [{ severity: "critical", issue: "Bad tone", whyItMatters: "It may be misunderstood.", suggestion: "Rewrite it." }],
    });
    expect(result.success).toBe(false);
  });
});
