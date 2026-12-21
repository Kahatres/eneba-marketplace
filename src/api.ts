import { useEffect, useState } from "react";
export type Game = {
  id: number;
  title: string;
  region: string;
  platform: string;
  price: number;
  retail: number;
  genre: string;
  description: string;
};
export type Offer = { id: number; name: string; rating: number; cents: number };
export type Line = Offer &
  Pick<Game, "title" | "region" | "platform"> & { product: number };
export type Receipt = Omit<Line, "id"> & {
  id: string;
  created: string;
  code: string;
};
export const money = (cents: number) => "€" + (cents / 100).toFixed(2);
class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export class PriceChange extends Error {
  constructor(
    message: string,
    public prices: Record<number, number>,
  ) {
    super(message);
  }
}
export async function api<T>(url: string, body?: object): Promise<T> {
  const response = await fetch(
    "/api/" + url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Market": "1" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await response.json().catch(() => {
    throw Error("Server unavailable. Please try again.");
  });
  if (response.status === 409 && data.prices)
    throw new PriceChange(data.error, data.prices);
  if (response.status === 401 && (url === "orders" || url === "checkout"))
    window.dispatchEvent(new Event("session-expired"));
  if (!response.ok) throw new HttpError(response.status, data.error);
  return data;
}
export function useData<T>(path: string) {
  const [data, set] = useState<T>();
  const [status, setStatus] = useState<number>();
  const [error, fail] = useState("");
  useEffect(() => {
    let live = true;
    api<T>(path)
      .then((value) => {
        if (live) set(value);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof HttpError) setStatus(e.status);
        fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [path]);
  return { data, error, status };
}
