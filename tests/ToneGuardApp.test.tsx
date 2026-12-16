import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ToneGuardApp } from "@/components/ToneGuardApp";

const reviewFixture = {
  detectedTone: "professional" as const,
  toneLabel: "Professional and direct",
  summary: "The message is clear and respectful, with a direct request and a useful next step.",
  overallScore: 88,
  scores: { professionalism: 91, clarity: 93, empathy: 78, confidence: 89 },
  strengths: ["The request is specific."],
  risks: [{
    severity: "low" as const,
    issue: "The deadline could be softer",
    whyItMatters: "A short deadline can sound abrupt without context.",
    suggestion: "Add a brief reason for the timing.",
  }],
  rewrite: {
    text: "Could you please send the updated report by the end of today?",
    rationale: "This keeps the deadline while making the request more courteous.",
  },
  alternatives: {
    warmer: "When you have a moment, could you please send the updated report today?",
    moreConcise: "Please send the updated report today.",
    moreAssertive: "Please send the updated report by the end of today.",
  },
  improvementTips: ["Give a short reason when a deadline is urgent."],
  audienceFit: "good_fit" as const,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ToneGuardApp", () => {
  it("renders the editor and keeps analysis disabled for an empty message", () => {
    render(<ToneGuardApp />);
    expect(screen.getByRole("heading", { name: /say it better/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Message to review")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /analyze my message/i })).toBeDisabled();
  });

  it("loads an editable example into the message editor", () => {
    render(<ToneGuardApp />);
    fireEvent.click(screen.getByRole("button", { name: /customer follow-up/i }));
    expect(screen.getByLabelText("Message to review")).toHaveValue(
      "You still haven't sent the documents. I need them today or I can't do anything with your request.",
    );
    expect(screen.getByRole("button", { name: /analyze my message/i })).toBeEnabled();
  });

  it("renders a validated review, switches rewrite variants and applies the selected version", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: reviewFixture, requestId: "test-request" }),
    }));

    render(<ToneGuardApp />);
    fireEvent.change(screen.getByLabelText("Message to review"), {
      target: { value: "Could you send me the updated report today?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /analyze my message/i }));

    expect(await screen.findByText("Professional and direct")).toBeInTheDocument();
    expect(screen.getByText("The message is clear and respectful, with a direct request and a useful next step.")).toBeInTheDocument();
    expect(screen.getByText("The deadline could be softer")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Warmer" }));
    expect(screen.getByText(reviewFixture.alternatives.warmer)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /use this version/i }));
    expect(screen.getByLabelText("Message to review")).toHaveValue(reviewFixture.alternatives.warmer);
    await waitFor(() => expect(screen.queryByText("Professional and direct")).not.toBeInTheDocument());
  });

  it("shows a readable API error instead of failing silently", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: { code: "RATE_LIMITED", message: "Please wait before trying again." } }),
    }));

    render(<ToneGuardApp />);
    fireEvent.change(screen.getByLabelText("Message to review"), {
      target: { value: "Could you send me the updated report today?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /analyze my message/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Please wait before trying again.");
  });
});
