/**
 * Resource-constrained discrete-event simulation (DES) used by the
 * Process Improvement Lab. Each synthetic request is an entity that walks a
 * sequence of steps; steps that need staff or printers wait in a queue for a
 * free unit of the corresponding resource pool. Nothing is pre-animated —
 * playback is derived from the event trace this engine produces.
 *
 * All parameters are hypothetical and configurable. Results illustrate
 * potential effects under stated assumptions; they are not measurements of
 * actual university operations.
 */

export type PoolId = "registrar" | "cashier" | "certifier" | "printer";

export interface SimParams {
  volume: number; // requests per day
  registrarStaff: number;
  cashierStaff: number;
  certifiers: number;
  workingHours: number;
  appointmentShare: number; // 0..1 share of requests with appointments (rest walk-in)
  automationShare: number; // 0..1 share eligible for automated preparation
  onlinePaymentShare: number; // 0..1 share paying online in proposed flow
  intakeTime: number; // min, registrar counter intake (current)
  walkTime: number; // min, student walking registrar <-> cashier (current)
  paymentTime: number; // min, cashier counter payment
  returnTime: number; // min, receipt submission back at registrar (current)
  manualPrepTime: number; // min per document, manual preparation
  autoHandleTime: number; // min staff handling per automated document
  printTime: number; // min per automated print job (printer time)
  printers: number;
  paymentVerifyTime: number; // min, integrated digital verification (proposed)
  verifyTime: number; // min, quality verification
  certifyTime: number; // min, certification / signing / dry seal
  releaseTime: number; // min, releasing (current)
  claimTime: number; // min, QR-based scheduled claiming (proposed)
  seed: number;
}

export interface StepDef {
  key: string;
  label: string;
  pool: PoolId | null;
  duration: number; // mean minutes
  inPerson: boolean; // student physically present
  manual: boolean; // counts as manual staff step
  delay?: boolean; // pure delay (walking), no resource
}

export interface Segment {
  step: number;
  enq: number;
  start: number;
  end: number;
}

export interface EntityTrace {
  id: number;
  arrival: number;
  walkIn: boolean;
  automated: boolean;
  steps: StepDef[];
  segments: Segment[];
  done: number;
}

export interface SimResult {
  traces: EntityTrace[];
  horizon: number; // working minutes
  makespan: number;
  pools: Record<PoolId, { capacity: number; busy: number; utilization: number; maxQueue: number; avgQueue: number }>;
  queueTimeline: { t: number; registrar: number; cashier: number; certifier: number; printer: number }[];
  staffHours: number;
  staffHoursByPool: Record<PoolId, number>;
  completedInHours: number;
  backlog: number;
  avgTurnaround: number;
  p90Turnaround: number;
  avgInPerson: number;
  physicalTransactions: number;
  manualSteps: number;
  bottleneck: PoolId;
  stepLabels: string[];
}

export const DEFAULT_PARAMS: SimParams = {
  volume: 60,
  registrarStaff: 4,
  cashierStaff: 2,
  certifiers: 1,
  workingHours: 8,
  appointmentShare: 0.7,
  automationShare: 0.55,
  onlinePaymentShare: 0.8,
  intakeTime: 5,
  walkTime: 6,
  paymentTime: 4,
  returnTime: 3,
  manualPrepTime: 12,
  autoHandleTime: 2,
  printTime: 1.5,
  printers: 1,
  paymentVerifyTime: 1,
  verifyTime: 4,
  certifyTime: 2,
  releaseTime: 4,
  claimTime: 2,
  seed: 42,
};

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Triangular(0.7m, m, 1.5m) service time — right-skewed like real handling times. */
function serviceTime(mean: number, r: () => number) {
  if (mean <= 0) return 0;
  const a = 0.7 * mean,
    c = mean,
    b = 1.5 * mean;
  const u = r();
  const f = (c - a) / (b - a);
  return u < f ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c));
}

