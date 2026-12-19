import type { Line } from "./api";

// Serialize edits and payments across same-origin tabs when Web Locks are available.
export async function withCartLock(task: () => Promise<void>): Promise<void> {
  if (navigator.locks) await navigator.locks.request("eneba-cart", task);
  else await task();
}
export function loadCart(): Line[] {
  try {
    const rows = JSON.parse(localStorage.getItem("cart") || "[]");
    if (!Array.isArray(rows) || rows.length > 30) return [];
    const ids = new Set<number>();
    for (const row of rows) {
      if (
        !row ||
        ![row.id, row.product, row.cents].every(
          (v) => Number.isSafeInteger(v) && v > 0,
        ) ||
        ![row.name, row.platform, row.region, row.title].every(
          (v) => typeof v === "string" && v.trim(),
        ) ||
        !Number.isFinite(row.rating) ||
        ids.has(row.id)
      )
        return [];
      ids.add(row.id);
    }
    return rows;
  } catch {
    return [];
  }
}

export function writeCart(lines: Line[]) {
  localStorage.setItem("cart", JSON.stringify(lines));
  localStorage.removeItem("token");
}
export function notifySessionChange() {
  localStorage.setItem("session-change", crypto.randomUUID());
}
