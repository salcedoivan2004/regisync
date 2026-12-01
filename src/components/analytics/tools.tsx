"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, Legend,
} from "recharts";
import { ChevronDown, Info, Plus, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { ISSUE_LABEL } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import type { IssueCategory } from "@/lib/types";
import { correlationStrength, describe, fmt, histogram, imrChart, linearFit, pChart, pareto, pearson, sturges, type ControlChart } from "@/lib/stats";
import { cn, fmtDate } from "@/lib/utils";
import { Badge, Button, Input, Panel, Segmented, Select, Slider, SyntheticNote } from "../ui/primitives";
import { ChartFrame, ChartTooltip, axisProps, gridProps } from "../charts";
import { useCan } from "../shared";
import { METRICS, seriesFor, type Dataset, type MetricKey } from "./dataset";

export function Interpretation({ title = "Interpretation", children, defaultOpen = false }: { title?: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button onClick={() => setOpen(!open)} className="focus-ring flex w-full items-center gap-2 rounded text-left text-[12px] font-medium text-ink-2" aria-expanded={open}>
        <Info size={13} /> {title}
        <ChevronDown size={13} className={cn("ml-auto transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="pt-2 text-[12px] leading-relaxed text-ink-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ───────── Check sheet ───────── */
const CATS = Object.keys(ISSUE_LABEL) as IssueCategory[];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export function CheckSheet({ ds }: { ds: Dataset }) {
  const addIssue = useStore((s) => s.addIssue);
  const canRecord = useCan("analytics.record");
  const [cat, setCat] = useState<IssueCategory>("processing_delay");
  const [win, setWin] = useState(1);
  const [note, setNote] = useState("");
  const grid = useMemo(() => {
    const g: Record<string, number[]> = {};
    CATS.forEach((c) => (g[c] = [0, 0, 0, 0, 0]));
    ds.issues.forEach((i) => {
      const d = new Date(i.at).getDay();
      if (d >= 1 && d <= 5) g[i.category][d - 1]++;
    });
    return g;
  }, [ds.issues]);
  const total = ds.issues.length;
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4">
          <div>
            <div className="eyebrow">Check sheet · issues by category × weekday</div>
            <h3 className="mt-1 text-[14.5px] font-semibold">{total} recorded issues</h3>
          </div>
        </div>
        <div className="scroll-thin overflow-x-auto p-5">
          <table className="w-full min-w-[640px] text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-left text-ink-3">
                <th className="py-2 font-medium">Issue category</th>
                {WEEKDAYS.map((d) => <th key={d} className="py-2 text-center font-medium">{d}</th>)}
                <th className="py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {CATS.map((c) => {
                const row = grid[c];
                const t = row.reduce((a, b) => a + b, 0);
                return (
                  <tr key={c} className="border-b border-line">
                    <td className="py-2.5 pr-3">{ISSUE_LABEL[c]}</td>
                    {row.map((n, i) => (
                      <td key={i} className="py-2.5 text-center"><Tally n={n} /></td>
                    ))}
                    <td className="tnum py-2.5 text-right font-semibold">{t}</td>
                  </tr>
                );
              })}
              <tr>
                <td className="py-2.5 font-medium text-ink-2">Total</td>
                {WEEKDAYS.map((_, i) => <td key={i} className="tnum py-2.5 text-center font-semibold">{CATS.reduce((a, c) => a + grid[c][i], 0)}</td>)}
                <td className="tnum py-2.5 text-right font-semibold">{total}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel className="p-5">
        <div className="eyebrow">Record an issue</div>
        <div className="mt-3 space-y-3">
          <Select value={cat} onChange={(e) => setCat(e.target.value as IssueCategory)} className="w-full" aria-label="Issue category">
            {CATS.map((c) => <option key={c} value={c}>{ISSUE_LABEL[c]}</option>)}
          </Select>
          <Select value={win} onChange={(e) => setWin(Number(e.target.value))} className="w-full" aria-label="Window">
            {[1, 2, 3, 4, 5, 6, 7].map((w) => <option key={w} value={w}>Window {w}</option>)}
          </Select>
          <Input placeholder="Observation / note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          <Button
            variant="primary"
            className="w-full"
            disabled={!canRecord}
            onClick={() => {
              addIssue(cat, win, note.trim() || "Recorded via check sheet");
              setNote("");
              toast.success("Issue recorded", { description: ISSUE_LABEL[cat] });
            }}
          >
            <Plus size={14} /> Add tally
          </Button>
        </div>
        <div className="mt-5 border-t border-line pt-4">
          <Interpretation defaultOpen>
            A check sheet is a structured tally for collecting occurrence data at the source. Frequencies here feed the Pareto analysis directly. Issues are auto-logged by REGISYNC (payment rejections, print failures, QA rejections, no-shows) and may be added manually.
          </Interpretation>
        </div>
      </Panel>
    </div>
  );
}

/** Classic tally marks (groups of five), falling back to a number for large counts. */
function Tally({ n }: { n: number }) {
  if (!n) return <span className="text-ink-4">·</span>;
  if (n > 20) return <span className="tnum text-[12px] font-medium text-ink-2">{n}</span>;
  const groups = Math.floor(n / 5);
  const rest = n % 5;
  const Group = ({ k, full }: { k: number; full: boolean }) => (
    <svg width={full ? 18 : 4 * k + 2} height="14" viewBox={`0 0 ${full ? 18 : 4 * k + 2} 14`} aria-hidden className="text-ink-2">
      {Array.from({ length: full ? 4 : k }).map((_, i) => (
        <line key={i} x1={2 + i * 4} y1="1" x2={2 + i * 4} y2="13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      ))}
      {full && <line x1="0" y1="11" x2="17" y2="3" stroke="var(--accent)" strokeWidth="1.4" strokeLinecap="round" />}
    </svg>
  );
  return (
    <span className="inline-flex items-center gap-1" title={String(n)} aria-label={`${n} occurrences`}>
      {Array.from({ length: groups }).map((_, i) => <Group key={i} k={5} full />)}
      {rest > 0 && <Group k={rest} full={false} />}
    </span>
  );
}

/* ───────── Histogram ───────── */
export function HistogramTool({ ds }: { ds: Dataset }) {
  const imported = useStore((s) => s.imported);
  const [metric, setMetric] = useState<MetricKey | "imported">("turnaround");
  const xs = metric === "imported" ? imported?.rows.map((r) => r.value) ?? [] : seriesFor(ds, metric);
  const [binsOverride, setBins] = useState<number | null>(null);
  const k = binsOverride ?? sturges(xs.length);
  const bins = histogram(xs, Math.max(1, k));
  const s = describe(xs);
  const unit = metric === "imported" ? "" : METRICS[metric].unit;
  const skew = Number.isFinite(s.mean) && s.sd ? (3 * (s.mean - s.median)) / s.sd : NaN;
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <ChartFrame
        eyebrow="Histogram"
        title={metric === "imported" ? imported?.name ?? "Imported series" : METRICS[metric].label}
        height={320}
        filename="histogram"
        actions={
          <Select value={metric} onChange={(e) => { setMetric(e.target.value as never); setBins(null); }} className="h-8 text-[12px]" aria-label="Metric">
            {(Object.keys(METRICS) as MetricKey[]).map((m) => <option key={m} value={m}>{METRICS[m].label}</option>)}
            {imported && <option value="imported">Imported: {imported.name}</option>}
          </Select>
        }
      >
        {xs.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bins} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barCategoryGap={1}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" tick={{ fill: "var(--ink-3)", fontSize: 10 }} />
              <YAxis {...axisProps} width={40} allowDecimals={false} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--line)" }} />
              <Bar dataKey="count" name="Frequency" fill="var(--c2)" radius={[4, 4, 0, 0]} animationDuration={500} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <Insufficient n={0} />
        )}
      </ChartFrame>
      <Panel className="space-y-4 p-5">
        <Slider label="Number of intervals" min={3} max={30} value={k} onChange={setBins} format={(v) => `${v}${binsOverride === null ? " (Sturges)" : ""}`} />
        <StatGrid s={s} unit={unit} />
        <Interpretation defaultOpen>
          {xs.length < 2 ? (
            "Not enough observations."
          ) : (
            <>
              n = {s.n}. Mean {fmt(s.mean)} {unit} vs. median {fmt(s.median)} {unit}
              {Number.isFinite(skew) && (Math.abs(skew) < 0.3 ? " — roughly symmetric." : skew > 0 ? " — right-skewed: a minority of long cases pulls the mean upward; the median better represents a typical case." : " — left-skewed.")}{" "}
              Interval count follows Sturges&apos; rule by default (k = ⌈log₂n⌉ + 1).
            </>
          )}
        </Interpretation>
      </Panel>
    </div>
  );
}