export function currentSteps(p: SimParams): StepDef[] {
  return [
    { key: "intake", label: "Registrar intake", pool: "registrar", duration: p.intakeTime, inPerson: true, manual: true },
    { key: "walk1", label: "Walk to cashier", pool: null, duration: p.walkTime, inPerson: true, manual: false, delay: true },
    { key: "pay", label: "Cashier payment", pool: "cashier", duration: p.paymentTime, inPerson: true, manual: true },
    { key: "walk2", label: "Return to registrar", pool: null, duration: p.walkTime, inPerson: true, manual: false, delay: true },
    { key: "receipt", label: "Receipt submission", pool: "registrar", duration: p.returnTime, inPerson: true, manual: true },
    { key: "prep", label: "Manual preparation", pool: "registrar", duration: p.manualPrepTime, inPerson: false, manual: true },
    { key: "verify", label: "Quality verification", pool: "registrar", duration: p.verifyTime, inPerson: false, manual: true },
    { key: "certify", label: "Certification", pool: "certifier", duration: p.certifyTime, inPerson: false, manual: true },
    { key: "release", label: "Releasing", pool: "registrar", duration: p.releaseTime, inPerson: true, manual: true },
  ];
}

export function proposedSteps(p: SimParams, automated: boolean, payOnline: boolean): StepDef[] {
  const steps: StepDef[] = [
    { key: "request", label: "Online request", pool: null, duration: 0, inPerson: false, manual: false },
  ];
  if (payOnline) steps.push({ key: "pay", label: "Online payment", pool: null, duration: 0, inPerson: false, manual: false });
  else steps.push({ key: "pay", label: "Cashier payment", pool: "cashier", duration: p.paymentTime, inPerson: true, manual: true });
  steps.push({ key: "payverify", label: "Integrated verification", pool: "cashier", duration: p.paymentVerifyTime, inPerson: false, manual: true });
  if (automated) {
    steps.push({ key: "queue", label: "Auto-prep handling", pool: "registrar", duration: p.autoHandleTime, inPerson: false, manual: false });
    steps.push({ key: "print", label: "Automated printing", pool: "printer", duration: p.printTime, inPerson: false, manual: false });
  } else {
    steps.push({ key: "prep", label: "Manual preparation", pool: "registrar", duration: p.manualPrepTime, inPerson: false, manual: true });
  }
  steps.push({ key: "verify", label: "Quality verification", pool: "registrar", duration: p.verifyTime, inPerson: false, manual: true });
  steps.push({ key: "certify", label: "Certification", pool: "certifier", duration: p.certifyTime, inPerson: false, manual: true });
  steps.push({ key: "notify", label: "Pickup notification", pool: null, duration: 0, inPerson: false, manual: false });
  steps.push({ key: "claim", label: "Scheduled claiming", pool: "registrar", duration: p.claimTime, inPerson: true, manual: true });
  return steps;
}

interface Ev {
  t: number;
  seq: number;
  kind: "arrive" | "finish";
  e: number;
}

/** Arrivals: appointments cluster at session openings (AM / PM), walk-ins are uniform. */
function arrivals(p: SimParams, r: () => number) {
  const H = p.workingHours * 60;
  const out: { t: number; walkIn: boolean }[] = [];
  const pmStart = Math.min(H * 0.5 + 60, H - 60);
  for (let i = 0; i < p.volume; i++) {
    const walkIn = r() >= p.appointmentShare;
    let t: number;
    if (walkIn) t = r() * Math.max(H - 60, 30);
    else {
      const pm = r() < 0.45;
      const base = pm ? pmStart : 0;
      t = base + r() * Math.min(120, H / 3);
    }
    out.push({ t, walkIn });
  }
  return out.sort((a, b) => a.t - b.t);
}

