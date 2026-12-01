import { DOC_TYPES } from "@/lib/catalog";
import { isoDay } from "@/lib/seed";
import type { DocRequest, IssueRecord } from "@/lib/types";
import { hoursBetween } from "@/lib/utils";

export interface AnalyticsFilter {
  days: number;
  doc: string;
  window: string;
}

export interface Dataset {
  requests: DocRequest[];
  released: DocRequest[];
  issues: IssueRecord[];
  turnaround: number[]; // hours, request → release
  processing: number[]; // hours, payment verified → ready
  preparation: number[]; // hours, preparation → quality (handling proxy)
  daily: { day: string; volume: number; released: number; rework: number; meanTat: number; meanPayWait: number; backlog: number; appts: number }[];
}

export const METRICS = {
  turnaround: { label: "Turnaround time", unit: "h", def: "Hours from request receipt to document release (released requests only)." },
  processing: { label: "Processing duration", unit: "h", def: "Hours from payment verification to ready-for-pickup — the office-controlled portion." },
  preparation: { label: "Preparation handling time", unit: "h", def: "Hours a document spends in preparation before QA — a proxy for personnel handling time." },
  volume: { label: "Daily transaction volume", unit: "requests", def: "Number of requests received per business day." },
} as const;
export type MetricKey = keyof typeof METRICS;

export function buildDataset(all: DocRequest[], issues: IssueRecord[], f: AnalyticsFilter): Dataset {
  const cutoff = Date.now() - f.days * 86400000;
  const requests = all.filter(
    (r) => new Date(r.requestedAt).getTime() >= cutoff && (f.doc === "all" || r.docType === f.doc) && (f.window === "all" || r.window === Number(f.window)),
  );
  const released = requests.filter((r) => r.stage === "released" && r.stageTimes.released);
  const fin = (xs: number[]) => xs.filter((x) => Number.isFinite(x) && x >= 0);
  const turnaround = fin(released.map((r) => hoursBetween(r.requestedAt, r.stageTimes.released)));
  const processing = fin(released.map((r) => hoursBetween(r.stageTimes.payment_verified, r.stageTimes.ready)));
  const preparation = fin(released.map((r) => hoursBetween(r.stageTimes.preparation, r.stageTimes.quality)));

  const byDay = new Map<string, DocRequest[]>();
  for (const r of requests) {
    const k = r.requestedAt.slice(0, 10);
    byDay.set(k, [...(byDay.get(k) ?? []), r]);
  }
  const daily: Dataset["daily"] = [];
  const d = new Date(cutoff);
  const end = isoDay(new Date());
  while (isoDay(d) <= end) {
    if (d.getDay() !== 0 && d.getDay() !== 6) {
      const k = isoDay(d);
      const rs = byDay.get(k) ?? [];
      if (rs.length) {
        const rel = rs.filter((r) => r.stage === "released");
        const tats = fin(rel.map((r) => hoursBetween(r.requestedAt, r.stageTimes.released)));
        const waits = fin(rs.map((r) => hoursBetween(r.stageTimes.awaiting_payment, r.stageTimes.payment_verified)));
        const dayEnd = new Date(k + "T17:00:00").getTime();
        const backlog = all.filter((r) => new Date(r.requestedAt).getTime() < dayEnd && (!r.stageTimes.released || new Date(r.stageTimes.released).getTime() > dayEnd)).length;
        daily.push({
          day: k,
          volume: rs.length,
          released: rel.length,
          rework: rel.filter((r) => r.qa.rework.length > 0).length,
          // Right-censoring guard: a day's mean turnaround is only reported once
          // ≥ 80% of its requests are released; otherwise only the fastest
          // completions would be averaged, biasing recent days downward.
          meanTat: tats.length && rel.length / rs.length >= 0.8 ? tats.reduce((a, b) => a + b, 0) / tats.length : NaN,
          meanPayWait: waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : NaN,
          backlog,
          appts: rs.filter((r) => r.appointment).length,
        });
      }
    }
    d.setDate(d.getDate() + 1);
  }
  const iss = issues.filter((i) => new Date(i.at).getTime() >= cutoff && (f.window === "all" || i.window === Number(f.window)) && (f.doc === "all" || !i.requestId || requests.some((r) => r.id === i.requestId)));
  return { requests, released, issues: iss, turnaround, processing, preparation, daily };
}

export function seriesFor(ds: Dataset, m: MetricKey): number[] {
  if (m === "volume") return ds.daily.map((d) => d.volume);
  return ds[m];
}

export function docLabel(id: string) {
  return id === "all" ? "All documents" : DOC_TYPES[id as keyof typeof DOC_TYPES].short;
}
