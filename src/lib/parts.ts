export type StockMovement = "in" | "out" | "adjust";

export function stockAfter(current: number, type: StockMovement, quantity: number): number {
  if (!Number.isInteger(quantity) || quantity < (type === "adjust" ? 0 : 1)) {
    throw new Error("Enter a valid whole number");
  }
  if (type === "out" && quantity > current) throw new Error("Not enough stock");
  return type === "adjust" ? quantity : current + (type === "in" ? quantity : -quantity);
}