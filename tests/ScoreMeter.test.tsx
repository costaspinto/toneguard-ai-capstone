import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ScoreMeter } from "@/components/ScoreMeter";

describe("ScoreMeter", () => {
  it("exposes the score accessibly to assistive technology", () => {
    render(<ScoreMeter score={91} />);
    const meter = screen.getByRole("meter", { name: "Overall message health score" });
    expect(meter).toHaveAttribute("aria-valuenow", "91");
    expect(meter).toHaveAttribute("aria-valuetext", "91 out of 100, Strong");
    expect(screen.getByText("Strong")).toBeInTheDocument();
  });

  it("clamps invalid and out-of-range values", () => {
    const { rerender } = render(<ScoreMeter score={150} />);
    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "100");
    rerender(<ScoreMeter score={Number.NaN} />);
    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "0");
  });
});
