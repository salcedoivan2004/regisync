"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, FileText, Printer, Star, ShieldCheck } from "lucide-react";
import { DOC_TYPES, DOC_TYPE_IDS, ISSUE_LABEL, PAYMENT_METHOD_LABEL, peso } from "@/lib/catalog";
import { can } from "@/lib/roles";
import { useStore } from "@/lib/store";
import { DEFAULT_PARAMS, simulate } from "@/lib/simulation";
import { describe, fmt, pareto } from "@/lib/stats";
import { isoDay } from "@/lib/seed";
import type { PaymentMethod } from "@/lib/types";
import { cn, downloadText, fmtDateTime, hoursBetween, toCSV } from "@/lib/utils";
import { PageHeader } from "../shared";
import { Button, Panel, Select, SyntheticNote } from "../ui/primitives";
import { ChartTooltip, axisProps, gridProps } from "../charts";

type Row = Record<string, string | number>;
interface Report {
  id: string;
  title: string;
  description: string;
  rows: Row[];
  extra?: React.ReactNode;
}

export function Reports() {
  const role = useStore((s) => s.role);
  const requests = useStore((s) => s.requests);
  const payments = useStore((s) => s.payments);
  const windows = useStore((s) => s.windows);
  const issues = useStore((s) => s.issues);
  const feedback = useStore((s) => s.feedback);
  const audit = useStore((s) => s.audit);
  const [days, setDays] = useState(30);
  const [active, setActive] = useState("daily");

  const reports = useMemo<Report[]>(() => {
    const cutoff = Date.now() - days * 86400000;
    const inRange = requests.filter((r) => new Date(r.requestedAt).getTime() >= cutoff);
    const pay = payments.filter((p) => new Date(p.createdAt).getTime() >= cutoff);
    const out: Report[] = [];

    // Daily transactions
    const daily = new Map<string, Row>();
    inRange.forEach((r) => {
      const k = r.requestedAt.slice(0, 10);
      const e = daily.get(k) ?? { date: k, received: 0, released: 0, verified_payments: 0, collections_php_simulated: 0 };
      e.received = Number(e.received) + 1;
      daily.set(k, e);
    });
    requests.forEach((r) => {
      const k = r.stageTimes.released?.slice(0, 10);
      if (k && daily.has(k)) daily.get(k)!.released = Number(daily.get(k)!.released) + 1;
    });
    pay.filter((p) => p.status === "verified").forEach((p) => {
      const k = p.verifiedAt!.slice(0, 10);
      if (daily.has(k)) {
        const e = daily.get(k)!;
        e.verified_payments = Number(e.verified_payments) + 1;
        e.collections_php_simulated = +(Number(e.collections_php_simulated) + p.amount).toFixed(2);
      }
    });
    out.push({ id: "daily", title: "Daily transaction summary", description: "Requests received, documents released and verified collections per day.", rows: [...daily.values()].sort((a, b) => String(b.date).localeCompare(String(a.date))) });

    // Document processing
    out.push({
      id: "documents",
      title: "Document processing report",
      description: "Volume, completion and turnaround by document type.",
      rows: DOC_TYPE_IDS.map((d) => {
        const rs = inRange.filter((r) => r.docType === d);
        const rel = rs.filter((r) => r.stage === "released");
        const tat = describe(rel.map((r) => hoursBetween(r.requestedAt, r.stageTimes.released)));
        return {
          document: DOC_TYPES[d].name, method: DOC_TYPES[d].method, requests: rs.length, released: rel.length,
          in_progress: rs.length - rel.length - rs.filter((r) => r.exception === "cancelled").length,
          mean_turnaround_h: fmt(tat.mean, 1), median_turnaround_h: fmt(tat.median, 1),
          rework_rate_pct: rel.length ? ((rel.filter((r) => r.qa.rework.length).length / rel.length) * 100).toFixed(1) : "—",
        };
      }),
    });

    // Payments
    out.push({
      id: "payments",
      title: "Payment transaction report",
      description: "Simulated payments by method and status.",
      rows: (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => {
        const ps = pay.filter((p) => p.method === m);
        const v = ps.filter((p) => p.status === "verified");
        return {
          method: PAYMENT_METHOD_LABEL[m], transactions: ps.length, verified: v.length, pending: ps.filter((p) => p.status === "pending").length,
          failed: ps.filter((p) => p.status === "failed").length, total_verified_php_simulated: v.reduce((a, p) => a + p.amount, 0).toFixed(2),
          reconciled_pct: v.length ? ((v.filter((p) => p.reconciled).length / v.length) * 100).toFixed(1) : "—",
        };
      }),
    });

    // Workload
    out.push({
      id: "workload",
      title: "Workload report",
      description: "Assigned, completed and overdue requests per window, with back-office load.",
      rows: windows.map((w) => {
        const rs = inRange.filter((r) => r.window === w.id);
        return {
          window: w.label, focus: w.focus, personnel: w.personnel, assigned: rs.length, completed: rs.filter((r) => r.stage === "released").length,
          open: rs.filter((r) => r.stage !== "released" && r.exception !== "cancelled").length,
          overdue: rs.filter((r) => r.stage !== "released" && r.expectedRelease < isoDay(new Date())).length,
          back_office_h_per_day: w.backOffice.reduce((a, b) => a + b.hoursPerDay, 0),
        };
      }),
    });

    // QA
    const rel = inRange.filter((r) => r.stage === "released");
    const reworked = inRange.filter((r) => r.qa.rework.length);
    out.push({
      id: "qa",
      title: "Quality assurance summary",
      description: "First-pass yield and rework by document type.",
      rows: DOC_TYPE_IDS.map((d) => {
        const r1 = rel.filter((r) => r.docType === d);
        const rw = reworked.filter((r) => r.docType === d);
        return {
          document: DOC_TYPES[d].short, inspected: r1.length, first_pass: r1.filter((r) => !r.qa.rework.length).length, reworked: rw.length,
          first_pass_yield_pct: r1.length ? ((r1.filter((r) => !r.qa.rework.length).length / r1.length) * 100).toFixed(1) : "—",
        };
      }),
    });

    // SQC
    const iss = issues.filter((i) => new Date(i.at).getTime() >= cutoff);
    const counts: Record<string, number> = {};
    iss.forEach((i) => (counts[i.category] = (counts[i.category] ?? 0) + 1));
    out.push({
      id: "sqc",
      title: "Statistical quality control report",
      description: "Issue frequencies ranked for Pareto prioritization (80% reference).",
      rows: pareto(counts, ISSUE_LABEL, 80).map((r, i) => ({ rank: i + 1, issue: r.label, count: r.count, percent: r.pct.toFixed(1), cumulative_percent: r.cumPct.toFixed(1), priority: r.vital ? "yes" : "" })),
    });

    // Process improvement
    const c = simulate("current", DEFAULT_PARAMS);
    const p = simulate("proposed", DEFAULT_PARAMS);
    const cmp = (metric: string, a: number, b: number, unit: string) => ({ metric, current: a.toFixed(1), proposed: b.toFixed(1), unit, change_pct: a ? (((b - a) / a) * 100).toFixed(1) : "—" });
    out.push({
      id: "lab",
      title: "Process improvement comparison",
      description: "Default normal-day scenario from the Process Improvement Lab (hypothetical parameters).",
      rows: [
        cmp("Cumulative staff-hours", c.staffHours, p.staffHours, "h/day"),
        cmp("Completed within hours", c.completedInHours, p.completedInHours, "requests"),
        cmp("Physical transactions", c.physicalTransactions, p.physicalTransactions, "visits"),
        cmp("Manual process steps", c.manualSteps, p.manualSteps, "steps"),
        cmp("Mean turnaround", c.avgTurnaround, p.avgTurnaround, "min"),
        cmp("Student in-office time", c.avgInPerson, p.avgInPerson, "min"),
        cmp("Registrar utilization", c.pools.registrar.utilization * 100, p.pools.registrar.utilization * 100, "%"),
      ],
    });

    // Feedback
    const fb = feedback.filter((f) => new Date(f.at).getTime() >= cutoff);
    const avg = (k: "rating" | "speed" | "clarity") => (fb.length ? fb.reduce((a, f) => a + f[k], 0) / fb.length : NaN);
    out.push({
      id: "feedback",
      title: "Aggregated service feedback",
      description: "Ratings submitted through the Student Experience Preview (synthetic).",
      rows: [1, 2, 3, 4, 5].map((s) => ({ stars: s, overall: fb.filter((f) => f.rating === s).length, speed: fb.filter((f) => f.speed === s).length, clarity: fb.filter((f) => f.clarity === s).length })),
      extra: (
        <div className="grid gap-4 md:grid-cols-[1fr_1.3fr]">
          <div className="grid grid-cols-3 gap-2">
            {(["rating", "speed", "clarity"] as const).map((k) => (
              <div key={k} className="glass-inset rounded-xl p-3 text-center">
                <div className="text-[11px] capitalize text-ink-4">{k === "rating" ? "Overall" : k}</div>
                <div className="tnum mt-1 flex items-center justify-center gap-1 text-[22px] font-semibold">{fmt(avg(k), 2)}<Star size={14} className="fill-[var(--amber)] text-amber" /></div>
              </div>
            ))}
            <div className="col-span-3 text-[11.5px] text-ink-3">{fb.length} responses in range</div>
          </div>
          <div className="h-[160px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[1, 2, 3, 4, 5].map((s) => ({ s: `${s}★`, n: fb.filter((f) => f.rating === s).length }))} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="s" {...axisProps} />
                <YAxis {...axisProps} width={36} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--line)" }} />
                <Bar dataKey="n" name="Responses" fill="var(--c4)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ),
    });

    if (can(role, "logbook.view")) {
      out.push({
        id: "audit",
        title: "Audit trail",
        description: "Security-relevant actions recorded by REGISYNC (most recent 300).",
        rows: audit.slice(0, 300).map((a) => ({ time: fmtDateTime(a.at), actor: a.actor, role: a.role, action: a.action, target: a.target, detail: a.detail ?? "" })),
      });
    }
    return out;
  }, [requests, payments, windows, issues, feedback, audit, days, role]);

  const rep = reports.find((r) => r.id === active) ?? reports[0];
  const cols = rep.rows[0] ? Object.keys(rep.rows[0]) : [];

  return (
    <div>
      <PageHeader
        eyebrow="Insight · Consolidated"
        title="Reports &"
        italic="Service Quality"
        description="Filter, inspect and export consolidated operational reports. Exports are CSV files generated in your browser."
        actions={
          <Select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Report period">
            {[7, 14, 30, 45, 60].map((d) => <option key={d} value={d}>Last {d} days</option>)}
          </Select>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Panel className="no-print h-fit p-2">
          <ul className="space-y-0.5">
            {reports.map((r) => (
              <li key={r.id}>
                <button onClick={() => setActive(r.id)} className={cn("focus-ring flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors", active === r.id ? "bg-glass-solid shadow-[0_1px_3px_rgba(0,0,0,0.08)]" : "hover:bg-line")}>
                  {r.id === "audit" ? <ShieldCheck size={15} className="mt-0.5 text-ink-3" /> : <FileText size={15} className="mt-0.5 text-ink-3" />}
                  <span>
                    <span className="block text-[13px] font-medium">{r.title}</span>
                    <span className="tnum block text-[11px] text-ink-4">{r.rows.length} rows</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        <motion.div key={rep.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <Panel strong className="overflow-hidden">
            <div className="flex flex-wrap items-start gap-3 border-b border-line p-5">
              <div className="mr-auto">
                <div className="eyebrow">REGISYNC report · last {days} days · generated {fmtDateTime(new Date().toISOString())}</div>
                <h2 className="mt-1 text-[19px] font-semibold tracking-[-0.01em]">{rep.title}</h2>
                <p className="mt-0.5 text-[12.5px] text-ink-3">{rep.description}</p>
              </div>
              <div className="no-print flex gap-2">
                <Button variant="outline" size="sm" onClick={() => window.print()}><Printer size={14} /> Print</Button>
                <Button variant="primary" size="sm" disabled={!rep.rows.length} onClick={() => downloadText(`regisync-${rep.id}-report.csv`, toCSV(rep.rows))}>
                  <Download size={14} /> Export CSV
                </Button>
              </div>
            </div>
            {rep.extra && <div className="border-b border-line p-5">{rep.extra}</div>}
            <div className="scroll-thin max-h-[60dvh] overflow-auto">
              <table className="w-full text-[12.5px]">
                <thead className="sticky top-0 bg-glass-solid">
                  <tr className="border-b border-line text-left">
                    {cols.map((c) => <th key={c} className="whitespace-nowrap px-4 py-2.5 font-medium capitalize text-ink-3">{c.replace(/_/g, " ")}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rep.rows.map((r, i) => (
                    <tr key={i} className="border-b border-line">
                      {cols.map((c) => <td key={c} className={cn("whitespace-nowrap px-4 py-2", typeof r[c] === "number" && "tnum")}>{String(r[c])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rep.rows.length && <div className="py-12 text-center text-[13px] text-ink-3">No data in this period.</div>}
            </div>
          </Panel>
          <SyntheticNote className="mt-3">Report values derive from synthetic demonstration data. Monetary figures are simulated ({peso(0).slice(0, 1)}).</SyntheticNote>
        </motion.div>
      </div>
    </div>
  );
}
