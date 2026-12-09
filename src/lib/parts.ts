export type StockMovement = "in" | "out" | "adjust";

export const PART_VEHICLES = [
  { brand: "Peugeot", models: ["106", "206"] },
  { brand: "Citroën", models: ["Saxo", "C2"] },
] as const;

export const PART_CATEGORIES = [
  "Sensores",
  "Alimentação",
  "Ignição",
  "Admissão e turbo",
  "Escape e antipoluição",
  "Refrigeração",
  "Transmissão",
  "Eléctrica",
  "ECU e electrónica",
  "Motor",
  "Consumíveis",
  "Ferramentas e diagnóstico",
] as const;

export function categoryOptions(current: string | null): string[] {
  const list: string[] = [...PART_CATEGORIES];
  if (current && !list.some((c) => c.toLowerCase() === current.toLowerCase())) list.push(current);
  return list;
}

/** Fixed categories first, then any category already used on a part, so nothing is lost. */
export function categorySuggestions(current: string | null, existing: (string | null)[]): string[] {
  const list = categoryOptions(current);
  for (const value of existing) {
    if (value && !list.some((c) => c.toLowerCase() === value.toLowerCase())) list.push(value);
  }
  return list;
}

export function partVehicle(model: string | null) {
  for (const vehicle of PART_VEHICLES) {
    const found = vehicle.models.find(m => model?.toLowerCase() === m.toLowerCase() || model?.toLowerCase() === `${vehicle.brand} ${m}`.toLowerCase());
    if (found) return { brand: vehicle.brand, model: `${vehicle.brand} ${found}` };
  }
  return { brand: "", model: model ?? "" };
}

export function modelsForPartBrand(brand: string): readonly string[] {
  return PART_VEHICLES.find(v => v.brand === brand)?.models ?? [];
}

export function stockAfter(current: number, type: StockMovement, quantity: number): number {
  if (!Number.isInteger(quantity) || quantity < (type === "adjust" ? 0 : 1)) {
    throw new Error("Enter a valid whole number");
  }
  if (type === "out" && quantity > current) throw new Error("Not enough stock");
  return type === "adjust" ? quantity : current + (type === "in" ? quantity : -quantity);
}

const HISTORY_ACTIONS: Record<string, string> = {
  created: "Part created",
  updated: "Details updated",
  in: "Stock in",
  out: "Stock out",
  adjust: "Stock adjusted",
  delete: "Part deleted",
};

const HISTORY_FIELDS: Record<string, string> = {
  name: "Name",
  model: "Vehicle",
  category: "Category",
  location: "Location",
  notes: "Notes",
};

export function partHistoryTitle(action: string): string {
  return HISTORY_ACTIONS[action] ?? "Change recorded";
}

function historyValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "None";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

/** Turns the database's JSON audit details into concise, readable history lines. */
export function partHistoryLines(action: string, details: unknown): string[] {
  if (!details || typeof details !== "object" || Array.isArray(details)) return [];
  const data = details as Record<string, unknown>;
  const changes = data["changes"];

  if (action === "updated" && changes && typeof changes === "object" && !Array.isArray(changes)) {
    return Object.entries(changes as Record<string, unknown>).map(([field, change]) => {
      const values = change && typeof change === "object" && !Array.isArray(change)
        ? change as Record<string, unknown>
        : {};
      return `${HISTORY_FIELDS[field] ?? field}: ${historyValue(values["from"])} → ${historyValue(values["to"])}`;
    });
  }

  const lines: string[] = [];
  const quantity = data["quantity"];
  const stock = data["stock_after"];
  if (action === "created" && quantity !== undefined) lines.push(`Initial quantity: ${historyValue(quantity)}`);
  if ((action === "in" || action === "out") && quantity !== undefined) lines.push(`Quantity: ${historyValue(quantity)}`);
  if (action === "adjust" && quantity !== undefined) lines.push(`Counted quantity: ${historyValue(quantity)}`);
  if (action === "delete" && quantity !== undefined) lines.push(`Previous stock: ${historyValue(quantity)}`);
  if (["in", "out", "adjust"].includes(action) && stock !== undefined) lines.push(`Stock after: ${historyValue(stock)}`);
  if (typeof data["note"] === "string" && data["note"]) lines.push(`Note: ${data["note"]}`);
  return lines;
}