export function StatGrid({ s, unit }: { s: ReturnType<typeof describe>; unit: string }) {
  const rows: [string, number, number?][] = [
    ["n", s.n, 0], ["Mean", s.mean], ["Median", s.median], ["Std. dev.", s.sd], ["Min", s.min], ["Max", s.max], ["Range", s.range], ["Q1 / Q3", s.q1],
  ];
  return (
    <dl className="grid grid-cols-2 gap-2 text-[12px]">
      {rows.map(([k, v, d]) => (
        <div key={k} className="glass-inset rounded-lg px-2.5 py-1.5">
          <dt className="text-ink-4">{k}</dt>
          <dd className="tnum font-medium">
            {k === "Q1 / Q3" ? `${fmt(s.q1, 1)} / ${fmt(s.q3, 1)}` : fmt(v, d ?? 2)}
            {k !== "n" && k !== "Q1 / Q3" && unit ? <span className="text-ink-4"> {unit}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ───────── Pareto ───────── */
export function ParetoTool({ ds }: { ds: Dataset }) {
  const [threshold, setThreshold] = useState(80);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    ds.issues.forEach((i) => (c[i.category] = (c[i.category] ?? 0) + 1));
    return c;
  }, [ds.issues]);
  const rows = pareto(counts, ISSUE_LABEL, threshold);
  const vital = rows.filter((r) => r.vital);
  const total = rows.reduce((a, r) => a + r.count, 0);
  const vitalShare = rows.length ? (vital.length / rows.length) * 100 : 0;
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <ChartFrame eyebrow="Pareto chart" title="Issue frequency with cumulative percentage" height={340} filename="pareto">
        {rows.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 28, bottom: 30 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="label" {...axisProps} interval={0} angle={-22} textAnchor="end" height={60} tick={{ fill: "var(--ink-3)", fontSize: 10 }} />
              <YAxis yAxisId="l" {...axisProps} width={40} allowDecimals={false} />
              <YAxis yAxisId="r" orientation="right" {...axisProps} width={40} domain={[0, 100]} unit="%" />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--line)" }} />
              <ReferenceLine yAxisId="r" y={threshold} stroke="var(--amber)" strokeDasharray="4 4" label={{ value: `${threshold}%`, fill: "var(--amber)", fontSize: 10, position: "insideTopLeft" }} />
              <Bar yAxisId="l" dataKey="count" name="Frequency" radius={[5, 5, 0, 0]} animationDuration={500}>
                {rows.map((r) => <Cell key={r.key} fill={r.vital ? "var(--accent)" : "var(--c7)"} />)}
              </Bar>
              <Line yAxisId="r" dataKey="cumPct" name="Cumulative %" stroke="var(--ink)" strokeWidth={2} dot={{ r: 3, fill: "var(--ink)" }} animationDuration={500} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <Insufficient n={0} label="No issues recorded in this filter range." />
        )}
      </ChartFrame>
      <Panel className="space-y-4 p-5">
        <Slider label="Reference threshold" min={50} max={95} step={5} value={threshold} onChange={setThreshold} format={(v) => `${v}%`} />
        <div>
          <div className="eyebrow mb-2">Priority issues</div>
          <ol className="space-y-1.5">
            {vital.map((r, i) => (
              <li key={r.key} className="flex items-center gap-2 text-[12.5px]">
                <span className="tnum grid h-5 w-5 place-items-center rounded-full bg-accent text-[10px] font-bold text-accent-ink">{i + 1}</span>
                <span className="flex-1">{r.label}</span>
                <span className="tnum text-ink-3">{r.pct.toFixed(1)}%</span>
              </li>
            ))}
          </ol>
        </div>
        <Interpretation defaultOpen>
          {rows.length ? (
            <>
              {vital.length} of {rows.length} categories ({vitalShare.toFixed(0)}% of categories) account for ≥ {threshold}% of {total} recorded issues.{" "}
              {vitalShare <= 35 ? "Issues are concentrated — targeting these categories offers the most leverage." : "Issues are relatively dispersed; no strong Pareto concentration is evident in this dataset."} The threshold is a reference line, not an assumed 80/20 rule.
            </>
          ) : (
            "Record issues in the check sheet to build a Pareto analysis."
          )}
        </Interpretation>
      </Panel>
    </div>
  );
}

/* ───────── Scatter ───────── */
const PAIRS = {
  vol_tat: { x: "volume", y: "meanTat", xl: "Daily request volume", yl: "Mean turnaround (h)" },
  backlog_tat: { x: "backlog", y: "meanTat", xl: "Open workload at day end", yl: "Mean turnaround (h)" },
  appt_wait: { x: "appts", y: "meanPayWait", xl: "Appointment volume", yl: "Mean payment-verification wait (h)" },
} as const;

export function ScatterTool({ ds }: { ds: Dataset }) {
  const [pair, setPair] = useState<keyof typeof PAIRS>("vol_tat");
  const P = PAIRS[pair];
  const pts = ds.daily.map((d) => ({ x: d[P.x as keyof typeof d] as number, y: d[P.y as keyof typeof d] as number, day: d.day })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  const r = pearson(pts.map((p) => p.x), pts.map((p) => p.y));
  const fit = linearFit(pts.map((p) => p.x), pts.map((p) => p.y));
  const xMin = Math.min(...pts.map((p) => p.x));
  const xMax = Math.max(...pts.map((p) => p.x));
  const line = pts.length > 2 ? [{ x: xMin, y: fit.intercept + fit.slope * xMin }, { x: xMax, y: fit.intercept + fit.slope * xMax }] : [];
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <ChartFrame
        eyebrow="Scatter diagram"
        title={`${P.xl} vs. ${P.yl}`}
        height={340}
        filename="scatter"
        actions={
          <Select value={pair} onChange={(e) => setPair(e.target.value as never)} className="h-8 text-[12px]" aria-label="Variable pair">
            <option value="vol_tat">Volume vs. turnaround</option>
            <option value="backlog_tat">Workload vs. turnaround</option>
            <option value="appt_wait">Appointments vs. payment wait</option>
          </Select>
        }
      >
        {pts.length >= 3 ? (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 8, right: 12, left: -8, bottom: 8 }}>
              <CartesianGrid {...gridProps} vertical />
              <XAxis type="number" dataKey="x" name={P.xl} {...axisProps} domain={["auto", "auto"]} label={{ value: P.xl, position: "insideBottom", offset: -4, fill: "var(--ink-3)", fontSize: 11 }} />
              <YAxis type="number" dataKey="y" name={P.yl} {...axisProps} width={48} domain={["auto", "auto"]} />
              <ZAxis range={[44, 44]} />
              <Tooltip content={<ChartTooltip />} cursor={{ strokeDasharray: "3 3" }} />
              <Scatter data={pts} name="Day" fill="var(--c2)" fillOpacity={0.75} animationDuration={500} />
              <Scatter data={line} line={{ stroke: "var(--accent)", strokeWidth: 2 }} shape={() => <g />} name="Least-squares fit" legendType="line" />
            </ScatterChart>
          </ResponsiveContainer>
        ) : (
          <Insufficient n={pts.length} />
        )}
      </ChartFrame>
      <Panel className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-2">
          <div className="glass-inset rounded-xl p-3"><div className="text-[11px] text-ink-4">Pearson r</div><div className="tnum text-[22px] font-semibold">{fmt(r, 3)}</div></div>
          <div className="glass-inset rounded-xl p-3"><div className="text-[11px] text-ink-4">r²</div><div className="tnum text-[22px] font-semibold">{fmt(r * r, 3)}</div></div>
        </div>
        <div className="text-[12px] text-ink-2">
          n = {pts.length} days · slope {fmt(fit.slope, 3)} · <Badge tone={Math.abs(r) >= 0.5 ? "accent" : "neutral"}>{correlationStrength(r)} {r > 0 ? "positive" : r < 0 ? "negative" : ""}</Badge>
        </div>
        <Interpretation defaultOpen>
          {Number.isFinite(r) ? `r² = ${fmt(r * r, 2)} means about ${(r * r * 100).toFixed(0)}% of day-to-day variation in “${P.yl.toLowerCase()}” is linearly associated with “${P.xl.toLowerCase()}”. ` : ""}
          <b className="text-ink-2">Association is not causation:</b> both variables may respond to a third factor (e.g., seasonal demand or staffing levels). Use this as evidence for the fishbone diagram, then validate with controlled time studies.
        </Interpretation>
      </Panel>
    </div>
  );
}

