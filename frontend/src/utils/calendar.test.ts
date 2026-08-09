import { describe, it, expect } from "vitest";
import { isoKey, buildMonthGrid } from "./calendar";

describe("isoKey", () => {
  it("formats a date as YYYY-MM-DD", () => {
    const d = new Date(Date.UTC(2026, 6, 26)); // July 26, 2026 (month is 0-indexed)
    expect(isoKey(d)).toBe("2026-07-26");
  });
});

describe("buildMonthGrid", () => {
  it("returns a length that is a multiple of 7", () => {
    const grid = buildMonthGrid(new Date(2026, 6, 1)); // July 2026
    expect(grid.length % 7).toBe(0);
  });

  it("includes every real day of the month exactly once", () => {
    const grid = buildMonthGrid(new Date(2026, 6, 1)); // July 2026 has 31 days
    const realDays = grid.filter((d): d is Date => d !== null);
    expect(realDays.length).toBe(31);
    expect(realDays[0].getDate()).toBe(1);
    expect(realDays[realDays.length - 1].getDate()).toBe(31);
  });

  it("pads the start of the grid so weeks stay Monday-first", () => {
    // July 1, 2026 is a Wednesday, so 2 leading nulls (Mon, Tue) are expected.
    const grid = buildMonthGrid(new Date(2026, 6, 1));
    expect(grid[0]).toBeNull();
    expect(grid[1]).toBeNull();
    expect(grid[2]?.getDate()).toBe(1);
  });

  it("handles a month starting exactly on Monday with zero padding", () => {
    // June 1, 2026 is a Monday.
    const grid = buildMonthGrid(new Date(2026, 5, 1));
    expect(grid[0]?.getDate()).toBe(1);
  });

  it("produces a different grid for a different month", () => {
    const july = buildMonthGrid(new Date(2026, 6, 1));
    const august = buildMonthGrid(new Date(2026, 7, 1));
    const julyRealDays = july.filter((d) => d !== null).length;
    const augustRealDays = august.filter((d) => d !== null).length;
    expect(julyRealDays).toBe(31);
    expect(augustRealDays).toBe(31);
    expect(july).not.toEqual(august);
  });
});
