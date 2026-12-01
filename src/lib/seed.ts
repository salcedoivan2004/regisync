import { DOC_TYPES, DOC_TYPE_IDS, PROGRAMS, PURPOSES, feeBreakdown } from "./catalog";
import { mulberry32 } from "./simulation";
import type {
  Appointment,
  AuditEntry,
  CapacitySettings,
  DocRequest,
  DocTypeId,
  Feedback,
  FishboneState,
  IssueCategory,
  IssueRecord,
  Payment,
  PaymentMethod,
  PrintJob,
  Stage,
  WindowConfig,
} from "./types";
import { makeClaimToken } from "./workflow";

/**
 * Deterministic synthetic dataset generator. Every name, identifier, amount
 * and timestamp is fabricated for demonstration and carries no relationship
 * to real students, personnel or university records.
 */

export interface DemoData {
  requests: DocRequest[];
  payments: Payment[];
  printJobs: PrintJob[];
  issues: IssueRecord[];
  appointments: Appointment[];
  windows: WindowConfig[];
  feedback: Feedback[];
  audit: AuditEntry[];
  fishbone: FishboneState;
  capacity: CapacitySettings;
  seededAt: string;
}

const SURNAMES = ["Reyes", "Santos", "Cruz", "Garcia", "Mendoza", "Torres", "Aquino", "Ramos", "Castillo", "Villanueva", "Bautista", "Navarro", "Flores", "Gonzales", "Lopez", "Domingo", "Salazar", "Pascual", "Marquez", "Rivera"];
const INITIALS = "ABCDEFGHIJKLMNOPRSTV";

export const DEFAULT_WINDOWS: WindowConfig[] = [
  { id: 1, label: "Window 1", personnel: "Personnel A (synthetic)", focus: "Request intake & assessment", dailyCapacity: 40, backOffice: [{ task: "Student record verification", hoursPerDay: 1.5 }] },
  { id: 2, label: "Window 2", personnel: "Personnel B (synthetic)", focus: "CTC of Grades & COR", dailyCapacity: 45, backOffice: [{ task: "Grade encoding follow-ups", hoursPerDay: 1 }] },
  { id: 3, label: "Window 3", personnel: "Personnel C (synthetic)", focus: "Certifications & COE", dailyCapacity: 35, backOffice: [{ task: "Masterlisting", hoursPerDay: 2 }] },
  { id: 4, label: "Window 4", personnel: "Personnel D (synthetic)", focus: "Transcript of Records", dailyCapacity: 15, backOffice: [{ task: "Legacy record retrieval", hoursPerDay: 2.5 }] },
  { id: 5, label: "Window 5", personnel: "Personnel E (synthetic)", focus: "Graduation & diplomas", dailyCapacity: 12, backOffice: [{ task: "Graduation evaluation", hoursPerDay: 3 }] },
  { id: 6, label: "Window 6", personnel: "Personnel F (synthetic)", focus: "Quality verification", dailyCapacity: 60, backOffice: [{ task: "Office-to-office transactions", hoursPerDay: 1 }] },
  { id: 7, label: "Window 7", personnel: "Personnel G (synthetic)", focus: "Certification & releasing", dailyCapacity: 70, backOffice: [{ task: "Enrollment-related transactions", hoursPerDay: 1.5 }] },
];

export const DEFAULT_FISHBONE: FishboneState = {
  problem: "Long document request turnaround time",
  categories: ["Methods", "Manpower", "Machines", "Materials", "Measurement", "Environment"],
  causes: [
    { id: "c1", category: "Methods", text: "Separate registrar–cashier–registrar transactions", status: "hypothetical", evidence: "Interview with Registration Services personnel" },
    { id: "c2", category: "Methods", text: "Manual preparation of template-based documents", status: "under_review", evidence: "Time study observation (to be validated)" },
    { id: "c3", category: "Manpower", text: "Concurrent back-office responsibilities", status: "hypothetical", evidence: "Interview: masterlisting, graduation evaluation" },
    { id: "c4", category: "Machines", text: "Repetitive individual printing", status: "hypothetical", evidence: "" },
    { id: "c5", category: "Materials", text: "Legacy records requiring retrieval/encoding", status: "hypothetical", evidence: "Interview" },
    { id: "c6", category: "Measurement", text: "No consolidated turnaround tracking", status: "hypothetical", evidence: "" },
    { id: "c7", category: "Environment", text: "Seasonal peaks (enrollment, scholarship, graduation)", status: "under_review", evidence: "Synthetic demand data" },
  ],
  positions: {},
};

