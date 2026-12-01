"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Footprints, UserX, XCircle, CalendarClock, CheckCircle2 } from "lucide-react";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import type { Appointment, Session } from "@/lib/types";
import { isoDay } from "@/lib/seed";
import { cn, fmtDate } from "@/lib/utils";
import { PageHeader, useCan } from "../shared";
import { Badge, Button, Input, Panel, PanelHeader, Segmented, Slider, SyntheticNote, Stat } from "../ui/primitives";
import { ChartFrame, ChartTooltip, axisProps, gridProps } from "../charts";

export function Appointments() {
  const appts = useStore((s) => s.appointments);
  const capacity = useStore((s) => s.capacity);
  const windows = useStore((s) => s.windows);
  const setCapacity = useStore((s) => s.setCapacity);
  const update = useStore((s) => s.updateAppointment);
  const addWalkin = useStore((s) => s.addWalkin);
  const canConfigure = useCan("appointments.configure");
  const canOperate = useCan("request.advance") || canConfigure;
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [day, setDay] = useState(isoDay(new Date()));
  const [session, setSession] = useState<Session>("AM");
  const [resched, setResched] = useState<{ id: string; date: string } | null>(null);
  const dailyCap = capacity.amCapacity + capacity.pmCapacity;

  const byDay = useMemo(() => {
    const m = new Map<string, { am: number; pm: number; walkin: number; noShow: number; cancelled: number; total: number }>();
    for (const a of appts) {
      const e = m.get(a.date) ?? { am: 0, pm: 0, walkin: 0, noShow: 0, cancelled: 0, total: 0 };
      if (a.status === "cancelled") e.cancelled++;
      else {
        if (a.session === "AM") e.am++;
        else e.pm++;
        e.total++;
        if (a.kind === "walkin") e.walkin++;
        if (a.status === "no_show") e.noShow++;
      }
      m.set(a.date, e);
    }
    return m;
  }, [appts]);

  const days = eachDayOfInterval({ start: startOfWeek(month), end: endOfWeek(endOfMonth(month)) });
  const forward = useMemo(() => {
    const out: { day: string; am: number; pm: number; capacity: number; util: number }[] = [];
    const d = new Date();
    while (out.length < 12) {
      if (d.getDay() !== 0 && d.getDay() !== 6) {
        const k = isoDay(d);
        const e = byDay.get(k);
        out.push({ day: k, am: e?.am ?? 0, pm: e?.pm ?? 0, capacity: dailyCap, util: ((e?.total ?? 0) / dailyCap) * 100 });
      }
      d.setDate(d.getDate() + 1);
    }
    return out;
  }, [byDay, dailyCap]);

  const past = useMemo(() => appts.filter((a) => a.date < isoDay(new Date()) && a.status !== "cancelled"), [appts]);
  const noShowRate = past.length ? past.filter((a) => a.status === "no_show").length / past.length : 0;
  const walkinShare = past.length ? past.filter((a) => a.kind === "walkin").length / past.length : 0;
  const alerts = forward.filter((f) => f.util >= 90);
  const peak = [...forward].sort((a, b) => b.util - a.util)[0];
  const processingCap = windows.reduce((a, w) => a + w.dailyCapacity, 0);

  const dayAppts = appts.filter((a) => a.date === day && a.session === session).slice(0, 80);
  const dayStats = byDay.get(day);

  return (
    <div>
      <PageHeader
        eyebrow="Capacity · Appointments"
        title="Appointments &"
        italic="Capacity"
        description="Monitors session capacity for the existing appointment system rather than replacing it. Capacity limits and workload estimates are configurable assumptions."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Panel className="p-4"><Stat label="Daily slot capacity" value={dailyCap} sub={`AM ${capacity.amCapacity} · PM ${capacity.pmCapacity}`} /></Panel>
        <Panel className="p-4"><Stat label="Peak upcoming day" value={peak ? `${peak.util.toFixed(0)}%` : "—"} sub={peak ? fmtDate(peak.day + "T00:00:00", "EEE, MMM d") : ""} /></Panel>
        <Panel className="p-4"><Stat label="No-show rate" value={`${(noShowRate * 100).toFixed(1)}%`} sub={`${past.length} past appointments (synthetic)`} /></Panel>
        <Panel className="p-4"><Stat label="Walk-in share" value={`${(walkinShare * 100).toFixed(0)}%`} sub="of served transactions" /></Panel>
      </div>

      {alerts.length > 0 && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mb-4 flex items-start gap-3 rounded-2xl border border-[color-mix(in_oklab,var(--amber)_30%,transparent)] bg-amber-soft px-4 py-3 text-[12.5px] text-amber">
          <AlertTriangle size={16} className="mt-px shrink-0" />
          <span>
            <b>Capacity alert:</b> {alerts.length} upcoming day(s) at ≥ 90% utilization —{" "}
            {alerts.slice(0, 4).map((a) => fmtDate(a.day + "T00:00:00", "MMM d")).join(", ")}. Consider opening additional slots or redistributing to lighter days.
          </span>
        </motion.div>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Panel className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarDays size={16} className="text-ink-3" />
              <h2 className="text-[15px] font-semibold">{format(month, "MMMM yyyy")}</h2>
            </div>
            <div className="flex gap-1">
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={16} /></Button>
              <Button variant="ghost" size="sm" onClick={() => { setMonth(startOfMonth(new Date())); setDay(isoDay(new Date())); }}>Today</Button>
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight size={16} /></Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-medium uppercase tracking-wider text-ink-4">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const k = isoDay(d);
              const e = byDay.get(k);
              const util = (e?.total ?? 0) / dailyCap;
              const weekend = d.getDay() === 0 || d.getDay() === 6;
              const sel = k === day;
              return (
                <button
                  key={k}
                  disabled={weekend}
                  onClick={() => setDay(k)}
                  className={cn(
                    "focus-ring relative flex aspect-square min-h-[52px] flex-col rounded-xl border p-1.5 text-left transition-all disabled:opacity-30 sm:aspect-[1.15]",
                    sel ? "border-ink bg-glass-solid" : "border-line hover:border-line-strong",
                    !isSameMonth(d, month) && "opacity-40",
                  )}
                  aria-label={`${format(d, "MMMM d")}: ${e?.total ?? 0} of ${dailyCap}`}
                  aria-pressed={sel}
                >
                  <span className={cn("tnum text-[12px] font-medium", k === isoDay(new Date()) && "text-accent")}>{d.getDate()}</span>
                  {!weekend && e && (
                    <>
                      <span className="tnum mt-auto text-[10px] text-ink-3">{e.total}/{dailyCap}</span>
                      <span className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-line">
                        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, util * 100)}%`, background: util >= 0.9 ? "var(--rose)" : util >= 0.75 ? "var(--amber)" : "var(--sage)" }} />
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel className="flex flex-col p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="eyebrow">Day detail</div>
              <h2 className="text-[15px] font-semibold">{fmtDate(day + "T00:00:00", "EEEE, MMMM d")}</h2>
            </div>
            <Segmented layoutId="sess" size="sm" value={session} onChange={setSession} options={[{ value: "AM", label: `AM · ${dayStats?.am ?? 0}/${capacity.amCapacity}` }, { value: "PM", label: `PM · ${dayStats?.pm ?? 0}/${capacity.pmCapacity}` }]} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-[11.5px]">
            <Badge tone="info"><Footprints size={11} /> {dayStats?.walkin ?? 0} walk-in</Badge>
            <Badge tone="danger"><UserX size={11} /> {dayStats?.noShow ?? 0} no-show</Badge>
            <Badge><XCircle size={11} /> {dayStats?.cancelled ?? 0} cancelled</Badge>
            {canOperate && (
              <Button size="sm" variant="outline" className="ml-auto" onClick={() => { addWalkin(day, session); toast.success("Walk-in transaction recorded"); }}>
                <Footprints size={13} /> Record walk-in
              </Button>
            )}
          </div>
          <ul className="scroll-thin mt-3 max-h-[360px] flex-1 space-y-1 overflow-y-auto">
            {dayAppts.map((a) => (
              <ApptRow key={a.id} a={a} canOperate={canOperate} onUpdate={update} onResched={() => setResched({ id: a.id, date: a.date })} />
            ))}
            {dayAppts.length === 0 && <li className="py-8 text-center text-[12.5px] text-ink-3">No appointments in this session.</li>}
          </ul>
          {resched && (
            <div className="mt-3 flex items-end gap-2 rounded-xl border border-line p-3">
              <div className="flex-1">
                <div className="mb-1 text-[11.5px] text-ink-3">Reschedule {resched.id} to</div>
                <Input type="date" value={resched.date} onChange={(e) => setResched({ ...resched, date: e.target.value })} />
              </div>
              <Button size="sm" variant="primary" onClick={() => { update(resched.id, "rescheduled", resched.date, session); toast.success("Appointment rescheduled"); setResched(null); }}>Save</Button>
              <Button size="sm" variant="ghost" onClick={() => setResched(null)}>Cancel</Button>
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <ChartFrame eyebrow="Next 12 business days" title="Booked sessions vs. configured capacity" filename="appointment-utilization">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={forward} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="day" {...axisProps} tickFormatter={(d) => fmtDate(d + "T00:00:00", "MMM d")} />
              <YAxis {...axisProps} width={40} />
              <Tooltip content={<ChartTooltip labelFormatter={(d: string) => fmtDate(d + "T00:00:00", "EEE, MMM d")} />} cursor={{ fill: "var(--line)" }} />
              <Bar dataKey="am" name="AM" stackId="a" fill="var(--c2)" />
              <Bar dataKey="pm" name="PM" stackId="a" fill="var(--c6)" radius={[6, 6, 0, 0]} />
              <Line dataKey="capacity" name="Capacity" stroke="var(--accent)" strokeDasharray="5 4" dot={false} strokeWidth={1.5} />
              <ReferenceLine y={dailyCap * 0.9} stroke="var(--amber)" strokeDasharray="2 4" />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartFrame>

        <Panel>
          <PanelHeader eyebrow="Configuration" title="Session capacity & allocation" />
          <div className="space-y-5 p-5">
            <Slider label="Morning (AM) slots" min={5} max={80} value={capacity.amCapacity} onChange={(v) => canConfigure && setCapacity({ amCapacity: v })} />
            <Slider label="Afternoon (PM) slots" min={5} max={80} value={capacity.pmCapacity} onChange={(v) => canConfigure && setCapacity({ pmCapacity: v })} />
            {!canConfigure && <p className="text-[11.5px] text-ink-4">Supervisor or admin role required to change capacity.</p>}
            <div className="glass-inset rounded-xl p-3 text-[12px] leading-relaxed text-ink-2">
              <div className="mb-1 flex items-center gap-1.5 font-medium text-ink"><CalendarClock size={13} /> Allocation check</div>
              Daily slots <b className="tnum">{dailyCap}</b> vs. configured window processing capacity <b className="tnum">{processingCap}</b> documents/day.{" "}
              {dailyCap > processingCap ? (
                <span className="text-rose">Slots exceed processing capacity — backlog likely.</span>
              ) : (
                <span className="text-sage"><CheckCircle2 size={12} className="inline" /> Slots are within processing capacity ({((dailyCap / processingCap) * 100).toFixed(0)}% loading).</span>
              )}
            </div>
          </div>
        </Panel>
      </div>
      <SyntheticNote className="mt-4" />
    </div>
  );
}

function ApptRow({ a, canOperate, onUpdate, onResched }: { a: Appointment; canOperate: boolean; onUpdate: (id: string, s: Appointment["status"]) => void; onResched: () => void }) {
  const openRequest = useStore((s) => s.openRequest);
  const tone = { booked: "info", served: "success", no_show: "danger", cancelled: "neutral", rescheduled: "warning" } as const;
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 hover:bg-line">
      <span className="text-[10.5px] uppercase tracking-wider text-ink-4">{a.kind === "walkin" ? "Walk-in" : "Appt"}</span>
      {a.requestId ? (
        <button className="focus-ring rounded font-mono text-[12px] hover:underline" onClick={() => openRequest(a.requestId!)}>{a.requestId}</button>
      ) : (
        <span className="font-mono text-[12px] text-ink-3">{a.id.slice(-10)}</span>
      )}
      <Badge tone={tone[a.status]}>{a.status.replace("_", "-")}</Badge>
      {canOperate && a.status === "booked" && (
        <span className="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => onUpdate(a.id, "served")}>Served</Button>
          <Button size="sm" variant="ghost" onClick={() => onUpdate(a.id, "no_show")}>No-show</Button>
          <Button size="sm" variant="ghost" onClick={onResched}>Reschedule</Button>
          <Button size="sm" variant="ghost" onClick={() => onUpdate(a.id, "cancelled")}>Cancel</Button>
        </span>
      )}
    </li>
  );
}
