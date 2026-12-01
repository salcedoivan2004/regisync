"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Area, AreaChart, Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { AlertTriangle, ArrowUpRight, Banknote, CalendarClock, CheckCircle2, Clock3, FileInput, Hourglass, PackageCheck, Printer, ScanSearch, Stamp, Wallet } from "lucide-react";
import { DOC_TYPES, DOC_TYPE_IDS, STAGES, STAGE_SHORT, peso } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import type { DocRequest, Stage } from "@/lib/types";
import { isoDay } from "@/lib/seed";
import { cn, hoursBetween, fmtDate } from "@/lib/utils";
import { mean } from "@/lib/stats";
import { PageHeader, STAGE_COLOR, DocChip, StageBadge } from "../shared";
import { Panel, PanelHeader, Segmented, SyntheticNote, Badge } from "../ui/primitives";
import { ChartFrame, ChartTooltip, axisProps, gridProps, SERIES } from "../charts";
import { Sheet } from "../ui/overlay";
import { NextAction } from "../modules/next-action";

const isToday = (iso?: string) => !!iso && isoDay(new Date(iso)) === isoDay(new Date());

export function CommandCenter() {
  const requests = useStore((s) => s.requests);
  const payments = useStore((s) => s.payments);
  const appointments = useStore((s) => s.appointments);
  const capacity = useStore((s) => s.capacity);
  const windows = useStore((s) => s.windows);
  const openRequest = useStore((s) => s.openRequest);
  const [range, setRange] = useState<"14" | "30" | "45">("30");
  const [drill, setDrill] = useState<{ title: string; rows: DocRequest[] } | null>(null);

  const m = useMemo(() => {
    const active = requests.filter((r) => !r.historical && r.exception !== "cancelled");
    const by = (s: Stage) => active.filter((r) => r.stage === s);
    const today = isoDay(new Date());
    const overdue = active.filter((r) => r.stage !== "released" && r.expectedRelease < today);
    const pendingPay = payments.filter((p) => p.status === "pending");
    const verifiedToday = payments.filter((p) => p.status === "verified" && isToday(p.verifiedAt));
    const releasedRecent = requests.filter((r) => r.stage === "released" && r.stageTimes.released && Date.now() - new Date(r.stageTimes.released).getTime() < 7 * 86400000);
    const todayAppts = appointments.filter((a) => a.date === today && a.status !== "cancelled");
    const capToday = capacity.amCapacity + capacity.pmCapacity;
    const incomingToday = requests.filter((r) => isToday(r.requestedAt));

    // Trend
    const days = Number(range);
    const trend: { day: string; requests: number; released: number; payments: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      const k = isoDay(d);
      trend.push({
        day: k,
        requests: requests.filter((r) => r.requestedAt.slice(0, 10) === k).length,
        released: requests.filter((r) => r.stageTimes.released?.slice(0, 10) === k).length,
        payments: payments.filter((p) => p.status === "verified" && p.verifiedAt?.slice(0, 10) === k).reduce((a, p) => a + p.amount, 0) / 100,
      });
    }

    const demand = DOC_TYPE_IDS.map((id) => ({ id, name: DOC_TYPES[id].short, count: requests.filter((r) => r.docType === id && Date.now() - new Date(r.requestedAt).getTime() < days * 86400000).length })).sort((a, b) => b.count - a.count);
    const distribution = STAGES.filter((s) => s !== "released").map((s) => ({ stage: s, name: STAGE_SHORT[s], value: by(s).length }));
    const windowLoad = windows.map((w) => ({ name: `W${w.id}`, open: active.filter((r) => r.window === w.id && r.stage !== "released").length, capacity: w.dailyCapacity }));

    // Bottleneck: average dwell (hours) per stage from historical completed records
    const hist = requests.filter((r) => r.stage === "released").slice(0, 600);
    const dwell = STAGES.slice(0, -1).map((s, i) => {
      const next = STAGES[i + 1];
      const xs = hist.map((r) => hoursBetween(r.stageTimes[s], r.stageTimes[next])).filter((x) => Number.isFinite(x) && x >= 0);
      return { stage: s, name: STAGE_SHORT[s], hours: mean(xs) };
    });
    const maxDwell = Math.max(...dwell.map((d) => d.hours));

    const completedAll = requests.filter((r) => r.stage === "released");
    const onTime = completedAll.filter((r) => (r.stageTimes.ready ?? "").slice(0, 10) <= r.expectedRelease).length;

    return {
      active, by, overdue, pendingPay, verifiedToday, releasedRecent, todayAppts, capToday, incomingToday, trend, demand, distribution, windowLoad, dwell, maxDwell,
      completionRate: requests.length ? completedAll.length / requests.length : 0,
      onTimeRate: completedAll.length ? onTime / completedAll.length : 0,
      todayTotal: verifiedToday.reduce((a, p) => a + p.amount, 0),
    };
  }, [requests, payments, appointments, capacity, windows, range]);

  const reqsFor = (ids: string[]) => requests.filter((r) => ids.includes(r.id));
  const tiles = [
    { label: "Incoming today", value: m.incomingToday.length, icon: FileInput, tone: "var(--c7)", rows: m.incomingToday, sub: `${m.by("received").length} awaiting assessment` },
    { label: "Pending payments", value: m.pendingPay.length, icon: Wallet, tone: "var(--c4)", rows: reqsFor(m.pendingPay.map((p) => p.requestId)), sub: peso(m.pendingPay.reduce((a, p) => a + p.amount, 0)) + " simulated" },
    { label: "Verified today", value: m.verifiedToday.length, icon: Banknote, tone: "var(--c3)", rows: reqsFor(m.verifiedToday.map((p) => p.requestId)), sub: peso(m.todayTotal) + " collected" },
    { label: "Awaiting preparation", value: m.by("payment_verified").length + m.by("preparation").length, icon: Printer, tone: "var(--c5)", rows: [...m.by("payment_verified"), ...m.by("preparation")], sub: `${m.by("preparation").length} in production` },
    { label: "Quality verification", value: m.by("quality").length, icon: ScanSearch, tone: "var(--c1)", rows: m.by("quality"), sub: "Inspection queue" },
    { label: "Awaiting certification", value: m.by("certification").length, icon: Stamp, tone: "var(--c6)", rows: m.by("certification"), sub: "Signatory & dry seal" },
    { label: "Ready for pickup", value: m.by("ready").length, icon: PackageCheck, tone: "var(--c3)", rows: m.by("ready"), sub: "Claim slips active" },
    { label: "Released · 7 days", value: m.releasedRecent.length, icon: CheckCircle2, tone: "var(--c2)", rows: m.releasedRecent.slice(0, 200), sub: `${(m.onTimeRate * 100).toFixed(0)}% on-time (synthetic)` },
  ];

  const utilization = m.capToday ? m.todayAppts.length / m.capToday : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Operations · Live"
        title="Command"
        italic="Center"
        description="Real-time overview of registrar and cashier operations. Every figure is computed from the shared fulfillment state — select any metric to inspect its records."
        actions={<Segmented layoutId="cc-range" value={range} onChange={setRange} options={[{ value: "14", label: "14d" }, { value: "30", label: "30d" }, { value: "45", label: "45d" }]} />}
      />

      {/* Pipeline flow strip */}
      <Panel className="mb-4 overflow-hidden p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="eyebrow">Fulfillment pipeline · active requests</div>
          <span className="text-[11.5px] text-ink-3">{m.active.filter((r) => r.stage !== "released").length} in progress</span>
        </div>
        <div className="scroll-thin flex gap-1.5 overflow-x-auto pb-1">
          {m.distribution.map((d, i) => {
            const isBottleneck = d.value === Math.max(...m.distribution.slice(1).map((x) => x.value)) && i > 0;
            return (
              <motion.button
                key={d.stage}
                layout
                onClick={() => setDrill({ title: STAGE_SHORT[d.stage], rows: m.by(d.stage) })}
                className={cn("focus-ring group relative min-w-[112px] flex-1 overflow-hidden rounded-xl border border-line bg-glass-strong p-3 text-left transition-colors hover:border-line-strong")}
              >
                <motion.div className="absolute inset-x-0 bottom-0 origin-bottom" style={{ background: STAGE_COLOR[d.stage], opacity: 0.12 }} initial={false} animate={{ height: `${Math.min(100, d.value * 8)}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
                <div className="relative flex items-center gap-1.5 text-[11px] text-ink-3">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: STAGE_COLOR[d.stage] }} />
                  {d.name}
                </div>
                <motion.div key={d.value} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="tnum relative mt-1 text-[24px] font-semibold tracking-tight">
                  {d.value}
                </motion.div>
                {isBottleneck && d.value > 0 && (
                  <span className="relative mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-amber">
                    <AlertTriangle size={11} /> Highest queue
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
      </Panel>

      {/* KPI bento */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t, i) => (
          <motion.button
            key={t.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            whileHover={{ y: -2 }}
            onClick={() => setDrill({ title: t.label, rows: t.rows })}
            className="glass focus-ring group rounded-2xl p-4 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="grid h-8 w-8 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${t.tone} 14%, transparent)`, color: t.tone }}>
                <t.icon size={16} strokeWidth={1.8} />
              </span>
              <ArrowUpRight size={14} className="text-ink-4 opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
            <div className="tnum mt-3 text-[28px] font-semibold leading-none tracking-[-0.03em]">{t.value}</div>
            <div className="mt-1.5 text-[12.5px] font-medium text-ink-2">{t.label}</div>
            <div className="mt-0.5 truncate text-[11px] text-ink-4">{t.sub}</div>
          </motion.button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ChartFrame eyebrow="Daily transaction volume" title="Requests received vs. released" filename="transaction-trend" height={250}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={m.trend} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--c1)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--c1)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--c2)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--c2)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="day" {...axisProps} tickFormatter={(d) => fmtDate(d + "T00:00:00", "MMM d")} minTickGap={24} />
                <YAxis {...axisProps} width={40} />
                <Tooltip content={<ChartTooltip labelFormatter={(d: string) => fmtDate(d + "T00:00:00", "EEE, MMM d")} />} />
                <Area type="monotone" dataKey="requests" name="Requests" stroke="var(--c1)" strokeWidth={2} fill="url(#g1)" animationDuration={700} />
                <Area type="monotone" dataKey="released" name="Released" stroke="var(--c2)" strokeWidth={2} fill="url(#g2)" animationDuration={700} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartFrame>
        </div>
        <Panel className="flex flex-col">
          <PanelHeader eyebrow="Appointments · today" title="Capacity utilization" />
          <div className="flex flex-1 flex-col items-center justify-center p-5">
            <div className="relative h-36 w-36">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle cx="50" cy="50" r="42" fill="none" stroke="var(--line)" strokeWidth="9" />
                <motion.circle
                  cx="50" cy="50" r="42" fill="none" strokeLinecap="round" strokeWidth="9"
                  stroke={utilization > 0.9 ? "var(--rose)" : utilization > 0.75 ? "var(--amber)" : "var(--sage)"}
                  strokeDasharray={2 * Math.PI * 42}
                  initial={{ strokeDashoffset: 2 * Math.PI * 42 }}
                  animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - Math.min(1, utilization)) }}
                  transition={{ type: "spring", stiffness: 60, damping: 18 }}
                />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <div className="tnum text-[28px] font-semibold tracking-tight">{Math.round(utilization * 100)}%</div>
                  <div className="text-[11px] text-ink-3">
                    {m.todayAppts.length} / {m.capToday} slots
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-4 grid w-full grid-cols-2 gap-2 text-center text-[12px]">
              <div className="glass-inset rounded-xl p-2">
                <div className="text-ink-4">Overdue</div>
                <button className="tnum text-[18px] font-semibold text-rose hover:underline" onClick={() => setDrill({ title: "Overdue requests", rows: m.overdue })}>
                  {m.overdue.length}
                </button>
              </div>
              <div className="glass-inset rounded-xl p-2">
                <div className="text-ink-4">Completion</div>
                <div className="tnum text-[18px] font-semibold">{(m.completionRate * 100).toFixed(0)}%</div>
              </div>
            </div>
          </div>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ChartFrame eyebrow="Demand" title="Document types requested" filename="document-demand">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={m.demand} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} />
              <YAxis type="category" dataKey="name" {...axisProps} width={96} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--line)" }} />
              <Bar dataKey="count" name="Requests" radius={[0, 6, 6, 0]} animationDuration={600}>
                {m.demand.map((d, i) => (
                  <Cell key={d.id} fill={SERIES[i % SERIES.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>

        <ChartFrame eyebrow="Distribution" title="Active requests by stage" filename="stage-distribution">
          <div className="flex h-full items-center">
            <ResponsiveContainer width="55%" height="100%">
              <PieChart>
                <Pie data={m.distribution} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="88%" paddingAngle={2} stroke="none" animationDuration={600}>
                  {m.distribution.map((d) => (
                    <Cell key={d.stage} fill={STAGE_COLOR[d.stage]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="flex-1 space-y-1 text-[12px]">
              {m.distribution.map((d) => (
                <li key={d.stage} className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: STAGE_COLOR[d.stage] }} />
                  <span className="flex-1 text-ink-2">{d.name}</span>
                  <span className="tnum font-medium">{d.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </ChartFrame>

        <ChartFrame eyebrow="Bottlenecks" title="Average dwell time per stage (h)" filename="stage-dwell" footer={<SyntheticNote>Computed from released synthetic records. Long dwell may reflect waiting, not active work.</SyntheticNote>}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={m.dwell} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="name" {...axisProps} interval={0} tick={{ fill: "var(--ink-3)", fontSize: 9.5 }} />
              <YAxis {...axisProps} width={40} />
              <Tooltip content={<ChartTooltip unit=" h" />} cursor={{ fill: "var(--line)" }} />
              <Bar dataKey="hours" name="Avg. dwell" radius={[6, 6, 0, 0]} animationDuration={600}>
                {m.dwell.map((d) => (
                  <Cell key={d.stage} fill={d.hours === m.maxDwell ? "var(--accent)" : "var(--c7)"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>

        <ChartFrame eyebrow="Workload" title="Open requests per window" filename="window-workload">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={m.windowLoad} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="name" {...axisProps} />
              <YAxis {...axisProps} width={40} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--line)" }} />
              <Bar dataKey="open" name="Open requests" fill="var(--c2)" radius={[6, 6, 0, 0]} animationDuration={600} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>

        <ChartFrame eyebrow="Cashier" title="Verified collections per day (₱ hundreds)" filename="payment-summary">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={m.trend} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="day" {...axisProps} tickFormatter={(d) => fmtDate(d + "T00:00:00", "d")} />
              <YAxis {...axisProps} width={40} />
              <Tooltip content={<ChartTooltip labelFormatter={(d: string) => fmtDate(d + "T00:00:00", "MMM d")} />} cursor={{ fill: "var(--line)" }} />
              <Bar dataKey="payments" name="₱ ×100 (simulated)" fill="var(--c3)" radius={[4, 4, 0, 0]} animationDuration={600} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>

        <Panel className="flex flex-col">
          <PanelHeader eyebrow="Attention" title="Overdue & exceptions" />
          <ul className="scroll-thin mt-2 max-h-[270px] flex-1 overflow-y-auto px-2 pb-3">
            {[...m.overdue, ...m.active.filter((r) => r.exception && r.exception !== "cancelled" && !m.overdue.includes(r))].slice(0, 12).map((r) => (
              <li key={r.id}>
                <button onClick={() => openRequest(r.id)} className="focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-line">
                  {r.exception ? <Hourglass size={14} className="text-amber" /> : <Clock3 size={14} className="text-rose" />}
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-[12px]">{r.id}</span>
                    <span className="block truncate text-[11.5px] text-ink-3">
                      {DOC_TYPES[r.docType].short} · due {fmtDate(r.expectedRelease + "T00:00:00", "MMM d")}
                    </span>
                  </span>
                  {r.exception ? <Badge tone="warning">{r.exception.replace("_", " ")}</Badge> : <Badge tone="danger">Overdue</Badge>}
                </button>
              </li>
            ))}
            {m.overdue.length === 0 && m.active.every((r) => !r.exception) && (
              <li className="flex flex-col items-center py-10 text-center text-[12.5px] text-ink-3">
                <CalendarClock size={18} className="mb-2" /> Nothing overdue. Nice.
              </li>
            )}
          </ul>
        </Panel>
      </div>
      <SyntheticNote className="mt-4" />

      <Sheet open={!!drill} onOpenChange={(o) => !o && setDrill(null)} title={drill?.title ?? ""} description={`${drill?.rows.length ?? 0} supporting records`} width={760}>
        <ul className="divide-y divide-line px-3 py-2">
          {drill?.rows.slice(0, 200).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
              <button className="focus-ring min-w-0 flex-1 rounded text-left" onClick={() => { setDrill(null); openRequest(r.id); }}>
                <div className="font-mono text-[12.5px] text-ink">{r.id}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <DocChip req={r} />
                  <span className="text-[11.5px] text-ink-4">{r.studentId}</span>
                </div>
              </button>
              <StageBadge stage={r.stage} short />
              {!r.historical && <NextAction req={r} />}
            </li>
          ))}
          {drill?.rows.length === 0 && <li className="py-12 text-center text-[13px] text-ink-3">No records match this metric right now.</li>}
        </ul>
      </Sheet>
    </div>
  );
}
