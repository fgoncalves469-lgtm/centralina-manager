import { describe, expect, it } from "vitest";
import { stockAfter, PART_VEHICLES, PART_CATEGORIES, categoryOptions, categorySuggestions, modelsForPartBrand, partVehicle, partHistoryLines, partHistoryTitle } from "@/lib/parts";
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

describe("Parts vehicle choices", () => {
  it("offers only Peugeot and Citroën", () => expect(PART_VEHICLES.map(v => v.brand)).toEqual(["Peugeot", "Citroën"]));
  it("limits Peugeot to 106 and 206", () => expect(modelsForPartBrand("Peugeot")).toEqual(["106", "206"]));
  it("limits Citroën to Saxo and C2", () => expect(modelsForPartBrand("Citroën")).toEqual(["Saxo", "C2"]));
  it("does not offer models for other brands", () => expect(modelsForPartBrand("Renault")).toEqual([]));
  it("recognizes existing short models", () => expect(partVehicle("106")).toEqual({ brand: "Peugeot", model: "Peugeot 106" }));
  it("preserves existing unrecognized model data", () => expect(partVehicle("Legacy model").model).toBe("Legacy model"));
});

describe("Parts categories", () => {
  it("offers the fixed workshop categories", () => expect(PART_CATEGORIES).toContain("ECU e electrónica"));
  it("keeps a category already saved on a part", () => expect(categoryOptions("Sensores")).toContain("Sensores"));
  it("keeps an older category that is no longer offered", () => expect(categoryOptions("Legenda antiga")).toContain("Legenda antiga"));
  it("does not duplicate a category saved with different capitalization", () => expect(categoryOptions("sensores").filter(c => c.toLowerCase() === "sensores")).toHaveLength(1));
  it("offers the fixed list first and still the categories already in use", () =>
    expect(categorySuggestions(null, ["Sensores", "Glow plugs"])).toEqual([...PART_CATEGORIES, "Glow plugs"]));
  it("keeps a category typed by hand in the form", () => expect(categorySuggestions("Turbos", [])).toContain("Turbos"));
  it("does not repeat an in-use category written with different capitalization", () =>
    expect(categorySuggestions(null, ["sensores"]).filter(c => c.toLowerCase() === "sensores")).toHaveLength(1));
});

describe("Parts change history", () => {
  it("shows the old and new values for an edited field", () =>
    expect(partHistoryLines("updated", { changes: { name: { from: "Old sensor", to: "MAP sensor" } } }))
      .toEqual(["Name: Old sensor → MAP sensor"]));
  it("shows when a field was cleared", () =>
    expect(partHistoryLines("updated", { changes: { location: { from: "Shelf A", to: null } } }))
      .toEqual(["Location: Shelf A → None"]));
  it("shows the stock result and the movement note", () =>
    expect(partHistoryLines("out", { quantity: 2, stock_after: 3, note: "Used on 206" }))
      .toEqual(["Quantity: 2", "Stock after: 3", "Note: Used on 206"]));
  it("labels deleted parts without losing their history", () => expect(partHistoryTitle("delete")).toBe("Part deleted"));
});