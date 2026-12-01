"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ChevronDown, FlaskConical, Footprints, Gauge, Pause, Play, RotateCcw, Timer, Users, Workflow, Info } from "lucide-react";
import { DEFAULT_PARAMS, SCENARIOS, entityState, simulate, type PoolId, type SimParams, type SimResult } from "@/lib/simulation";
import { cn } from "@/lib/utils";
import { PageHeader } from "../shared";
import { Badge, Button, Panel, PanelHeader, Segmented, Slider, SyntheticNote } from "../ui/primitives";
import { ChartFrame, ChartTooltip, axisProps, gridProps } from "../charts";

const POOL_LABEL: Record<PoolId, string> = { registrar: "Registrar staff", cashier: "Cashier staff", certifier: "Certifying officer", printer: "Printer" };
const CURRENT_KEYS = ["intake", "walk1", "pay", "walk2", "receipt", "prep", "verify", "certify", "release"];
const PROPOSED_KEYS = ["request", "pay", "payverify", "queue", "print", "prep", "verify", "certify", "notify", "claim"];
const KEY_LABEL: Record<string, string> = {
  intake: "Registrar intake", walk1: "Walk to cashier", pay: "Payment", walk2: "Return to registrar", receipt: "Receipt submission", prep: "Manual preparation",
  verify: "Quality verification", certify: "Certification", release: "Releasing", request: "Online request", payverify: "Integrated verification",
  queue: "Auto-prep handling", print: "Automated printing", notify: "Pickup notification", claim: "Scheduled claiming",
};

const clock = (min: number) => {
  const t = 8 * 60 + Math.floor(min);
  const h = Math.floor(t / 60);
  const m = t % 60;
  const day = h >= 24 ? ` +${Math.floor(h / 24)}d` : "";
  return `${String(((h % 24) + 11) % 12 + 1).padStart(2, " ")}:${String(m).padStart(2, "0")} ${(h % 24) < 12 ? "AM" : "PM"}${day}`;
};

