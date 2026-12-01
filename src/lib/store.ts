"use client";

import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";
import { DOC_TYPES, STAGE_LABEL, applyCatalog, feeBreakdown, peso, type CatalogPatch } from "./catalog";
import { can, ROLE_META } from "./roles";
import { generateDemoData, isoDay, type DemoData } from "./seed";
import type {
  AppNotification,
  Appointment,
  AuditEntry,
  DocRequest,
  DocTypeId,
  ExceptionState,
  FishboneState,
  IssueCategory,
  Payment,
  PaymentMethod,
  PrintJob,
  QACheckId,
  Role,
  Stage,
  WindowConfig,
} from "./types";
import {
  checkClaim,
  checkPaymentCreation,
  checkPaymentVerification,
  checkTransition,
  makeClaimToken,
  type Check,
} from "./workflow";

export interface ImportedSeries {
  name: string;
  rows: { label: string; value: number }[];
}

interface State extends DemoData {
  role: Role;
  notifications: AppNotification[];
  imported?: ImportedSeries;
  printFailureRate: number;
  autoForwardPrinted: boolean;
  /** Request currently opened in the transaction workspace (slide-over). */
  focusRequestId: string | null;
  /** Request bound to the student preview. */
  previewRequestId: string | null;
  previewOpen: boolean;
  presentation: { active: boolean; step: number; requestId: string | null };
  hydrated: boolean;
  catalog: Partial<Record<DocTypeId, CatalogPatch>>;
}

interface Actions {
  setRole: (r: Role) => void;
  ensureSeeded: () => void;
  resetDemo: () => void;
  openRequest: (id: string | null) => void;
  openPreview: (id?: string | null) => void;
  closePreview: () => void;
  setPresentation: (p: Partial<State["presentation"]>) => void;

  createIncomingRequest: (docType?: DocTypeId, opts?: { rush?: boolean; legacy?: boolean }) => string;
  assessFees: (id: string) => Check;
  advance: (id: string, to: Stage) => Check;
  setException: (id: string, ex: ExceptionState | null, reason?: string) => Check;
  reassign: (id: string, window: number) => void;

  studentPay: (id: string, method: PaymentMethod) => Check;
  verifyPayment: (paymentId: string) => Check;
  failPayment: (paymentId: string, reason: string) => Check;
  reconcile: (paymentId: string) => void;

  queuePrint: (id: string) => Check;
  startPrint: (jobId: string) => Check;
  updatePrintJob: (jobId: string, patch: Partial<PrintJob>) => void;
  authorizeReprint: (jobId: string) => Check;
  markManualPrepared: (id: string) => Check;
  setPrintFailureRate: (n: number) => void;
  setAutoForward: (b: boolean) => void;

  toggleCheck: (id: string, check: QACheckId, value: boolean) => void;
  approveQA: (id: string, remarks?: string) => Check;
  rejectQA: (id: string, kind: "correction" | "reprint", reason: string) => Check;
  certify: (id: string, drySeal: boolean) => Check;

  releaseWithClaim: (token: string, opts: { claimedBy: "self" | "representative"; representativeName?: string; idVerified: boolean }) => Check & { requestId?: string };

  submitFeedback: (id: string, f: { rating: number; speed: number; clarity: number; comment: string }) => Check;

  addIssue: (category: IssueCategory, window: number, note: string, requestId?: string) => void;
  setImported: (s?: ImportedSeries) => void;

  setCapacity: (p: Partial<DemoData["capacity"]>) => void;
  updateAppointment: (id: string, status: Appointment["status"], newDate?: string, session?: "AM" | "PM") => void;
  addWalkin: (date: string, session: "AM" | "PM") => void;
  updateWindow: (id: number, patch: Partial<WindowConfig>) => void;

  setFishbone: (f: FishboneState) => void;

  markRead: (id?: string) => void;
  updateCatalog: (id: DocTypeId, patch: CatalogPatch) => Check;
  resetCatalog: () => void;
}

export type Store = State & Actions;

