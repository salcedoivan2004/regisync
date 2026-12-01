"use client";

import { Fragment, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronDown, Clock3, Briefcase, AlertTriangle, Sparkles } from "lucide-react";
import { DOC_TYPES, DOC_TYPE_IDS, STAGES, STAGE_SHORT } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import type { DocTypeId, WindowConfig } from "@/lib/types";
import { isoDay } from "@/lib/seed";
import { cn } from "@/lib/utils";
import { DocChip, PageHeader, StageBadge, useCan } from "../shared";
import { Badge, Button, Input, Panel, PanelHeader, Progress, Slider, Switch, SyntheticNote } from "../ui/primitives";
import { ChartFrame, ChartTooltip, axisProps, gridProps } from "../charts";

/** Configurable handling-time assumptions (minutes of staff time per document). */
const DEFAULT_HANDLING: Record<DocTypeId, number> = { CTC: 12, COR: 6, COE: 8, TOR: 35, COG: 20, DIP: 30, CERT: 15 };

export function Workload() {
  const requests = useStore((s) => s.requests);
  const windows = useStore((s) => s.windows);
  const updateWindow = useStore((s) => s.updateWindow);
  const openRequest = useStore((s) => s.openRequest);
  const canConfigure = useCan("workload.configure");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [handling, setHandling] = useState(DEFAULT_HANDLING);
  const [autoOn, setAutoOn] = useState(false);
  const [autoMinutes, setAutoMinutes] = useState(3);
  const [shiftHours, setShiftHours] = useState(8);
  const today = isoDay(new Date());

  const data = useMemo(() => {
    const cutoff = Date.now() - 30 * 86400000;
    const workdays = 22;
    return windows.map((w) => {
      const mine = requests.filter((r) => r.window === w.id);
      const open = mine.filter((r) => !r.historical && r.stage !== "released" && r.exception !== "cancelled");
      const recent = mine.filter((r) => new Date(r.requestedAt).getTime() > cutoff);
      const completed = recent.filter((r) => r.stage === "released");
      const overdue = open.filter((r) => r.expectedRelease < today);
      const perDay = recent.length / workdays;
      const mixMinutes = (auto: boolean) =>
        recent.reduce((a, r) => a + (auto && DOC_TYPES[r.docType].automationEligible && !r.legacyRecord ? autoMinutes : handling[r.docType]), 0) / workdays;
      const backOffice = w.backOffice.reduce((a, b) => a + b.hoursPerDay, 0);
      const util = (minutes: number) => (minutes / 60 + backOffice) / shiftHours;
      return {
        w, open, completed, overdue, perDay, backOffice,
        frontHours: mixMinutes(false) / 60,
        frontHoursAuto: mixMinutes(true) / 60,
        util: util(mixMinutes(false)),
        utilAuto: util(mixMinutes(true)),
        capUtil: perDay / w.dailyCapacity,
        stages: STAGES.map((s) => open.filter((r) => r.stage === s).length),
      };
    });
  }, [requests, windows, handling, autoOn, autoMinutes, shiftHours, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const maxCell = Math.max(1, ...data.flatMap((d) => d.stages));
  const chart = data.map((d) => ({
    name: `W${d.w.id}`,
    "Front-office (current)": +d.frontHours.toFixed(2),
    "Back-office": d.backOffice,
    ...(autoOn ? { "Front-office (with automation)": +d.frontHoursAuto.toFixed(2) } : {}),
  }));
  const totalNow = data.reduce((a, d) => a + d.frontHours, 0);
  const totalAuto = data.reduce((a, d) => a + d.frontHoursAuto, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Capacity · Windows 1–7"
        title="Workload"
        italic="Management"
        description="Front-office transactions are only part of each window's work. Back-office responsibilities — transcript preparation, graduation evaluation, masterlisting, record verification — are modeled explicitly. Staffing capacities and handling times are configurable assumptions."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {data.map((d, i) => {
          const u = autoOn ? d.utilAuto : d.util;
          return (
            <motion.div key={d.w.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Panel className={cn("p-4 transition-shadow", expanded === d.w.id && "ring-2 ring-[var(--ink)]")}>
                <button className="focus-ring w-full rounded-lg text-left" onClick={() => setExpanded(expanded === d.w.id ? null : d.w.id)} aria-expanded={expanded === d.w.id}>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[15px] font-semibold">{d.w.label}</div>
                      <div className="text-[11.5px] text-ink-3">{d.w.focus}</div>
                    </div>
                    <ChevronDown size={15} className={cn("text-ink-3 transition-transform", expanded === d.w.id && "rotate-180")} />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div><div className="tnum text-[18px] font-semibold">{d.open.length}</div><div className="text-[10.5px] text-ink-4">Open</div></div>
                    <div><div className="tnum text-[18px] font-semibold">{d.completed.length}</div><div className="text-[10.5px] text-ink-4">Done · 30d</div></div>
                    <div><div className={cn("tnum text-[18px] font-semibold", d.overdue.length && "text-rose")}>{d.overdue.length}</div><div className="text-[10.5px] text-ink-4">Overdue</div></div>
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] text-ink-3">
                      <span>Estimated staff utilization</span>
                      <span className={cn("tnum font-medium", u > 1 ? "text-rose" : u > 0.85 ? "text-amber" : "text-ink")}>{(u * 100).toFixed(0)}%</span>
                    </div>
                    <Progress value={u * 100} tone={u > 1 ? "rose" : u > 0.85 ? "amber" : "sage"} />
                  </div>
                  <div className="mt-2 truncate text-[11px] text-ink-4">{d.w.personnel}</div>
                </button>
              </Panel>
            </motion.div>
          );
        })}
        <Panel className="flex flex-col justify-between p-4">
          <div className="eyebrow">Total front-office staff-hours / day</div>
          <div>
            <div className="tnum text-[30px] font-semibold tracking-tight">{(autoOn ? totalAuto : totalNow).toFixed(1)} h</div>
            {autoOn && <div className="text-[12px] text-sage">−{(totalNow - totalAuto).toFixed(1)} h/day potential (hypothetical)</div>}
          </div>
          <div className="text-[11px] text-ink-4">Based on 30-day synthetic demand ÷ 22 workdays.</div>
        </Panel>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <WindowDetail key={expanded} d={data.find((x) => x.w.id === expanded)!} canConfigure={canConfigure} onUpdate={updateWindow} onOpen={openRequest} />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <ChartFrame eyebrow="Distribution" title="Daily staff-hours by window" filename="workload-distribution" footer={<SyntheticNote>Front-office hours = mean daily requests × assumed handling minutes. Back-office hours are configured per window.</SyntheticNote>}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="name" {...axisProps} />
              <YAxis {...axisProps} width={40} unit="h" />
              <Tooltip content={<ChartTooltip unit=" h" />} cursor={{ fill: "var(--line)" }} />
              <Legend wrapperStyle={{ fontSize: 11.5, color: "var(--ink-3)" }} />
              <Bar dataKey="Back-office" stackId="b" fill="var(--c7)" />
              <Bar dataKey="Front-office (current)" stackId="b" fill="var(--c1)" radius={autoOn ? 0 : [6, 6, 0, 0]} />
              {autoOn && <Bar dataKey="Front-office (with automation)" fill="var(--c3)" radius={[6, 6, 0, 0]} />}
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>

        <Panel>
          <PanelHeader eyebrow="What-if" title="Allocation assumptions" action={<Sparkles size={15} className="text-ink-3" />} />
          <div className="space-y-4 p-5">
            <label className="flex items-center justify-between gap-3 text-[12.5px]">
              Apply proposed automation to eligible documents
              <Switch checked={autoOn} onCheckedChange={setAutoOn} label="Apply automation" />
            </label>
            {autoOn && <Slider label="Staff minutes per automated document" min={1} max={10} step={0.5} value={autoMinutes} onChange={setAutoMinutes} format={(v) => `${v} min`} />}
            <Slider label="Shift length" min={6} max={10} step={0.5} value={shiftHours} onChange={setShiftHours} format={(v) => `${v} h`} />
            <div>
              <div className="mb-2 text-[12px] text-ink-2">Manual handling time per document (min)</div>
              <div className="grid grid-cols-2 gap-2">
                {DOC_TYPE_IDS.map((id) => (
                  <label key={id} className="flex items-center gap-2 text-[12px]">
                    <span className="w-14 font-mono text-[11px] text-ink-3">{id}</span>
                    <Input type="number" min={1} max={120} value={handling[id]} onChange={(e) => setHandling({ ...handling, [id]: Math.max(1, Number(e.target.value) || 1) })} className="h-8" aria-label={`${DOC_TYPES[id].name} handling minutes`} />
                  </label>
                ))}
              </div>
            </div>
            <Button size="sm" variant="ghost" onClick={() => { setHandling(DEFAULT_HANDLING); setAutoOn(false); setShiftHours(8); }}>Reset assumptions</Button>
          </div>
        </Panel>
      </div>

      <Panel className="mt-4 overflow-hidden">
        <PanelHeader eyebrow="Heatmap" title="Open requests by window × stage" />
        <div className="scroll-thin overflow-x-auto p-5">
          <div className="grid min-w-[640px] gap-1" style={{ gridTemplateColumns: `72px repeat(${STAGES.length}, minmax(0,1fr))` }}>
            <div />
            {STAGES.map((s) => <div key={s} className="pb-1 text-center text-[10.5px] text-ink-4">{STAGE_SHORT[s]}</div>)}
            {data.map((d) => (
              <Fragment key={d.w.id}>
                <div className="flex items-center text-[12px] font-medium">{d.w.label}</div>
                {d.stages.map((v, i) => (
                  <motion.div
                    key={i}
                    layout
                    className="tnum grid h-10 place-items-center rounded-lg text-[12px] font-medium"
                    style={{ background: v ? `color-mix(in oklab, var(--accent) ${Math.round((v / maxCell) * 70) + 8}%, transparent)` : "var(--line)", color: v / maxCell > 0.55 ? "var(--accent-ink)" : "var(--ink-2)" }}
                    title={`${d.w.label} · ${STAGE_SHORT[STAGES[i]]}: ${v}`}
                  >
                    {v || ""}
                  </motion.div>
                ))}
              </Fragment>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}

function WindowDetail({ d, canConfigure, onUpdate, onOpen }: { d: { w: WindowConfig; open: ReturnType<typeof useStore.getState>["requests"]; overdue: unknown[]; perDay: number; capUtil: number; backOffice: number }; canConfigure: boolean; onUpdate: (id: number, p: Partial<WindowConfig>) => void; onOpen: (id: string) => void }) {
  const [task, setTask] = useState("");
  const [hrs, setHrs] = useState(1);
  return (
    <Panel strong className="mt-4 grid gap-5 p-5 lg:grid-cols-[1.3fr_1fr]">
      <div>
        <div className="eyebrow mb-2">{d.w.label} · assigned open requests</div>
        <ul className="scroll-thin max-h-[300px] space-y-1 overflow-y-auto">
          {d.open.map((r) => (
            <li key={r.id}>
              <button className="focus-ring flex w-full flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-line" onClick={() => onOpen(r.id)}>
                <span className="font-mono text-[12px]">{r.id}</span>
                <DocChip req={r} />
                <span className="ml-auto"><StageBadge stage={r.stage} short /></span>
                {r.expectedRelease < isoDay(new Date()) && <Badge tone="danger"><Clock3 size={11} /> Overdue</Badge>}
              </button>
            </li>
          ))}
          {d.open.length === 0 && <li className="py-6 text-center text-[12.5px] text-ink-3">No open requests.</li>}
        </ul>
      </div>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-[12px]">
          <div className="glass-inset rounded-xl p-3"><div className="text-ink-4">Avg. incoming / day</div><div className="tnum text-[18px] font-semibold">{d.perDay.toFixed(1)}</div></div>
          <div className="glass-inset rounded-xl p-3"><div className="text-ink-4">vs. daily capacity</div><div className={cn("tnum text-[18px] font-semibold", d.capUtil > 1 && "text-rose")}>{(d.capUtil * 100).toFixed(0)}%</div></div>
        </div>
        <Slider label="Daily document capacity (assumption)" min={5} max={120} value={d.w.dailyCapacity} onChange={(v) => canConfigure && onUpdate(d.w.id, { dailyCapacity: v })} />
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[12px] text-ink-2"><Briefcase size={13} /> Back-office responsibilities ({d.backOffice.toFixed(1)} h/day)</div>
          <ul className="space-y-1">
            {d.w.backOffice.map((b, i) => (
              <li key={i} className="flex items-center gap-2 rounded-lg bg-line px-3 py-1.5 text-[12px]">
                <span className="flex-1">{b.task}</span>
                <span className="tnum text-ink-3">{b.hoursPerDay} h</span>
                {canConfigure && <button className="text-ink-4 hover:text-rose" aria-label={`Remove ${b.task}`} onClick={() => onUpdate(d.w.id, { backOffice: d.w.backOffice.filter((_, k) => k !== i) })}>×</button>}
              </li>
            ))}
          </ul>
          {canConfigure && (
            <div className="mt-2 flex gap-2">
              <Input placeholder="e.g. Graduation evaluation" value={task} onChange={(e) => setTask(e.target.value)} />
              <Input type="number" step={0.5} min={0.5} max={8} value={hrs} onChange={(e) => setHrs(Number(e.target.value))} className="w-20" aria-label="Hours per day" />
              <Button size="md" variant="outline" disabled={!task.trim()} onClick={() => { onUpdate(d.w.id, { backOffice: [...d.w.backOffice, { task: task.trim(), hoursPerDay: hrs }] }); setTask(""); }}>Add</Button>
            </div>
          )}
          {!canConfigure && <p className="mt-2 flex items-center gap-1 text-[11px] text-ink-4"><AlertTriangle size={11} /> Supervisor role required to edit assumptions.</p>}
        </div>
      </div>
    </Panel>
  );
}