/* ───────── Control charts ───────── */
export function ControlChartTool({ ds }: { ds: Dataset }) {
  const imported = useStore((s) => s.imported);
  const [kind, setKind] = useState<"imr" | "p" | "imported">("imr");
  const tat = ds.daily.filter((d) => Number.isFinite(d.meanTat));
  const charts = useMemo(() => {
    if (kind === "p") {
      const rel = ds.daily.filter((d) => d.released > 0);
      return { main: pChart(rel.map((d) => d.rework), rel.map((d) => d.released), rel.map((d) => d.day)), mr: null, unit: "", title: "p-chart — daily rework proportion" };
    }
    if (kind === "imported" && imported) {
      const c = imrChart(imported.rows.map((r) => r.value), imported.rows.map((r) => r.label));
      return { main: c.i, mr: c.mr, unit: "", title: `Individuals chart — ${imported.name}` };
    }
    const c = imrChart(tat.map((d) => d.meanTat), tat.map((d) => d.day));
    return { main: c.i, mr: c.mr, unit: " h", title: "Individuals (X) chart — daily mean turnaround" };
  }, [kind, ds.daily, imported]); // eslint-disable-line react-hooks/exhaustive-deps

  const ooc = charts.main.points.filter((p) => p.outOfControl);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          layoutId="cc-kind"
          value={kind}
          onChange={setKind}
          options={[
            { value: "imr", label: "I-MR · turnaround" },
            { value: "p", label: "p-chart · rework" },
            ...(imported ? [{ value: "imported" as const, label: `I-MR · ${imported.name}` }] : []),
          ]}
        />
      </div>
      {charts.main.warning && (
        <div className={cn("flex items-start gap-2 rounded-xl px-4 py-3 text-[12.5px]", charts.main.sufficient ? "bg-amber-soft text-amber" : "bg-rose-soft text-rose")}>
          <AlertTriangle size={15} className="mt-px shrink-0" /> {charts.main.warning}
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <ControlPlot chart={charts.main} title={charts.title} unit={charts.unit} pct={kind === "p"} />
          {charts.mr && charts.mr.points.length > 0 && <ControlPlot chart={charts.mr} title="Moving range (MR) chart" unit={charts.unit} height={180} />}
        </div>
        <Panel className="space-y-4 p-5">
          <dl className="grid grid-cols-3 gap-2 text-[12px]">
            {[["UCL", charts.main.ucl], ["CL", charts.main.cl], ["LCL", charts.main.lcl]].map(([k, v]) => (
              <div key={k as string} className="glass-inset rounded-lg px-2.5 py-1.5">
                <dt className="text-ink-4">{k}</dt>
                <dd className="tnum font-medium">{kind === "p" ? `${((v as number) * 100).toFixed(1)}%` : fmt(v as number)}</dd>
              </div>
            ))}
          </dl>
          <div>
            <div className="eyebrow mb-1.5">Out-of-control signals ({ooc.length})</div>
            <ul className="scroll-thin max-h-[160px] space-y-1 overflow-y-auto text-[12px]">
              {ooc.map((p) => (
                <li key={p.i} className="flex justify-between gap-2">
                  <span className="tnum">{p.label.length === 10 ? fmtDate(p.label + "T00:00:00", "MMM d") : p.label}</span>
                  <span className="text-ink-3">{p.rule}</span>
                </li>
              ))}
              {ooc.length === 0 && charts.main.sufficient && <li className="text-ink-3">No signals — process appears stable under these rules.</li>}
            </ul>
          </div>
          <Interpretation defaultOpen>
            {kind === "p"
              ? "The p-chart tracks the proportion of released documents that needed rework each day. Limits vary with daily sample size n (p̄ ± 3√(p̄(1−p̄)/n))."
              : "Each point is one day's mean turnaround (an individual observation). Limits: X̄ ± 2.66·MR̄; MR chart UCL = 3.267·MR̄. Signals: points beyond 3σ limits, or runs of 8 on one side of the center line. Days with fewer than 80% of requests released are excluded to avoid right-censoring bias."}{" "}
            Signals indicate special-cause variation worth investigating — not necessarily a failure. Limits from synthetic data are illustrative only.
          </Interpretation>
        </Panel>
      </div>
    </div>
  );
}

function ControlPlot({ chart, title, unit, pct, height = 300 }: { chart: ControlChart; title: string; unit: string; pct?: boolean; height?: number }) {
  if (!chart.sufficient) return <Panel className="p-6"><Insufficient n={chart.points.length} label={chart.warning} /></Panel>;
  const data = chart.points.map((p) => ({ ...p, v: pct ? p.value * 100 : p.value, u: pct ? p.ucl * 100 : p.ucl, l: pct ? p.lcl * 100 : p.lcl, c: pct ? p.cl * 100 : p.cl }));
  return (
    <ChartFrame eyebrow="Control chart" title={title} height={height} filename="control-chart">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...axisProps} tickFormatter={(d) => (String(d).length === 10 ? fmtDate(d + "T00:00:00", "MMM d") : d)} minTickGap={24} />
          <YAxis {...axisProps} width={48} unit={pct ? "%" : ""} domain={["auto", "auto"]} />
          <Tooltip content={<ChartTooltip unit={pct ? "%" : unit} />} />
          <Legend wrapperStyle={{ fontSize: 11, color: "var(--ink-3)" }} />
          <Line dataKey="u" name="UCL" stroke="var(--rose)" strokeDasharray="5 4" dot={false} strokeWidth={1.4} type="stepAfter" isAnimationActive={false} />
          <Line dataKey="c" name="CL" stroke="var(--sage)" dot={false} strokeWidth={1.4} isAnimationActive={false} />
          <Line dataKey="l" name="LCL" stroke="var(--rose)" strokeDasharray="5 4" dot={false} strokeWidth={1.4} type="stepAfter" isAnimationActive={false} />
          <Line
            dataKey="v"
            name="Observation"
            stroke="var(--ink)"
            strokeWidth={1.6}
            animationDuration={600}
            dot={(props: { cx?: number; cy?: number; payload?: { outOfControl: boolean }; index?: number }) => (
              <circle key={props.index} cx={props.cx} cy={props.cy} r={props.payload?.outOfControl ? 5 : 2.5} fill={props.payload?.outOfControl ? "var(--rose)" : "var(--ink)"} stroke="var(--glass-solid)" strokeWidth={1} />
            )}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export function Insufficient({ n, label }: { n: number; label?: string }) {
  return (
    <div className="grid h-full min-h-[160px] place-items-center text-center">
      <div>
        <AlertTriangle size={18} className="mx-auto mb-2 text-amber" />
        <div className="text-[13px] font-medium">Insufficient data</div>
        <div className="mt-0.5 max-w-[340px] text-[12px] text-ink-3">{label ?? `Only ${n} usable observations in this filter. Widen the date range or remove filters.`}</div>
      </div>
    </div>
  );
}

/* ───────── Descriptive statistics ───────── */
export function DescriptiveTool({ ds }: { ds: Dataset }) {
  const total = ds.requests.length;
  const completed = ds.released.length;
  const onTime = ds.released.filter((r) => (r.stageTimes.ready ?? "").slice(0, 10) <= r.expectedRelease).length;
  const rework = ds.released.filter((r) => r.qa.rework.length > 0).length;
  const rates = [
    { k: "Completion rate", v: total ? completed / total : NaN, def: "Released requests ÷ all requests received in range (requests still in progress lower this rate)." },
    { k: "On-time release rate", v: completed ? onTime / completed : NaN, def: "Share of released documents that were ready on or before the expected release date." },
    { k: "Rework rate", v: completed ? rework / completed : NaN, def: "Share of released documents that required at least one correction or reprint before approval." },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        {rates.map((r) => (
          <Panel key={r.k} className="p-5">
            <div className="eyebrow">{r.k}</div>
            <div className="tnum mt-2 text-[30px] font-semibold tracking-tight">{Number.isFinite(r.v) ? `${(r.v * 100).toFixed(1)}%` : "—"}</div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-ink-3">{r.def}</p>
          </Panel>
        ))}
      </div>
      <Panel className="overflow-hidden">
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[820px] text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-left text-ink-3">
                {["Metric", "n", "Mean", "Median", "Min", "Max", "Range", "Std. dev.", "Definition"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {(Object.keys(METRICS) as MetricKey[]).map((m) => {
                const s = describe(seriesFor(ds, m));
                return (
                  <tr key={m} className="border-b border-line">
                    <td className="px-4 py-3 font-medium">{METRICS[m].label} <span className="text-ink-4">({METRICS[m].unit})</span></td>
                    {[s.n, s.mean, s.median, s.min, s.max, s.range, s.sd].map((v, i) => (
                      <td key={i} className="tnum px-4 py-3">{fmt(v, i === 0 ? 0 : 2)}</td>
                    ))}
                    <td className="max-w-[280px] px-4 py-3 text-[11.5px] text-ink-3">{METRICS[m].def}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      <SyntheticNote>Statistics are computed live from application-generated synthetic data and are not research findings. Standard deviation is the sample SD (n − 1).</SyntheticNote>
    </div>
  );
}