const nowIso = () => new Date().toISOString();
let counter = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}${(counter++).toString(36)}`.toUpperCase();

/**
 * localStorage wrapper that coalesces frequent writes (e.g. print progress
 * ticks) into one write per second, and flushes when the page is hidden.
 * Each browser keeps its own isolated demo dataset.
 */
const pending = new Map<string, unknown>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
function flush() {
  flushTimer = null;
  pending.forEach((v, k) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* storage full or unavailable — demo continues in memory */
    }
  });
  pending.clear();
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const throttledStorage: PersistStorage<any> = {
  getItem: (k) => {
    try {
      if (pending.has(k)) return pending.get(k) as never;
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    pending.set(k, v);
    if (!flushTimer) flushTimer = setTimeout(flush, 1000);
  },
  removeItem: (k) => {
    pending.delete(k);
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

const EMPTY: DemoData = {
  requests: [],
  payments: [],
  printJobs: [],
  issues: [],
  appointments: [],
  windows: [],
  feedback: [],
  audit: [],
  fishbone: { problem: "", categories: [], causes: [], positions: {} },
  capacity: { amCapacity: 30, pmCapacity: 25, printersAvailable: 1, pagesPerMinute: 20 },
  seededAt: "",
};

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const actor = () => ROLE_META[get().role].persona;

      /** Applies a mutation to a request and appends activity/audit entries. */
      const patchRequest = (id: string, fn: (r: DocRequest) => DocRequest, action?: string, detail?: string, who?: { actor: string; role: DocRequest["history"][number]["role"] }) => {
        const by = who ?? { actor: actor(), role: get().role };
        set((s) => ({
          requests: s.requests.map((r) => {
            if (r.id !== id) return r;
            const next = fn({ ...r });
            if (action) next.history = [...(next.history ?? []), { at: nowIso(), actor: by.actor, role: by.role, action, detail }];
            return next;
          }),
          audit: action
            ? [{ id: uid("AU"), at: nowIso(), actor: by.actor, role: by.role, action, target: id, detail }, ...s.audit].slice(0, 800)
            : s.audit,
        }));
      };

      const notify = (n: Omit<AppNotification, "id" | "at" | "read">) =>
        set((s) => ({ notifications: [{ ...n, id: uid("NT"), at: nowIso(), read: false }, ...s.notifications].slice(0, 120) }));

      const audit = (action: string, target: string, detail?: string, who?: { actor: string; role: AuditEntry["role"] }) =>
        set((s) => ({
          audit: [{ id: uid("AU"), at: nowIso(), actor: who?.actor ?? actor(), role: who?.role ?? s.role, action, target, detail }, ...s.audit].slice(0, 800),
        }));

      const getReq = (id: string) => get().requests.find((r) => r.id === id);
      const getPay = (r?: DocRequest) => (r?.paymentId ? get().payments.find((p) => p.id === r.paymentId) : undefined);
      const getJob = (r?: DocRequest) => (r?.printJobId ? get().printJobs.find((j) => j.id === r.printJobId) : undefined);

      const moveStage = (id: string, to: Stage, detail?: string, who?: { actor: string; role: DocRequest["history"][number]["role"] }) =>
        patchRequest(
          id,
          (r) => ({ ...r, stage: to, stageTimes: { ...r.stageTimes, [to]: nowIso() } }),
          `Moved to ${STAGE_LABEL[to]}`,
          detail,
          who,
        );

      return {
        ...EMPTY,
        role: "registrar",
        notifications: [],
        printFailureRate: 0.06,
        autoForwardPrinted: false,
        focusRequestId: null,
        previewRequestId: null,
        previewOpen: false,
        presentation: { active: false, step: 0, requestId: null },
        hydrated: false,
        catalog: {},

        setRole: (role) => set({ role }),

        ensureSeeded: () => {
          if (get().requests.length) return;
          const data = generateDemoData();
          set({
            ...data,
            notifications: [
              { id: uid("NT"), at: nowIso(), title: "Demo workspace ready", body: "Synthetic dataset loaded. All records are fictional.", tone: "info", audience: "all", read: false },
            ],
          });
        },

        resetDemo: () => {
          const data = generateDemoData();
          applyCatalog({});
          set({
            catalog: {},
            ...data,
            notifications: [{ id: uid("NT"), at: nowIso(), title: "Demo data reset", body: "This browser's demonstration dataset was regenerated.", tone: "info", audience: "all", read: false }],
            imported: undefined,
            focusRequestId: null,
            previewRequestId: null,
            previewOpen: false,
            presentation: { active: false, step: 0, requestId: null },
          });
        },

        openRequest: (id) => set({ focusRequestId: id }),
        openPreview: (id) => set((s) => ({ previewOpen: true, previewRequestId: id ?? s.previewRequestId ?? s.requests.find((r) => !r.historical)?.id ?? null })),
        closePreview: () => set({ previewOpen: false }),
        setPresentation: (p) => set((s) => ({ presentation: { ...s.presentation, ...p } })),

        createIncomingRequest: (docType = "CTC", opts = {}) => {
          const cfg = DOC_TYPES[docType];
          const now = new Date();
          const appt = new Date(now);
          appt.setDate(appt.getDate() + cfg.turnaroundDays);
          const seq = String(Math.floor(Math.random() * 90000) + 10000);
          const id = `RQ-${now.getFullYear()}-D${seq}`;
          const window = docType === "CTC" || docType === "COR" ? 2 : docType === "TOR" ? 4 : docType === "COG" || docType === "DIP" ? 5 : 3;
          const req: DocRequest = {
            id,
            studentId: `SYN-23-${String(Math.floor(Math.random() * 99999)).padStart(5, "0")}`,
            studentAlias: "J. Demo-Student",
            program: "BS Industrial Engineering",
            yearLevel: "4th year",
            docType,
            copies: 1,
            purpose: "Scholarship application",
            requestedAt: now.toISOString(),
            appointment: { date: isoDay(appt), session: "AM" },
            window,
            assignee: get().windows[window - 1]?.personnel ?? "Unassigned",
            stage: "received",
            exception: null,
            priority: opts.rush ? "rush" : "normal",
            expectedRelease: isoDay(appt),
            stageTimes: { received: now.toISOString() },
            history: [{ at: now.toISOString(), actor: "ODRS adapter (simulated)", role: "system", action: "Request received from Online Document Request System" }],
            legacyRecord: opts.legacy,
            qa: { checks: {}, result: "pending", rework: [] },
          };
          set((s) => ({
            requests: [req, ...s.requests],
            appointments: [{ id: `AP-${id}`, date: req.appointment.date, session: "AM", kind: "appointment", requestId: id, status: "booked" }, ...s.appointments],
          }));
          audit("Imported request from ODRS (simulated)", id, cfg.name, { actor: "ODRS adapter", role: "system" });
          notify({ title: "New document request", body: `${id} · ${cfg.short}`, tone: "info", audience: "registrar", requestId: id });
          return id;
        },

        assessFees: (id) => {
          const r = getReq(id);
          if (!r) return { ok: false, reason: "Request not found." };
          const c = checkTransition(r, "awaiting_payment", { role: get().role });
          if (!c.ok) return c;
          moveStage(id, "awaiting_payment", "Fees assessed: " + peso(feeBreakdown(r.docType, r.copies, r.priority === "rush").reduce((a, b) => a + b.amount, 0)));
          notify({ title: "Fees assessed", body: `${id} is ready for online payment.`, tone: "info", audience: "student", requestId: id });
          return { ok: true };
        },

        advance: (id, to) => {
          const r = getReq(id);
          if (!r) return { ok: false, reason: "Request not found." };
          if (to === "awaiting_payment") return get().assessFees(id);
          if (to === "payment_verified") {
            const p = getPay(r);
            if (p?.status === "pending") return { ok: false, reason: "Payment is pending — the Cashier's Office must verify it (payment verification is a cashier-only action)." };
          }
          if (to === "ready") {
            return { ok: false, reason: "Use the certification panel in Quality Assurance to certify and apply the dry seal." };
          }
          if (to === "released") {
            return { ok: false, reason: "Release requires claim-token and identity verification at the Release Desk." };
          }
          const c = checkTransition(r, to, { role: get().role, payment: getPay(r), printJob: getJob(r) });
          if (!c.ok) return c;
          moveStage(id, to);
          if (to === "certification") notify({ title: "Quality verification passed", body: id, tone: "success", audience: "student", requestId: id });
          if (to === "quality") notify({ title: "Document prepared", body: `${id} forwarded to quality verification.`, tone: "info", audience: "student", requestId: id });
          if (to === "preparation") notify({ title: "Preparation started", body: id, tone: "info", audience: "student", requestId: id });
          return { ok: true };
        },

        setException: (id, ex, reason) => {
          const r = getReq(id);
          const role = get().role;
          if (!r) return { ok: false, reason: "Request not found." };
          if (!can(role, "request.exception")) return { ok: false, reason: `Your role (${role}) cannot change exception states.` };
          if (r.stage === "released") return { ok: false, reason: "Released requests are closed." };
          if (r.exception === "cancelled") return { ok: false, reason: "Cancelled requests cannot be reopened." };
          if (ex === null && r.exception === "reprint") {
            const j = getJob(r);
            if (j && j.status !== "queued" && j.status !== "printed")
              return { ok: false, reason: "A reprint must be authorized by a supervisor in the Print Center." };
          }
          patchRequest(id, (x) => ({ ...x, exception: ex }), ex ? `Exception: ${ex.replace("_", " ")}` : "Exception cleared", reason);
          if (ex === "cancelled") {
            const p = getPay(r);
            if (p && p.status === "pending") set((s) => ({ payments: s.payments.map((q) => (q.id === p.id ? { ...q, status: "cancelled" } : q)) }));
            if (r.claim) patchRequest(id, (x) => ({ ...x, claim: x.claim ? { ...x.claim, status: "void" } : x.claim }));
            notify({ title: "Request cancelled", body: id, tone: "warning", audience: "student", requestId: id });
          }
          return { ok: true };
        },

        reassign: (id, window) => {
          const w = get().windows.find((x) => x.id === window);
          patchRequest(id, (r) => ({ ...r, window, assignee: w?.personnel ?? r.assignee }), `Reassigned to Window ${window}`);
        },

        studentPay: (id, method) => {
          const r = getReq(id);
          if (!r) return { ok: false, reason: "Request not found." };
          const existing = getPay(r);
          const c = checkPaymentCreation(r, existing);
          if (!c.ok) return c;
          const student = { actor: `${r.studentAlias} (student, synthetic)`, role: "student" as const };
          if (r.stage === "received") {
            moveStage(id, "awaiting_payment", "Fees assessed automatically from document catalog", { actor: "REGISYNC", role: "system" });
          }
          const breakdown = feeBreakdown(r.docType, r.copies, r.priority === "rush");
          const pay: Payment = {
            id: uid("PY"),
            ref: `SIM-${Date.now().toString().slice(-8)}`,
            requestId: id,
            amount: breakdown.reduce((a, b) => a + b.amount, 0),
            breakdown,
            method,
            status: "pending",
            createdAt: nowIso(),
            reconciled: false,
          };
          set((s) => ({ payments: [pay, ...s.payments] }));
          patchRequest(id, (x) => ({ ...x, paymentId: pay.id }), "Simulated payment submitted", `${method.toUpperCase()} · ${peso(pay.amount)} · ${pay.ref}`, student);
          notify({ title: "Payment awaiting verification", body: `${pay.ref} · ${peso(pay.amount)} (simulated)`, tone: "warning", audience: "cashier", requestId: id });
          return { ok: true };
        },

        verifyPayment: (paymentId) => {
          const p = get().payments.find((x) => x.id === paymentId);
          const c = checkPaymentVerification(p, get().role);
          if (!c.ok) return c;
          const receiptNo = `OR-SIM-${Date.now().toString().slice(-7)}`;
          set((s) => ({
            payments: s.payments.map((q) => (q.id === paymentId ? { ...q, status: "verified", verifiedAt: nowIso(), verifiedBy: actor(), receiptNo } : q)),
          }));
          audit("Payment verified", p!.ref, `${peso(p!.amount)} · receipt ${receiptNo}`);
          const r = getReq(p!.requestId);
          if (r && r.stage === "awaiting_payment") {
            moveStage(r.id, "payment_verified", `Synchronized from Cashier · ${receiptNo}`, { actor: "REGISYNC sync", role: "system" });
          }
          notify({ title: "Payment verified", body: `${p!.requestId} is now eligible for registrar processing.`, tone: "success", audience: "registrar", requestId: p!.requestId });
          notify({ title: "Payment confirmed", body: `Digital receipt ${receiptNo} issued.`, tone: "success", audience: "student", requestId: p!.requestId });
          return { ok: true };
        },

        failPayment: (paymentId, reason) => {
          const p = get().payments.find((x) => x.id === paymentId);
          if (!can(get().role, "payment.verify")) return { ok: false, reason: "Only the Cashier's Office can reject payments." };
          if (!p || p.status !== "pending") return { ok: false, reason: "Only pending payments can be rejected." };
          set((s) => ({ payments: s.payments.map((q) => (q.id === paymentId ? { ...q, status: "failed", failureReason: reason } : q)) }));
          audit("Payment rejected", p.ref, reason);
          get().addIssue("payment_delay", 1, `Payment rejected: ${reason}`, p.requestId);
          notify({ title: "Payment could not be verified", body: reason, tone: "danger", audience: "student", requestId: p.requestId });
          return { ok: true };
        },

        reconcile: (paymentId) => {
          if (!can(get().role, "payment.reconcile")) return;
          set((s) => ({ payments: s.payments.map((q) => (q.id === paymentId && q.status === "verified" ? { ...q, reconciled: true } : q)) }));
          audit("Payment reconciled", paymentId);
        },

        queuePrint: (id) => {
          const r = getReq(id);
          if (!r) return { ok: false, reason: "Request not found." };
          if (!can(get().role, "print.manage")) return { ok: false, reason: "Only registrar staff manage the print queue." };
          const cfg = DOC_TYPES[r.docType];
          if (!cfg.automationEligible || r.legacyRecord) return { ok: false, reason: `${cfg.short}${r.legacyRecord ? " (legacy record)" : ""} is not eligible for automated printing — use the manual workflow.` };
          if (r.stage !== "preparation") return { ok: false, reason: "Only requests in Document Preparation (payment verified) can be queued." };
          if (getPay(r)?.status !== "verified") return { ok: false, reason: "Payment is not verified." };
          const existing = getJob(r);
          if (existing && existing.status !== "failed") return { ok: false, reason: "A print job already exists for this request." };
          const job: PrintJob = {
            id: uid("PJ"),
            requestId: id,
            status: "queued",
            priority: r.priority,
            progress: 0,
            attempts: 0,
            pages: cfg.pages * r.copies,
            createdAt: nowIso(),
            updatedAt: nowIso(),
          };
          set((s) => ({ printJobs: [job, ...s.printJobs] }));
          patchRequest(id, (x) => ({ ...x, printJobId: job.id }), "Added to automated print queue", `${job.pages} page(s)`);
          return { ok: true };
        },

        startPrint: (jobId) => {
          const j = get().printJobs.find((x) => x.id === jobId);
          if (!can(get().role, "print.manage")) return { ok: false, reason: "Only registrar staff can run print jobs." };
          if (!j || j.status !== "queued") return { ok: false, reason: "Only queued jobs can be started." };
          const r = getReq(j.requestId);
          if (r?.exception && r.exception !== "reprint") return { ok: false, reason: `Request is ${r.exception.replace("_", " ")}.` };
          get().updatePrintJob(jobId, { status: "preparing", progress: 0, attempts: j.attempts + 1 });
          audit("Print job started", jobId, j.requestId);
          return { ok: true };
        },

        updatePrintJob: (jobId, patch) => {
          const before = get().printJobs.find((x) => x.id === jobId);
          set((s) => ({ printJobs: s.printJobs.map((j) => (j.id === jobId ? { ...j, ...patch, updatedAt: nowIso() } : j)) }));
          if (!before) return;
          if (patch.status === "printed" && before.status !== "printed") {
            patchRequest(before.requestId, (r) => ({ ...r, exception: r.exception === "reprint" ? null : r.exception }), "Automated printing completed", `${before.pages} page(s) · SAMPLE watermark`, { actor: "Print service (simulated)", role: "system" });
            if (get().autoForwardPrinted) {
              const r = getReq(before.requestId);
              if (r) {
                const c = checkTransition(r, "quality", { role: "registrar", printJob: get().printJobs.find((x) => x.id === jobId) });
                if (c.ok) moveStage(r.id, "quality", "Auto-forwarded after printing", { actor: "REGISYNC", role: "system" });
              }
            }
          }
          if (patch.status === "failed" && before.status !== "failed") {
            patchRequest(before.requestId, (r) => ({ ...r, exception: "reprint" }), "Print job failed", patch.failureReason, { actor: "Print service (simulated)", role: "system" });
            get().addIssue("printing_problem", 2, patch.failureReason ?? "Print failure", before.requestId);
            notify({ title: "Print job failed", body: `${before.requestId} requires reprint authorization.`, tone: "danger", audience: "supervisor", requestId: before.requestId });
          }
        },

        authorizeReprint: (jobId) => {
          const j = get().printJobs.find((x) => x.id === jobId);
          if (!can(get().role, "print.authorizeReprint")) return { ok: false, reason: "Reprints must be authorized by a supervisor." };
          if (!j || (j.status !== "failed" && j.status !== "reprint")) return { ok: false, reason: "Only failed or rejected prints can be reprinted." };
          set((s) => ({
            printJobs: s.printJobs.map((x) => (x.id === jobId ? { ...x, status: "queued", progress: 0, reprintAuthorizedBy: actor(), failureReason: undefined, updatedAt: nowIso() } : x)),
          }));
          patchRequest(j.requestId, (r) => ({ ...r, exception: null }), "Reprint authorized", undefined);
          return { ok: true };
        },

        markManualPrepared: (id) => {
          const r = getReq(id);
          if (!r) return { ok: false, reason: "Request not found." };
          if (!can(get().role, "request.advance")) return { ok: false, reason: "Only registrar staff prepare documents." };
          if (r.stage !== "preparation") return { ok: false, reason: "Request is not in preparation." };
          if (r.exception === "on_hold" || r.exception === "cancelled") return { ok: false, reason: "Request is on hold." };
          patchRequest(id, (x) => ({ ...x, manualPrepared: true, exception: x.exception === "correction" ? null : x.exception }), "Manual preparation completed", r.legacyRecord ? "Legacy record retrieved and encoded" : undefined);
          return { ok: true };
        },

        setPrintFailureRate: (n) => set({ printFailureRate: n }),
        setAutoForward: (b) => set({ autoForwardPrinted: b }),

        toggleCheck: (id, check, value) => {
          if (!can(get().role, "qa.review")) return;
          const r = getReq(id);
          if (!r || r.stage !== "quality") return;
          if (check === "payment" && value && getPay(r)?.status !== "verified") return;
          patchRequest(id, (x) => ({ ...x, qa: { ...x.qa, checks: { ...x.qa.checks, [check]: value } } }));
        },

        approveQA: (id, remarks) => {
          const r = getReq(id);
          if (!r) return { ok: false, reason: "Request not found." };
          if (r.stage !== "quality") return { ok: false, reason: "Request is not awaiting quality verification." };
          const draft: DocRequest = { ...r, qa: { ...r.qa, result: "approved" } };
          const c = checkTransition(draft, "certification", { role: get().role, payment: getPay(r), printJob: getJob(r) });
          if (!c.ok) return c;
          patchRequest(id, (x) => ({ ...x, qa: { ...x.qa, result: "approved", reviewer: actor(), reviewedAt: nowIso(), remarks } }), "Quality verification approved", remarks);
          moveStage(id, "certification");
          notify({ title: "Quality verification passed", body: `${id} is awaiting certification.`, tone: "success", audience: "student", requestId: id });
          return { ok: true };
        },

        rejectQA: (id, kind, reason) => {
          const r = getReq(id);
          if (!r) return { ok: false, reason: "Request not found." };
          if (!can(get().role, "qa.review")) return { ok: false, reason: "Not authorized to review documents." };
          if (r.stage !== "quality") return { ok: false, reason: "Request is not in quality verification." };
          if (!reason.trim()) return { ok: false, reason: "A rejection reason is required." };
          const job = getJob(r);
          patchRequest(
            id,
            (x) => ({
              ...x,
              stage: "preparation",
              exception: kind,
              manualPrepared: false,
              stageTimes: { ...x.stageTimes, preparation: nowIso() },
              qa: { checks: {}, result: "rejected", reviewer: actor(), reviewedAt: nowIso(), remarks: reason, rework: [...x.qa.rework, { at: nowIso(), reason, by: actor() }] },
            }),
            kind === "reprint" ? "Rejected — requires reprint" : "Rejected — requires correction",
            reason,
          );
          if (job && kind === "reprint") set((s) => ({ printJobs: s.printJobs.map((j) => (j.id === job.id ? { ...j, status: "reprint", failureReason: reason } : j)) }));
          get().addIssue(kind === "reprint" ? "printing_problem" : "document_correction", r.window, reason, id);
          return { ok: true };
        },

        certify: (id, drySeal) => {
          const r = getReq(id);
          if (!r) return { ok: false, reason: "Request not found." };
          if (r.stage !== "certification") return { ok: false, reason: "Request is not awaiting certification." };
          if (!can(get().role, "certify")) return { ok: false, reason: "Not authorized to certify." };
          const cert = { by: actor(), at: nowIso(), drySeal };
          const c = checkTransition({ ...r, certification: cert }, "ready", { role: get().role });
          if (!c.ok) return c;
          const token = makeClaimToken();
          patchRequest(id, (x) => ({ ...x, certification: cert, claim: { token, issuedAt: nowIso(), status: "active" } }), "Certified", drySeal ? "Signed and dry-sealed" : "Signed");
          moveStage(id, "ready", "Digital claim slip issued");
          notify({ title: "Document ready for pickup", body: `${id} — present your digital claim slip on ${r.appointment.date} (${r.appointment.session}).`, tone: "success", audience: "student", requestId: id });
          return { ok: true };
        },

        releaseWithClaim: (token, opts) => {
          const clean = token.trim().toUpperCase();
          const r = get().requests.find((x) => x.claim?.token === clean);
          if (!can(get().role, "release")) return { ok: false, reason: "Only registrar staff can release documents." };
          const c = checkClaim(r, clean);
          if (!c.ok) {
            audit("Claim verification failed", clean, c.reason);
            return c;
          }
          if (!opts.idVerified) return { ok: false, reason: "Identity (or authorization letter + IDs for representatives) must be verified." };
          if (opts.claimedBy === "representative" && !opts.representativeName?.trim()) return { ok: false, reason: "Enter the authorized representative's name." };
          patchRequest(r!.id, (x) => ({
            ...x,
            claim: { ...x.claim!, status: "used", claimedAt: nowIso(), claimedBy: opts.claimedBy, representativeName: opts.representativeName, idVerified: true, releasedBy: actor() },
          }), "Claim token verified", opts.claimedBy === "representative" ? `Authorized representative: ${opts.representativeName}` : "Claimed by student");
          const after = getReq(r!.id)!;
          const c2 = checkTransition(after, "released", { role: get().role });
          if (!c2.ok) return c2;
          moveStage(r!.id, "released", "Token invalidated after release");
          set((s) => ({ appointments: s.appointments.map((a) => (a.requestId === r!.id ? { ...a, status: "served" } : a)) }));
          notify({ title: "Document released", body: `${r!.id} was claimed. Thank you!`, tone: "success", audience: "student", requestId: r!.id });
          return { ok: true, requestId: r!.id };
        },

        submitFeedback: (id, f) => {
          const r = getReq(id);
          if (!r) return { ok: false, reason: "Request not found." };
          if (r.feedbackId) return { ok: false, reason: "Feedback already submitted for this request." };
          const fb = { id: uid("FB"), requestId: id, at: nowIso(), ...f };
          set((s) => ({ feedback: [fb, ...s.feedback] }));
          patchRequest(id, (x) => ({ ...x, feedbackId: fb.id }), "Service feedback submitted", `${f.rating}/5`, { actor: `${r.studentAlias} (student, synthetic)`, role: "student" });
          return { ok: true };
        },

        addIssue: (category, window, note, requestId) =>
          set((s) => ({
            issues: [{ id: uid("IS"), category, at: nowIso(), window, note, requestId, recordedBy: ROLE_META[s.role].persona }, ...s.issues],
          })),

        setImported: (imported) => set({ imported }),

        setCapacity: (p) => {
          set((s) => ({ capacity: { ...s.capacity, ...p } }));
          audit("Capacity settings updated", "capacity", JSON.stringify(p));
        },

        updateAppointment: (id, status, newDate, session) => {
          set((s) => ({
            appointments: s.appointments.map((a) =>
              a.id === id ? { ...a, status: newDate ? "booked" : status, date: newDate ?? a.date, session: session ?? a.session } : a,
            ),
          }));
          if (status === "no_show") {
            const a = get().appointments.find((x) => x.id === id);
            get().addIssue("missed_appointment", 7, "No-show recorded", a?.requestId);
          }
          audit(newDate ? "Appointment rescheduled" : `Appointment ${status.replace("_", " ")}`, id, newDate);
        },

        addWalkin: (date, session) =>
          set((s) => ({ appointments: [{ id: uid("AP"), date, session, kind: "walkin", status: "served" }, ...s.appointments] })),

        updateWindow: (id, patch) => {
          set((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));
          audit("Window configuration updated", `Window ${id}`);
        },

        setFishbone: (fishbone) => set({ fishbone }),

        updateCatalog: (id, patch) => {
          if (!can(get().role, "settings.manage")) return { ok: false, reason: "Only the system administrator can change the document catalog." };
          if (patch.fee !== undefined && (patch.fee < 0 || patch.fee > 10000)) return { ok: false, reason: "Fee must be between 0 and 10,000." };
          if (patch.turnaroundDays !== undefined && (patch.turnaroundDays < 0 || patch.turnaroundDays > 60)) return { ok: false, reason: "Turnaround must be 0–60 days." };
          if (patch.automationEligible && (id === "DIP" || id === "TOR"))
            return { ok: false, reason: "Diplomas and transcripts require the manual workflow (security paper, legacy records, multiple signatories)." };
          const catalog = { ...get().catalog, [id]: { ...get().catalog[id], ...patch } };
          applyCatalog(catalog);
          set({ catalog });
          audit("Document catalog updated", id, JSON.stringify(patch));
          return { ok: true };
        },
        resetCatalog: () => {
          if (!can(get().role, "settings.manage")) return;
          applyCatalog({});
          set({ catalog: {} });
          audit("Document catalog reset to defaults", "catalog");
        },

        markRead: (id) =>
          set((s) => ({ notifications: s.notifications.map((n) => (!id || n.id === id ? { ...n, read: true } : n)) })),
      };
    },
    {
      name: "regisync-demo-v1",
      version: 1,
      storage: throttledStorage,
      partialize: (s) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { role, hydrated, focusRequestId, previewOpen, presentation, ...rest } = s;
        return Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== "function")) as Partial<Store>;
      },
      onRehydrateStorage: () => (state) => {
        applyCatalog(state?.catalog ?? {});
        state?.ensureSeeded();
        useStore.setState({ hydrated: true });
      },
    },
  ),
);

export const selectRequest = (id: string | null) => (s: Store) => (id ? s.requests.find((r) => r.id === id) : undefined);
