// Central Bank of Uzbekistan exchange rates (public JSON feed).
// Falls back gracefully: if the feed can't be reached, the declarant enters
// the rate by hand on the Payments tab.

import { SOURCES } from "../knowledge/reference";

interface CbuRow {
  Ccy: string;
  Rate: string;
  Nominal: string;
  Date: string; // DD.MM.YYYY
}

export interface RateSet {
  rates: Record<string, number>;
  date: string | null;
  source: string;
  ok: boolean;
  error?: string;
}

const cache = new Map<string, RateSet>();

export async function fetchCbuRates(date?: string | null): Promise<RateSet> {
  const key = date || "today";
  const hit = cache.get(key);
  if (hit?.ok) return hit;
  const url = date
    ? `https://cbu.uz/uz/arkhiv-kursov-valyut/json/all/${date}/`
    : "https://cbu.uz/uz/arkhiv-kursov-valyut/json/";
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`CBU responded ${res.status}`);
    const rows = (await res.json()) as CbuRow[];
    const rates: Record<string, number> = { UZS: 1 };
    let rowDate: string | null = null;
    for (const r of rows) {
      const nominal = Number(r.Nominal) || 1;
      const rate = Number(String(r.Rate).replace(",", "."));
      if (Number.isFinite(rate)) rates[r.Ccy.toUpperCase()] = rate / nominal;
      if (!rowDate && r.Date) {
        const [d, m, y] = r.Date.split(".");
        rowDate = `${y}-${m}-${d}`;
      }
    }
    const set: RateSet = { rates, date: rowDate, source: `CBU (${SOURCES.cbuRates})`, ok: true };
    cache.set(key, set);
    return set;
  } catch (e) {
    return {
      rates: { UZS: 1 },
      date: null,
      source: "unavailable",
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