const DOC_MIX: [DocTypeId, number][] = [
  ["CTC", 0.3],
  ["COR", 0.15],
  ["COE", 0.12],
  ["TOR", 0.18],
  ["COG", 0.08],
  ["DIP", 0.05],
  ["CERT", 0.12],
];

const WINDOW_FOR: Record<DocTypeId, number[]> = {
  CTC: [2],
  COR: [2, 1],
  COE: [3],
  TOR: [4],
  COG: [5],
  DIP: [5],
  CERT: [3, 1],
};

const METHODS: [PaymentMethod, number][] = [
  ["gcash", 0.45],
  ["maya", 0.2],
  ["bank", 0.1],
  ["cashier", 0.25],
];

function pick<T>(r: () => number, weighted: [T, number][]) {
  let u = r();
  for (const [v, w] of weighted) {
    if ((u -= w) <= 0) return v;
  }
  return weighted[weighted.length - 1][0];
}

const pad = (n: number, w: number) => String(n).padStart(w, "0");

export function isoDay(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;
}

function addMinutes(d: Date, m: number) {
  return new Date(d.getTime() + m * 60000);
}

function atWorkTime(day: Date, r: () => number) {
  const d = new Date(day);
  d.setHours(8, 0, 0, 0);
  return addMinutes(d, Math.floor(r() * 8 * 60));
}

function businessDaysAfter(d: Date, days: number) {
  const out = new Date(d);
  let n = 0;
  while (n < days) {
    out.setDate(out.getDate() + 1);
    if (out.getDay() !== 0 && out.getDay() !== 6) n++;
  }
  return out;
}