export function Lab() {
  const [params, setParams] = useState<SimParams>(DEFAULT_PARAMS);
  const [scenario, setScenario] = useState("normal");
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<"5" | "15" | "30" | "60">("15");
  const [showParams, setShowParams] = useState(true);

  const cur = useMemo(() => simulate("current", params), [params]);
  const pro = useMemo(() => simulate("proposed", params), [params]);
  const end = Math.max(cur.makespan, pro.makespan);

  // Playback loop — sim minutes advance per real second at the chosen speed.
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = (now: number) => {
      if (last.current !== null) {
        const dt = (now - last.current) / 1000;
        setT((x) => Math.min(end, x + dt * Number(speed)));
      }
      last.current = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      last.current = null;
    };
  }, [playing, speed, end]);

  useEffect(() => {
    if (playing && t >= end) setPlaying(false);
  }, [t, end, playing]);

  // Quantize time for rendering (~10 Hz feel) to keep token animation smooth.
  const tq = Math.round(t * 2) / 2;

  const applyScenario = (id: string) => {
    setScenario(id);
    const s = SCENARIOS.find((x) => x.id === id)!;
    setParams({ ...DEFAULT_PARAMS, ...s.params });
    setT(0);
    setPlaying(false);
  };
  const set = (k: keyof SimParams) => (v: number) => {
    setParams((p) => ({ ...p, [k]: v }));
    setT(0);
    setPlaying(false);
  };

  const saved = cur.staffHours - pro.staffHours;

  return (
    <div>
      <PageHeader
        eyebrow="Flagship · Comparative process simulation"
        title="Process Improvement"
        italic="Lab"
        description="A resource-constrained discrete-event simulation compares the current registrar → cashier → registrar process with the proposed integrated workflow under identical synthetic demand. Adjust assumptions and watch individual requests queue for staff, printers and signatories."
      />

      {/* Scenario presets */}
      <div className="scroll-thin mb-4 flex gap-2 overflow-x-auto pb-1">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            onClick={() => applyScenario(s.id)}
            className={cn("focus-ring glass min-w-[190px] shrink-0 rounded-2xl p-3.5 text-left transition-all", scenario === s.id ? "ring-2 ring-[var(--ink)]" : "hover:-translate-y-0.5")}
            aria-pressed={scenario === s.id}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold">{s.label}</span>
              <Badge tone="warning">Synthetic</Badge>
            </div>
            <div className="mt-1 text-[11.5px] text-ink-3">{s.note}</div>
            <div className="tnum mt-1.5 text-[11px] text-ink-4">{s.params.volume ?? DEFAULT_PARAMS.volume} requests/day</div>
          </button>
        ))}
      </div>

      {/* Parameters */}
      <Panel className="mb-4">
        <button className="focus-ring flex w-full items-center gap-2 rounded-2xl px-5 py-4 text-left" onClick={() => setShowParams(!showParams)} aria-expanded={showParams}>
          <FlaskConical size={16} className="text-ink-3" />
          <span className="text-[14px] font-semibold">Simulation parameters</span>
          <span className="text-[12px] text-ink-4">— all values are editable hypothetical assumptions</span>
          <ChevronDown size={16} className={cn("ml-auto text-ink-3 transition-transform", showParams && "rotate-180")} />
        </button>
        {showParams && (
          <div className="grid gap-x-8 gap-y-5 border-t border-line px-5 py-5 md:grid-cols-2 xl:grid-cols-4">
            <ParamGroup title="Demand">
              <Slider label="Daily transaction volume" min={10} max={220} step={5} value={params.volume} onChange={set("volume")} />
              <Slider label="Appointment demand share" min={0} max={1} step={0.05} value={params.appointmentShare} onChange={set("appointmentShare")} format={(v) => `${Math.round(v * 100)}%`} />
              <Slider label="Walk-in demand share" min={0} max={1} step={0.05} value={1 - params.appointmentShare} onChange={(v) => set("appointmentShare")(1 - v)} format={(v) => `${Math.round(v * 100)}%`} />
              <Slider label="Working hours" min={4} max={10} step={0.5} value={params.workingHours} onChange={set("workingHours")} format={(v) => `${v} h`} />
            </ParamGroup>
            <ParamGroup title="Resources">
              <Slider label="Registrar personnel" min={1} max={10} value={params.registrarStaff} onChange={set("registrarStaff")} />
              <Slider label="Cashier personnel" min={1} max={5} value={params.cashierStaff} onChange={set("cashierStaff")} />
              <Slider label="Certifying officers" min={1} max={3} value={params.certifiers} onChange={set("certifiers")} />
              <Slider label="Printing capacity (printers)" min={1} max={4} value={params.printers} onChange={set("printers")} />
            </ParamGroup>
            <ParamGroup title="Proposed workflow">
              <Slider label="Eligible for automation" min={0} max={1} step={0.05} value={params.automationShare} onChange={set("automationShare")} format={(v) => `${Math.round(v * 100)}%`} />
              <Slider label="Online payment adoption" min={0} max={1} step={0.05} value={params.onlinePaymentShare} onChange={set("onlinePaymentShare")} format={(v) => `${Math.round(v * 100)}%`} />
              <Slider label="Automated processing (staff min)" min={0.5} max={8} step={0.5} value={params.autoHandleTime} onChange={set("autoHandleTime")} format={(v) => `${v} min`} />
              <Slider label="Print time per job" min={0.5} max={6} step={0.5} value={params.printTime} onChange={set("printTime")} format={(v) => `${v} min`} />
            </ParamGroup>
            <ParamGroup title="Handling times (mean)">
              <Slider label="Manual processing time" min={3} max={40} value={params.manualPrepTime} onChange={set("manualPrepTime")} format={(v) => `${v} min`} />
              <Slider label="Payment handling time" min={1} max={12} step={0.5} value={params.paymentTime} onChange={set("paymentTime")} format={(v) => `${v} min`} />
              <Slider label="Verification time" min={1} max={15} step={0.5} value={params.verifyTime} onChange={set("verifyTime")} format={(v) => `${v} min`} />
              <Slider label="Certification time" min={0.5} max={10} step={0.5} value={params.certifyTime} onChange={set("certifyTime")} format={(v) => `${v} min`} />
            </ParamGroup>
          </div>
        )}
      </Panel>

      {/* Playback */}
      <Panel strong className="sticky top-[76px] z-30 mb-4 flex flex-wrap items-center gap-3 px-4 py-3">
        <Button variant={playing ? "outline" : "accent"} onClick={() => { if (t >= end) setT(0); setPlaying(!playing); }} aria-label={playing ? "Pause" : "Play"}>
          {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? "Pause" : t > 0 && t < end ? "Resume" : "Run simulation"}
        </Button>
        <Button variant="ghost" size="icon" onClick={() => { setT(0); setPlaying(false); }} aria-label="Reset playback"><RotateCcw size={15} /></Button>
        <div className="tnum min-w-[104px] font-mono text-[15px] font-semibold" aria-live="off">{clock(tq)}</div>
        <input
          type="range"
          min={0}
          max={end}
          step={1}
          value={t}
          onChange={(e) => { setT(Number(e.target.value)); setPlaying(false); }}
          className="h-1 min-w-[160px] flex-1 cursor-pointer accent-[var(--accent)]"
          aria-label="Simulation time"
        />
        <Segmented layoutId="lab-speed" size="sm" value={speed} onChange={setSpeed} options={[{ value: "5", label: "5×" }, { value: "15", label: "15×" }, { value: "30", label: "30×" }, { value: "60", label: "60×" }]} />
        <span className="hidden text-[11px] text-ink-4 lg:inline">sim-min / sec</span>
      </Panel>

      <LayoutGroup>
        <div className="grid gap-4 2xl:grid-cols-2">
          <Lane title="Current process" subtitle="Registrar → Cashier → Registrar" res={cur} keys={CURRENT_KEYS} t={tq} tone="var(--c4)" side="c" />
          <Lane title="Proposed integrated workflow" subtitle="Online payment · automated preparation · scheduled claiming" res={pro} keys={PROPOSED_KEYS} t={tq} tone="var(--c3)" side="p" />
        </div>
      </LayoutGroup>

      {/* Comparative results */}
      <h2 className="mb-3 mt-8 text-[20px] font-semibold tracking-[-0.02em]">
        Comparative <span className="display italic text-accent">results</span>
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Compare icon={Users} label="Cumulative staff-hours" unit="h" a={cur.staffHours} b={pro.staffHours} lowerBetter note={`${saved >= 0 ? "Potential saving" : "Increase"}: ${Math.abs(saved).toFixed(1)} h/day (${((saved / cur.staffHours) * 100).toFixed(0)}%)`} />
        <Compare icon={Gauge} label="Completed within working hours" unit="" a={cur.completedInHours} b={pro.completedInHours} digits={0} note={`Backlog: ${cur.backlog} → ${pro.backlog} requests`} />
        <Compare icon={Footprints} label="Physical counter transactions" unit="" a={cur.physicalTransactions} b={pro.physicalTransactions} lowerBetter digits={0} note={`${(cur.physicalTransactions / params.volume).toFixed(1)} → ${(pro.physicalTransactions / params.volume).toFixed(1)} visits per request`} />
        <Compare icon={Workflow} label="Manual process steps" unit="" a={cur.manualSteps} b={pro.manualSteps} lowerBetter digits={0} note={`${cur.manualSteps - pro.manualSteps} manual steps eliminated`} />
        <Compare icon={Timer} label="Mean turnaround (same-day flow)" unit="min" a={cur.avgTurnaround} b={pro.avgTurnaround} lowerBetter note={`P90: ${cur.p90Turnaround.toFixed(0)} → ${pro.p90Turnaround.toFixed(0)} min`} />
        <Compare icon={Users} label="Student in-office time (pre-release)" unit="min" a={cur.avgInPerson} b={pro.avgInPerson} lowerBetter note="Individual waiting — distinct from staff workload" />
        <Compare icon={Gauge} label="Estimated capacity" unit="/h" a={cur.completedInHours / params.workingHours} b={pro.completedInHours / params.workingHours} note="Requests completed per working hour" />
        <Panel className="p-4">
          <div className="eyebrow flex items-center gap-1.5"><AlertTriangle size={12} /> Bottleneck</div>
          <div className="mt-2 text-[12.5px]">
            <div className="flex justify-between"><span className="text-ink-3">Current</span><b>{POOL_LABEL[cur.bottleneck]}</b></div>
            <div className="mt-1 flex justify-between"><span className="text-ink-3">Proposed</span><b>{POOL_LABEL[pro.bottleneck]}</b></div>
          </div>
          <p className="mt-2 text-[11px] text-ink-4">Highest-utilization resource pool.</p>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <ChartFrame eyebrow="Queue accumulation" title="Requests waiting for registrar staff over the day" filename="queue-accumulation">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={mergeTimeline(cur, pro)} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="t" {...axisProps} tickFormatter={(v) => clock(v).trim()} minTickGap={40} />
              <YAxis {...axisProps} width={40} allowDecimals={false} />
              <Tooltip content={<ChartTooltip labelFormatter={(v: number) => clock(v)} />} />
              <Legend wrapperStyle={{ fontSize: 11.5 }} />
              <Area dataKey="current" name="Current" stroke="var(--c4)" fill="var(--c4)" fillOpacity={0.18} strokeWidth={2} type="stepAfter" />
              <Area dataKey="proposed" name="Proposed" stroke="var(--c3)" fill="var(--c3)" fillOpacity={0.18} strokeWidth={2} type="stepAfter" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartFrame>
        <Panel>
          <PanelHeader eyebrow="Resource utilization" title="Busy time ÷ available time" />
          <div className="space-y-4 p-5">
            {(["registrar", "cashier", "certifier", "printer"] as PoolId[]).map((k) => (
              <div key={k}>
                <div className="mb-1.5 flex justify-between text-[12px]">
                  <span className="text-ink-2">{POOL_LABEL[k]}</span>
                  <span className="tnum text-ink-3">{(cur.pools[k].utilization * 100).toFixed(0)}% → <b className="text-ink">{(pro.pools[k].utilization * 100).toFixed(0)}%</b></span>
                </div>
                <div className="space-y-1">
                  <UtilBar v={cur.pools[k].utilization} color="var(--c4)" />
                  <UtilBar v={pro.pools[k].utilization} color="var(--c3)" />
                </div>
              </div>
            ))}
            <p className="text-[11px] text-ink-4">Values above 100% indicate demand that exceeds staffed capacity within working hours (overtime or backlog).</p>
          </div>
        </Panel>
      </div>

      <Methodology params={params} />
    </div>
  );
}

function ParamGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="eyebrow">{title}</div>
      {children}
    </div>
  );
}

function UtilBar({ v, color }: { v: number; color: string }) {
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-line">
      <motion.div className="h-full rounded-full" style={{ background: v > 1 ? "var(--rose)" : color }} initial={false} animate={{ width: `${Math.min(100, v * 100)}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
    </div>
  );
}

function mergeTimeline(a: SimResult, b: SimResult) {
  const n = Math.max(a.queueTimeline.length, b.queueTimeline.length);
  return Array.from({ length: n }, (_, i) => ({ t: i * 5, current: a.queueTimeline[i]?.registrar ?? 0, proposed: b.queueTimeline[i]?.registrar ?? 0 }));
}

function Compare({ icon: Icon, label, unit, a, b, lowerBetter, note, digits = 1 }: { icon: React.ComponentType<{ size?: number }>; label: string; unit: string; a: number; b: number; lowerBetter?: boolean; note?: string; digits?: number }) {
  const better = lowerBetter ? b < a : b > a;
  const delta = a ? ((b - a) / a) * 100 : 0;
  return (
    <Panel className="p-4">
      <div className="eyebrow flex items-center gap-1.5"><Icon size={12} /> {label}</div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="tnum text-[13px] text-ink-3 line-through decoration-[var(--ink-4)]">{a.toFixed(digits)}</span>
        <span className="text-ink-4">→</span>
        <motion.span key={b.toFixed(digits)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="tnum text-[24px] font-semibold tracking-tight">
          {b.toFixed(digits)}
        </motion.span>
        <span className="text-[12px] text-ink-3">{unit}</span>
      </div>
      <div className={cn("tnum mt-1 text-[11.5px] font-medium", Math.abs(delta) < 0.5 ? "text-ink-3" : better ? "text-sage" : "text-rose")}>
        {delta > 0 ? "+" : ""}
        {delta.toFixed(0)}% {Math.abs(delta) >= 0.5 && (better ? "· potential improvement" : "· worse")}
      </div>
      {note && <div className="mt-1 text-[11px] text-ink-4">{note}</div>}
    </Panel>
  );
}

const MAX_DOTS = 28;

function Lane({ title, subtitle, res, keys, t, tone, side }: { title: string; subtitle: string; res: SimResult; keys: string[]; t: number; tone: string; side: string }) {
  const states = useMemo(() => res.traces.map((tr) => ({ id: tr.id, auto: tr.automated, s: entityState(tr, t) })), [res, t]);
  const boxes = keys
    .filter((k) => res.traces.some((tr) => tr.steps.some((s) => s.key === k)))
    .map((k) => {
      const here = states.filter((x) => (x.s.phase === "queue" || x.s.phase === "service" || x.s.phase === "delay") && "step" in x.s && x.s.step.key === k);
      const any = res.traces.find((tr) => tr.steps.some((s) => s.key === k))!;
      const step = any.steps.find((s) => s.key === k)!;
      return {
        key: k,
        label: k === "pay" && side === "p" ? "Payment (online / cashier)" : KEY_LABEL[k],
        pool: step.pool,
        inPerson: step.inPerson,
        queue: here.filter((x) => x.s.phase === "queue"),
        service: here.filter((x) => x.s.phase !== "queue"),
      };
    });
  const done = states.filter((x) => x.s.phase === "done").length;
  const arrived = states.filter((x) => x.s.phase !== "pending").length;
  const maxQueue = Math.max(...boxes.map((b) => b.queue.length));

  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: tone }} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold">{title}</h3>
          <div className="text-[11.5px] text-ink-3">{subtitle}</div>
        </div>
        <div className="tnum flex gap-4 text-center text-[11px] text-ink-3">
          <div><div className="text-[17px] font-semibold text-ink">{arrived}</div>arrived</div>
          <div><div className="text-[17px] font-semibold text-ink">{arrived - done}</div>in system</div>
          <div><div className="text-[17px] font-semibold text-sage">{done}</div>completed</div>
        </div>
      </div>
      <div className="scroll-thin flex gap-2 overflow-x-auto p-4">
        {boxes.map((b, i) => {
          const bottleneck = b.queue.length > 0 && b.queue.length === maxQueue && maxQueue >= 3;
          return (
            <div key={b.key} className="flex items-stretch gap-2">
              <div className={cn("flex w-[132px] shrink-0 flex-col rounded-xl border p-2.5 transition-colors", bottleneck ? "border-[var(--amber)] bg-amber-soft" : "border-line bg-glass-strong")}>
                <div className="flex items-start justify-between gap-1">
                  <span className="text-[11px] font-semibold leading-tight">{b.label}</span>
                  {bottleneck && <AlertTriangle size={12} className="shrink-0 text-amber" />}
                </div>
                <div className="mt-0.5 text-[9.5px] text-ink-4">{b.pool ? POOL_LABEL[b.pool as PoolId] : b.key === "walk1" || b.key === "walk2" ? "Student walking" : "No staff time"}{b.inPerson ? " · in person" : ""}</div>
                <div className="mt-2 text-[9.5px] uppercase tracking-wider text-ink-4">Queue {b.queue.length}</div>
                <div className="mt-1 flex min-h-[38px] flex-wrap content-start gap-[3px]">
                  {b.queue.slice(0, MAX_DOTS).map((x) => (
                    <motion.span key={x.id} layoutId={`${side}-${x.id}`} className="h-[7px] w-[7px] rounded-full bg-ink-4" transition={{ type: "spring", stiffness: 300, damping: 30 }} />
                  ))}
                  {b.queue.length > MAX_DOTS && <span className="text-[9px] text-ink-4">+{b.queue.length - MAX_DOTS}</span>}
                </div>
                <div className="mt-1.5 border-t border-line pt-1.5 text-[9.5px] uppercase tracking-wider text-ink-4">Active {b.service.length}</div>
                <div className="mt-1 flex min-h-[18px] flex-wrap gap-[3px]">
                  {b.service.slice(0, MAX_DOTS).map((x) => (
                    <motion.span key={x.id} layoutId={`${side}-${x.id}`} className="h-[7px] w-[7px] rounded-full" style={{ background: x.auto ? "var(--c2)" : tone }} transition={{ type: "spring", stiffness: 300, damping: 30 }} />
                  ))}
                </div>
              </div>
              {i < boxes.length - 1 && <div className="flex items-center text-ink-4" aria-hidden>›</div>}
            </div>
          );
        })}
        <div className="flex items-stretch gap-2">
          <div className="flex items-center text-ink-4" aria-hidden>›</div>
          <div className="flex w-[90px] shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--sage)] p-2 text-center">
            <span className="tnum text-[22px] font-semibold text-sage">{done}</span>
            <span className="text-[10px] text-ink-3">done</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-4 px-5 pb-4 text-[10.5px] text-ink-4">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ink-4" /> waiting</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: tone }} /> being served</span>
        {side === "p" && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--c2)]" /> automated request</span>}
      </div>
    </Panel>
  );
}

function Methodology({ params }: { params: SimParams }) {
  const [open, setOpen] = useState(false);
  return (
    <Panel className="mt-6">
      <button className="focus-ring flex w-full items-center gap-2 rounded-2xl px-5 py-4 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Info size={16} className="text-ink-3" />
        <span className="text-[14px] font-semibold">Assumptions, calculation methods & limitations</span>
        <ChevronDown size={16} className={cn("ml-auto text-ink-3 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="grid gap-6 border-t border-line px-5 py-5 text-[12.5px] leading-relaxed text-ink-2 lg:grid-cols-3">
          <div>
            <div className="eyebrow mb-2">Model</div>
            <ul className="list-disc space-y-1.5 pl-4">
              <li>Discrete-event simulation with FIFO resource pools (registrar, cashier, certifier, printer). A request waits whenever all units of the required pool are busy.</li>
              <li>Steps with the student physically present are served before back-office tasks in the shared registrar pool.</li>
              <li>Service times follow a triangular distribution (0.7m, m, 1.5m) around each mean m — right-skewed like real handling times.</li>
              <li>Both scenarios use the same arrival stream (common random numbers, seed {params.seed}) for a fair comparison.</li>
            </ul>
          </div>
          <div>
            <div className="eyebrow mb-2">Calculations</div>
            <ul className="list-disc space-y-1.5 pl-4">
              <li><b>Cumulative staff-hours</b> = Σ service time of all staff pools ÷ 60. This is total personnel workload, not any one student&apos;s wait.</li>
              <li><b>Turnaround</b> = completion − arrival per request (same-day flow model). <b>Student in-office time</b> counts only queue + service of in-person steps before release.</li>
              <li><b>Utilization</b> = busy time ÷ (units × working minutes). <b>Bottleneck</b> = pool with highest utilization.</li>
              <li><b>Physical transactions</b> = in-person counter steps; <b>manual steps</b> = staff-performed manual tasks.</li>
            </ul>
          </div>
          <div>
            <div className="eyebrow mb-2">Limitations</div>
            <ul className="list-disc space-y-1.5 pl-4">
              <li>Parameters are hypothetical, not time-study measurements; replace them with validated observations before drawing conclusions.</li>
              <li>Multi-day waits (signatory availability, legacy record retrieval) and back-office duties are simplified.</li>
              <li>Results show <i>potential</i> effects under stated assumptions. They do not claim improvements achieved in actual university operations.</li>
            </ul>
          </div>
        </div>
      )}
      <div className="px-5 pb-4"><SyntheticNote>Scenario presets and all simulation outputs are synthetic / hypothetical.</SyntheticNote></div>
    </Panel>
  );
}
