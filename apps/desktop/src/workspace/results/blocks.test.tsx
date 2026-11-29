// F4: the estimate as Big-O blocks: one tile = the work at the smallest size, same tile size
// everywhere, the reference dashed, capped columns past MAX_TILES.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ProfileView } from "@/bindings";
import { ComplexityBlocks, MAX_TILES, workUnits } from "./ComplexityBlocks";
import "@/i18n";

describe("workUnits", () => {
  it("counts each size's time as a multiple of the smallest size's", () => {
    expect(workUnits([{ n: 10, us: 5 }, { n: 20, us: 10 }, { n: 40, us: 21 }])).toEqual([
      { n: 10, units: 1 },
      { n: 20, units: 2 },
      { n: 40, units: 4 },
    ]);
    expect(workUnits([])).toEqual([]);
  });
});

describe("ComplexityBlocks", () => {
  it("draws one column per size for you and the reference, and caps tall columns", () => {
    const view = {
      points: [
        { n: 100, median_us: 10, samples_us: [] },
        { n: 1000, median_us: 1000, samples_us: [] },
      ],
      reference: [
        { n: 100, us: 10 },
        { n: 1000, us: 100 },
      ],
      estimate: null,
    } as unknown as ProfileView;
    render(<ComplexityBlocks view={view} label="Estimated: O(n²)" />);
    expect(screen.getByTestId("blocks-you-100")).toHaveAttribute("data-units", "1");
    expect(screen.getByTestId("blocks-ref-1000")).toHaveAttribute("data-units", "10");
    const tall = screen.getByTestId("blocks-you-1000");
    expect(tall).toHaveAttribute("data-units", "100");
    expect(tall.querySelectorAll("rect").length).toBe(MAX_TILES);
    expect(screen.getByText(/Estimated: O\(n²\)/)).toBeInTheDocument();
  });
});