export function generateDemoData(now = new Date(), seed = 20261201): DemoData {
  const r = mulberry32(seed);
  const requests: DocRequest[] = [];
  const payments: Payment[] = [];
  const printJobs: PrintJob[] = [];
  const issues: IssueRecord[] = [];
  const appointments: Appointment[] = [];
  const feedback: Feedback[] = [];
  let reqSeq = 1000;
  let paySeq = 5000;
  let jobSeq = 100;
  let issueSeq = 1;
  const year = now.getFullYear();

  const issue = (category: IssueCategory, at: Date, window: number, requestId: string | undefined, note: string) => {
    issues.push({ id: `IS-${pad(issueSeq++, 4)}`, category, at: at.toISOString(), window, requestId, note, recordedBy: "system (synthetic)" });
  };

  const newStudent = () => {
    const batch = 18 + Math.floor(r() * 8);
    return {
      studentId: `SYN-${batch}-${pad(Math.floor(r() * 99999), 5)}`,
      studentAlias: `${INITIALS[Math.floor(r() * INITIALS.length)]}. ${SURNAMES[Math.floor(r() * SURNAMES.length)]}`,
      program: PROGRAMS[Math.floor(r() * PROGRAMS.length)],
      yearLevel: ["1st year", "2nd year", "3rd year", "4th year", "5th year", "Alumni"][Math.floor(r() * 6)],
    };
  };

  const baseRequest = (requestedAt: Date, docType: DocTypeId): DocRequest => {
    const cfg = DOC_TYPES[docType];
    const windows = WINDOW_FOR[docType];
    const w = windows[Math.floor(r() * windows.length)];
    const apptDay = businessDaysAfter(requestedAt, 1 + Math.floor(r() * 2));
    const legacy = docType === "TOR" && r() < 0.35;
    return {
      id: `RQ-${year}-${pad(reqSeq++, 5)}`,
      ...newStudent(),
      docType,
      copies: 1 + (r() < 0.25 ? 1 : 0) + (r() < 0.05 ? 1 : 0),
      purpose: PURPOSES[Math.floor(r() * PURPOSES.length)],
      requestedAt: requestedAt.toISOString(),
      appointment: { date: isoDay(apptDay), session: r() < 0.55 ? "AM" : "PM" },
      window: w,
      assignee: DEFAULT_WINDOWS[w - 1].personnel,
      stage: "received",
      exception: null,
      priority: r() < 0.08 ? "rush" : "normal",
      expectedRelease: isoDay(businessDaysAfter(requestedAt, cfg.turnaroundDays + (legacy ? 3 : 0))),
      stageTimes: { received: requestedAt.toISOString() },
      history: [],
      legacyRecord: legacy,
      qa: { checks: {}, result: "pending", rework: [] },
    };
  };

  const makePayment = (req: DocRequest, at: Date, status: Payment["status"], verifiedAt?: Date): Payment => {
    const breakdown = feeBreakdown(req.docType, req.copies, req.priority === "rush");
    const p: Payment = {
      id: `PY-${paySeq}`,
      ref: `SIM-${pad(paySeq++, 6)}`,
      requestId: req.id,
      amount: breakdown.reduce((a, b) => a + b.amount, 0),
      breakdown,
      method: pick(r, METHODS),
      status,
      createdAt: at.toISOString(),
      reconciled: false,
    };
    if (status === "verified" && verifiedAt) {
      p.verifiedAt = verifiedAt.toISOString();
      p.verifiedBy = "C. Mendoza (synthetic)";
      p.receiptNo = `OR-SIM-${pad(paySeq + 30000, 6)}`;
      p.reconciled = r() < 0.9;
    }
    if (status === "failed") p.failureReason = "Gateway timeout (simulated)";
    payments.push(p);
    req.paymentId = p.id;
    return p;
  };

  // ---------- Historical (released) data: 45 calendar days ----------
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 45);
  for (let day = new Date(start); day < new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2); day.setDate(day.getDate() + 1)) {
    if (day.getDay() === 0 || day.getDay() === 6) continue;
    const dayIdx = Math.floor((day.getTime() - start.getTime()) / 86400000);
    const surge = dayIdx > 18 && dayIdx < 28 ? 1.35 : 1; // synthetic scholarship-period surge
    const vol = Math.round((24 + r() * 18 + (day.getDay() === 1 ? 6 : 0)) * surge);
    for (let k = 0; k < vol; k++) {
      const docType = pick(r, DOC_MIX);
      const cfg = DOC_TYPES[docType];
      const at = atWorkTime(day, r);
      const req = baseRequest(at, docType);
      req.historical = true;
      // stage durations in hours (synthetic, right-skewed)
      const payDelay = 0.5 + r() * r() * 30;
      const verifyDelay = 0.2 + r() * r() * (surge > 1 ? 10 : 5);
      const prepH = cfg.method === "automated" ? 0.3 + r() * 3 : 4 + r() * r() * cfg.turnaroundDays * 8;
      const qaH = 0.5 + r() * r() * 8;
      const certH = 1 + r() * r() * 14;
      const readyWait = 4 + r() * 50;
      const t = (h: number, base: Date) => addMinutes(base, h * 60);
      const tAwait = t(0.2, at);
      const tPaid = t(payDelay, tAwait);
      const tVer = t(verifyDelay, tPaid);
      const tPrep = t(0.5, tVer);
      const rework = r() < (cfg.method === "manual" ? 0.09 : 0.05);
      const tQa = t(prepH + (rework ? 6 + r() * 12 : 0), tPrep);
      const tCert = t(qaH, tQa);
      const tReady = t(certH, tCert);
      const tRel = t(readyWait, tReady);
      req.stageTimes = {
        received: at.toISOString(),
        awaiting_payment: tAwait.toISOString(),
        payment_verified: tVer.toISOString(),
        preparation: tPrep.toISOString(),
        quality: tQa.toISOString(),
        certification: tCert.toISOString(),
        ready: tReady.toISOString(),
        released: tRel.toISOString(),
      };
      req.stage = "released";
      req.manualPrepared = true;
      req.qa = {
        checks: Object.fromEntries(cfg.verification.map((c) => [c, true])),
        result: "approved",
        reviewer: DEFAULT_WINDOWS[5].personnel,
        reviewedAt: tCert.toISOString(),
        rework: rework ? [{ at: tQa.toISOString(), reason: "Data discrepancy corrected (synthetic)", by: DEFAULT_WINDOWS[5].personnel }] : [],
      };
      req.certification = { by: "Registrar-in-charge (synthetic)", at: tReady.toISOString(), drySeal: cfg.certification.drySeal };
      req.claim = {
        token: makeClaimToken(r),
        issuedAt: tReady.toISOString(),
        status: "used",
        claimedAt: tRel.toISOString(),
        claimedBy: r() < 0.88 ? "self" : "representative",
        idVerified: true,
        releasedBy: DEFAULT_WINDOWS[6].personnel,
      };
      makePayment(req, tPaid, "verified", tVer);
      requests.push(req);

      // Issue log derived from generated events
      if (rework) issue(cfg.method === "automated" && r() < 0.5 ? "printing_problem" : "document_correction", tQa, req.window, req.id, "Rework before approval");
      if (verifyDelay > 4) issue("payment_delay", tVer, 1, req.id, `Verification took ${verifyDelay.toFixed(1)} h`);
      if (certH > 10) issue("certification_delay", tReady, 7, req.id, `Certification took ${certH.toFixed(1)} h`);
      if (r() < 0.05) issue("incomplete_requirements", at, req.window, req.id, "Missing requirement at intake");
      if (prepH > cfg.turnaroundDays * 8 * 0.6 && cfg.method === "manual") issue("processing_delay", tQa, req.window, req.id, "Preparation exceeded expected time");

      // Appointment record
      const noShow = r() < 0.06;
      appointments.push({
        id: `AP-${req.id}`,
        date: req.appointment.date,
        session: req.appointment.session,
        kind: r() < 0.22 ? "walkin" : "appointment",
        requestId: req.id,
        status: noShow ? "no_show" : "served",
      });
      if (noShow) issue("missed_appointment", new Date(req.appointment.date + "T09:00:00"), req.window, req.id, "No-show for scheduled pickup");
      if (r() < 0.012) issue("other", at, req.window, req.id, "System downtime (synthetic)");

      if (r() < 0.18) {
        feedback.push({
          id: `FB-${req.id}`,
          requestId: req.id,
          rating: Math.min(5, Math.max(1, Math.round(3.3 + r() * 2 - (readyWait > 40 ? 1 : 0)))),
          speed: Math.min(5, Math.max(1, Math.round(2.8 + r() * 2.4))),
          clarity: Math.min(5, Math.max(1, Math.round(3.4 + r() * 1.8))),
          comment: "",
          at: tRel.toISOString(),
        });
      }
    }
  }

  // ---------- Active pipeline ----------
  const activePlan: [Stage, number][] = [
    ["received", 5],
    ["awaiting_payment", 7],
    ["payment_verified", 5],
    ["preparation", 7],
    ["quality", 5],
    ["certification", 4],
    ["ready", 6],
  ];
  const today = new Date(now);
  for (const [stage, count] of activePlan) {
    for (let k = 0; k < count; k++) {
      const docType = pick(r, DOC_MIX);
      const cfg = DOC_TYPES[docType];
      const back = 1 + Math.floor(r() * 4);
      const reqDay = new Date(today);
      reqDay.setDate(reqDay.getDate() - back);
      const at = atWorkTime(reqDay, r);
      const req = baseRequest(at, docType);
      const order: Stage[] = ["received", "awaiting_payment", "payment_verified", "preparation", "quality", "certification", "ready"];
      let cursor = at;
      for (const s of order.slice(0, order.indexOf(stage) + 1)) {
        req.stageTimes[s] = cursor.toISOString();
        cursor = addMinutes(cursor, 60 + r() * 600);
      }
      req.stage = stage;
      req.history = [{ at: at.toISOString(), actor: "ODRS (simulated)", role: "system", action: "Request received from Online Document Request System" }];
      const idx = order.indexOf(stage);
      if (idx >= 1) {
        const status: Payment["status"] = idx >= 2 ? "verified" : r() < 0.7 ? "pending" : r() < 0.5 ? "failed" : "pending";
        if (idx >= 2 || status !== "pending" || r() < 0.85) {
          makePayment(req, new Date(req.stageTimes.awaiting_payment!), status, idx >= 2 ? new Date(req.stageTimes.payment_verified!) : undefined);
        }
      }
      const auto = cfg.automationEligible && !req.legacyRecord;
      if (idx >= 3) {
        if (auto) {
          const st = idx > 3 ? "printed" : (["queued", "queued", "printed", "failed"] as const)[Math.floor(r() * 4)];
          const job: PrintJob = {
            id: `PJ-${jobSeq++}`,
            requestId: req.id,
            status: st,
            priority: req.priority,
            progress: st === "printed" ? 100 : 0,
            attempts: st === "failed" ? 1 : st === "printed" ? 1 : 0,
            pages: cfg.pages * req.copies,
            createdAt: req.stageTimes.preparation!,
            updatedAt: req.stageTimes.preparation!,
            failureReason: st === "failed" ? "Paper jam (simulated)" : undefined,
          };
          printJobs.push(job);
          req.printJobId = job.id;
          if (st === "failed") req.exception = "reprint";
        } else {
          req.manualPrepared = idx > 3 || r() < 0.3;
        }
      }
      if (idx >= 4) {
        req.qa = idx > 4
          ? { checks: Object.fromEntries(cfg.verification.map((c) => [c, true])), result: "approved", reviewer: DEFAULT_WINDOWS[5].personnel, reviewedAt: req.stageTimes.certification, rework: [] }
          : { checks: { identity: true }, result: "pending", rework: [] };
      }
      if (idx >= 6) {
        req.certification = { by: "Registrar-in-charge (synthetic)", at: req.stageTimes.ready!, drySeal: cfg.certification.drySeal };
        req.claim = { token: makeClaimToken(r), issuedAt: req.stageTimes.ready!, status: "active" };
      }
      if (stage === "preparation" && r() < 0.12 && !req.exception) req.exception = "on_hold";
      appointments.push({ id: `AP-${req.id}`, date: req.appointment.date, session: req.appointment.session, kind: r() < 0.25 ? "walkin" : "appointment", requestId: req.id, status: "booked" });
      requests.push(req);
    }
  }

  // Booked appointments for coming days (synthetic forward demand)
  for (let d = 1; d <= 12; d++) {
    const day = new Date(today);
    day.setDate(day.getDate() + d);
    if (day.getDay() === 0 || day.getDay() === 6) continue;
    const n = 18 + Math.floor(r() * 30);
    for (let k = 0; k < n; k++) {
      appointments.push({
        id: `AP-F-${isoDay(day)}-${k}`,
        date: isoDay(day),
        session: r() < 0.55 ? "AM" : "PM",
        kind: r() < 0.2 ? "walkin" : "appointment",
        status: r() < 0.04 ? "cancelled" : "booked",
      });
    }
  }

  requests.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  return {
    requests,
    payments,
    printJobs,
    issues,
    appointments,
    windows: DEFAULT_WINDOWS.map((w) => ({ ...w, backOffice: w.backOffice.map((b) => ({ ...b })) })),
    feedback,
    audit: [
      { id: "AU-0", at: now.toISOString(), actor: "system", role: "system", action: "Demo dataset generated", target: "dataset", detail: `Seed ${seed} · synthetic records only` },
    ],
    fishbone: JSON.parse(JSON.stringify(DEFAULT_FISHBONE)),
    capacity: { amCapacity: 30, pmCapacity: 25, printersAvailable: 1, pagesPerMinute: 20 },
    seededAt: now.toISOString(),
  };
}

export { DOC_TYPE_IDS };