export function simulate(kind: "current" | "proposed", p: SimParams): SimResult {
  const r = mulberry32(p.seed + (kind === "current" ? 0 : 1009));
  // Same arrival stream for both scenarios (common random numbers).
  const arr = arrivals(p, mulberry32(p.seed));
  const shareR = mulberry32(p.seed + 7);
  const H = p.workingHours * 60;

  const capacity: Record<PoolId, number> = {
    registrar: Math.max(1, p.registrarStaff),
    cashier: Math.max(1, p.cashierStaff),
    certifier: Math.max(1, p.certifiers),
    printer: Math.max(1, p.printers),
  };
  const busyNow: Record<PoolId, number> = { registrar: 0, cashier: 0, certifier: 0, printer: 0 };
  const busyTime: Record<PoolId, number> = { registrar: 0, cashier: 0, certifier: 0, printer: 0 };
  const queues: Record<PoolId, { e: number; pri: number; t: number; seq: number }[]> = {
    registrar: [],
    cashier: [],
    certifier: [],
    printer: [],
  };
  const maxQ: Record<PoolId, number> = { registrar: 0, cashier: 0, certifier: 0, printer: 0 };
  const qArea: Record<PoolId, number> = { registrar: 0, cashier: 0, certifier: 0, printer: 0 };
  let lastT = 0;

  const traces: EntityTrace[] = arr.map((a, id) => {
    const automated = shareR() < p.automationShare;
    const payOnline = shareR() < p.onlinePaymentShare;
    return {
      id,
      arrival: a.t,
      walkIn: a.walkIn,
      automated: kind === "proposed" && automated,
      steps: kind === "current" ? currentSteps(p) : proposedSteps(p, automated, payOnline),
      segments: [],
      done: NaN,
    };
  });

  const events: Ev[] = [];
  let seq = 0;
  const push = (t: number, kind: Ev["kind"], e: number) => {
    events.push({ t, seq: seq++, kind, e });
  };
  const pop = () => {
    let bi = 0;
    for (let i = 1; i < events.length; i++) {
      if (events[i].t < events[bi].t || (events[i].t === events[bi].t && events[i].seq < events[bi].seq)) bi = i;
    }
    return events.splice(bi, 1)[0];
  };

  const stepIdx = new Array(traces.length).fill(-1);
  const timeline: SimResult["queueTimeline"] = [];
  let nextSample = 0;

  const accumulate = (t: number) => {
    const dt = t - lastT;
    if (dt > 0) {
      (Object.keys(queues) as PoolId[]).forEach((k) => {
        qArea[k] += queues[k].length * Math.min(dt, Math.max(0, H - lastT));
      });
    }
    while (nextSample <= t) {
      timeline.push({
        t: nextSample,
        registrar: queues.registrar.length,
        cashier: queues.cashier.length,
        certifier: queues.certifier.length,
        printer: queues.printer.length,
      });
      nextSample += 5;
    }
    lastT = t;
  };

  const startService = (pool: PoolId, e: number, t: number) => {
    const tr = traces[e];
    const st = tr.steps[stepIdx[e]];
    const d = serviceTime(st.duration, r);
    busyNow[pool]++;
    busyTime[pool] += d;
    const seg = tr.segments[tr.segments.length - 1];
    seg.start = t;
    seg.end = t + d;
    push(t + d, "finish", e);
  };

  const dispatch = (pool: PoolId, t: number) => {
    while (busyNow[pool] < capacity[pool] && queues[pool].length) {
      // in-person (student waiting at counter) first, then FIFO
      queues[pool].sort((a, b) => a.pri - b.pri || a.t - b.t || a.seq - b.seq);
      const job = queues[pool].shift()!;
      startService(pool, job.e, t);
    }
  };

  const advance = (e: number, t: number) => {
    const tr = traces[e];
    stepIdx[e]++;
    if (stepIdx[e] >= tr.steps.length) {
      tr.done = t;
      return;
    }
    const st = tr.steps[stepIdx[e]];
    tr.segments.push({ step: stepIdx[e], enq: t, start: t, end: t });
    if (!st.pool) {
      const d = st.delay ? serviceTime(st.duration, r) : st.duration;
      tr.segments[tr.segments.length - 1].end = t + d;
      if (d <= 0) advance(e, t);
      else push(t + d, "finish", e);
      return;
    }
    queues[st.pool].push({ e, pri: st.inPerson ? 0 : 1, t, seq: seq++ });
    maxQ[st.pool] = Math.max(maxQ[st.pool], queues[st.pool].length);
    dispatch(st.pool, t);
  };

  traces.forEach((tr) => push(tr.arrival, "arrive", tr.id));

  let guard = 0;
  while (events.length && guard++ < 200000) {
    const ev = pop();
    accumulate(ev.t);
    if (ev.kind === "arrive") advance(ev.e, ev.t);
    else {
      const tr = traces[ev.e];
      const st = tr.steps[stepIdx[ev.e]];
      if (st.pool) {
        busyNow[st.pool]--;
        advance(ev.e, ev.t);
        dispatch(st.pool, ev.t);
      } else advance(ev.e, ev.t);
    }
  }

  const makespan = Math.max(H, ...traces.map((t) => t.done).filter(Number.isFinite));
  accumulate(makespan);

  const pools = {} as SimResult["pools"];
  (Object.keys(capacity) as PoolId[]).forEach((k) => {
    pools[k] = {
      capacity: capacity[k],
      busy: busyTime[k],
      utilization: busyTime[k] / (capacity[k] * H),
      maxQueue: maxQ[k],
      avgQueue: qArea[k] / H,
    };
  });
  const staffPools: PoolId[] = ["registrar", "cashier", "certifier"];
  const staffHoursByPool = {
    registrar: busyTime.registrar / 60,
    cashier: busyTime.cashier / 60,
    certifier: busyTime.certifier / 60,
    printer: busyTime.printer / 60,
  };
  const tat = traces.map((t) => t.done - t.arrival).sort((a, b) => a - b);
  const inPerson = traces.map((tr) =>
    tr.segments.reduce((a, s) => a + (tr.steps[s.step].inPerson && tr.steps[s.step].key !== "release" && tr.steps[s.step].key !== "claim" ? s.end - s.enq : 0), 0),
  );
  const bottleneck = (Object.keys(pools) as PoolId[]).reduce((a, b) => (pools[b].utilization > pools[a].utilization ? b : a));

  return {
    traces,
    horizon: H,
    makespan,
    pools,
    queueTimeline: timeline,
    staffHours: staffPools.reduce((a, k) => a + staffHoursByPool[k], 0),
    staffHoursByPool,
    completedInHours: traces.filter((t) => t.done <= H).length,
    backlog: traces.filter((t) => t.done > H).length,
    avgTurnaround: tat.reduce((a, b) => a + b, 0) / Math.max(1, tat.length),
    p90Turnaround: tat[Math.floor(0.9 * (tat.length - 1))] ?? 0,
    avgInPerson: inPerson.reduce((a, b) => a + b, 0) / Math.max(1, inPerson.length),
    physicalTransactions: traces.reduce((a, tr) => a + tr.steps.filter((s) => s.inPerson && s.pool).length, 0),
    manualSteps: traces.reduce((a, tr) => a + tr.steps.filter((s) => s.manual).length, 0),
    bottleneck,
    stepLabels: Array.from(new Set(traces.flatMap((t) => t.steps.map((s) => s.label)))),
  };
}

