import { describe, expect, it } from "vitest";
import { stockAfter } from "@/lib/parts";
import { tabsFor } from "@/lib/jobs";

describe("Parts stock", () => {
  it("adds incoming units", () => expect(stockAfter(3, "in", 2)).toBe(5));
  it("subtracts outgoing units", () => expect(stockAfter(3, "out", 2)).toBe(1));
  it("rejects exits larger than available stock", () => expect(() => stockAfter(3, "out", 4)).toThrow("Not enough stock"));
  it("adjusts to the exact counted quantity including zero", () => expect(stockAfter(3, "adjust", 0)).toBe(0));
  it("rejects negative adjustments", () => expect(() => stockAfter(3, "adjust", -1)).toThrow());
  it("rejects fractional units", () => expect(() => stockAfter(3, "in", 1.5)).toThrow());
  it("exposes the tab only to administrators", () => {
    expect(tabsFor("admin").some(t => t.to === "/parts")).toBe(true);
    expect(tabsFor("viewer").some(t => t.to === "/parts")).toBe(false);
    expect(tabsFor("contributor").some(t => t.to === "/parts")).toBe(false);
  });
});