import { z } from "zod";

export const audienceSchema = z.enum([
  "customer",
  "colleague",
  "manager",
  "client",
  "friend",
  "general",
]);

export const channelSchema = z.enum([
  "email",
  "work_chat",
  "customer_support",
  "social_post",
  "other",
]);

export const desiredToneSchema = z.enum([
  "professional",
  "friendly",
  "empathetic",
  "confident",
  "concise",
  "diplomatic",
]);

export const intentSchema = z.enum([
  "inform",
  "request",
  "apologize",
  "decline",
  "complain",
  "follow_up",
  "persuade",
  "other",
]);

export const analysisRequestSchema = z.object({
  message: z.string().trim().min(3, "Enter a message to review.").max(6000, "Keep the message under 6,000 characters."),
  audience: audienceSchema,
  channel: channelSchema,
  desiredTone: desiredToneSchema,
  intent: intentSchema,
  context: z.string().trim().max(500, "Context must be 500 characters or fewer.").optional().default(""),
});

const scoreSchema = z.number().int().min(0).max(100);

export const analysisResultSchema = z.object({
  detectedTone: z.enum([
    "professional",
    "friendly",
    "neutral",
    "assertive",
    "empathetic",
    "too_casual",
    "aggressive",
    "unclear",
  ]),
  toneLabel: z.string().min(2).max(48),
  summary: z.string().min(10).max(500),
  overallScore: scoreSchema,
  scores: z.object({
    professionalism: scoreSchema,
    clarity: scoreSchema,
    empathy: scoreSchema,
    confidence: scoreSchema,
  }),
  strengths: z.array(z.string().min(3).max(180)).max(4),
  risks: z.array(z.object({
    severity: z.enum(["low", "medium", "high"]),
    issue: z.string().min(3).max(100),
    whyItMatters: z.string().min(5).max(220),
    suggestion: z.string().min(5).max(220),
  })).max(4),
  rewrite: z.object({
    text: z.string().min(3).max(7000),
    rationale: z.string().min(5).max(300),
  }),
  alternatives: z.object({
    warmer: z.string().min(3).max(7000),
    moreConcise: z.string().min(3).max(7000),
    moreAssertive: z.string().min(3).max(7000),
  }),
  improvementTips: z.array(z.string().min(5).max(180)).max(4),
  audienceFit: z.enum(["good_fit", "could_improve", "poor_fit"]),
});

export type AnalysisRequest = z.infer<typeof analysisRequestSchema>;
export type AnalysisResult = z.infer<typeof analysisResultSchema>;

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
  }),
});


/** JSON Schema sent to Gemini so the model is guided toward the same contract
 * that the server subsequently enforces with Zod. */
export const geminiResponseJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "detectedTone", "toneLabel", "summary", "overallScore", "scores",
    "strengths", "risks", "rewrite", "alternatives", "improvementTips", "audienceFit",
  ],
  properties: {
    detectedTone: { type: "string", enum: ["professional", "friendly", "neutral", "assertive", "empathetic", "too_casual", "aggressive", "unclear"] },
    toneLabel: { type: "string" },
    summary: { type: "string" },
    overallScore: { type: "integer", minimum: 0, maximum: 100 },
    scores: {
      type: "object", additionalProperties: false,
      required: ["professionalism", "clarity", "empathy", "confidence"],
      properties: {
        professionalism: { type: "integer", minimum: 0, maximum: 100 },
        clarity: { type: "integer", minimum: 0, maximum: 100 },
        empathy: { type: "integer", minimum: 0, maximum: 100 },
        confidence: { type: "integer", minimum: 0, maximum: 100 },
      },
    },
    strengths: { type: "array", items: { type: "string" }, maxItems: 4 },
    risks: {
      type: "array", maxItems: 4,
      items: {
        type: "object", additionalProperties: false,
        required: ["severity", "issue", "whyItMatters", "suggestion"],
        properties: {
          severity: { type: "string", enum: ["low", "medium", "high"] },
          issue: { type: "string" },
          whyItMatters: { type: "string" },
          suggestion: { type: "string" },
        },
      },
    },
    rewrite: {
      type: "object", additionalProperties: false,
      required: ["text", "rationale"],
      properties: { text: { type: "string" }, rationale: { type: "string" } },
    },
    alternatives: {
      type: "object", additionalProperties: false,
      required: ["warmer", "moreConcise", "moreAssertive"],
      properties: {
        warmer: { type: "string" },
        moreConcise: { type: "string" },
        moreAssertive: { type: "string" },
      },
    },
    improvementTips: { type: "array", items: { type: "string" }, maxItems: 4 },
    audienceFit: { type: "string", enum: ["good_fit", "could_improve", "poor_fit"] },
  },
} as const;