/** Where is an entity at time t? Used for playback rendering. */
export function entityState(tr: EntityTrace, t: number):
  | { phase: "pending" }
  | { phase: "done" }
  | { phase: "queue" | "service" | "delay"; step: StepDef; stepIdx: number } {
  if (t < tr.arrival) return { phase: "pending" };
  if (Number.isFinite(tr.done) && t >= tr.done) return { phase: "done" };
  for (let i = tr.segments.length - 1; i >= 0; i--) {
    const s = tr.segments[i];
    if (t >= s.enq) {
      const step = tr.steps[s.step];
      if (!step.pool) return { phase: "delay", step, stepIdx: s.step };
      return { phase: t < s.start ? "queue" : "service", step, stepIdx: s.step };
    }
  }
  return { phase: "pending" };
}

export const SCENARIOS: { id: string; label: string; note: string; params: Partial<SimParams> }[] = [
  { id: "normal", label: "Normal operating day", note: "Baseline synthetic day.", params: { volume: 60, appointmentShare: 0.7 } },
  { id: "scholarship", label: "Scholarship period", note: "CTC/COE-heavy demand — high automation share.", params: { volume: 110, automationShare: 0.75, appointmentShare: 0.6 } },
  { id: "enrollment", label: "Enrollment period", note: "COR-heavy demand with concurrent enrollment tasks.", params: { volume: 140, automationShare: 0.7, appointmentShare: 0.5, registrarStaff: 3 } },
  { id: "graduation", label: "Graduation period", note: "TOR / diploma heavy — mostly manual documents.", params: { volume: 90, automationShare: 0.25, manualPrepTime: 18, appointmentShare: 0.8 } },
  { id: "peak", label: "High-volume period", note: "Stress test near capacity.", params: { volume: 180, appointmentShare: 0.45, automationShare: 0.6 } },
];
