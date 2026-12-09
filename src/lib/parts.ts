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