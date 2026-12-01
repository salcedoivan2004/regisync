import { describe, expect, it } from "vitest";
import { checkClaim, checkPaymentCreation, checkPaymentVerification, checkTransition } from "@/lib/workflow";
import type { DocRequest, Payment, PrintJob } from "@/lib/types";

const base = (over: Partial<DocRequest> = {}): DocRequest => ({
  id: "RQ-1", studentId: "SYN-1", studentAlias: "X", program: "P", yearLevel: "1", docType: "CTC", copies: 1, purpose: "x",
  requestedAt: "", appointment: { date: "2026-12-02", session: "AM" }, window: 2, assignee: "a", stage: "received",
  exception: null, priority: "normal", expectedRelease: "", stageTimes: {}, history: [],
  qa: { checks: {}, result: "pending", rework: [] }, ...over,
});
const pay = (status: Payment["status"]): Payment => ({ id: "P", ref: "R", requestId: "RQ-1", amount: 1, breakdown: [], method: "gcash", status, createdAt: "", reconciled: false });
const job = (status: PrintJob["status"]): PrintJob => ({ id: "J", requestId: "RQ-1", status, priority: "normal", progress: 0, attempts: 0, pages: 1, createdAt: "", updatedAt: "" });
const ALL_CTC = { identity: true, completeness: true, accuracy: true, payment: true, format: true };

describe("workflow prerequisites", () => {
  it("cannot skip stages", () => {
    expect(checkTransition(base(), "preparation", { role: "registrar" }).ok).toBe(false);
  });
  it("cannot bypass payment verification", () => {
    const r = base({ stage: "awaiting_payment" });
    expect(checkTransition(r, "payment_verified", { role: "registrar", payment: pay("pending") }).ok).toBe(false);
    expect(checkTransition(r, "payment_verified", { role: "registrar", payment: pay("verified") }).ok).toBe(true);
  });
  it("automated documents need a printed job before QA", () => {
    const r = base({ stage: "preparation" });
    expect(checkTransition(r, "quality", { role: "registrar", payment: pay("verified"), printJob: job("printing") }).ok).toBe(false);
    expect(checkTransition(r, "quality", { role: "registrar", payment: pay("verified"), printJob: job("printed") }).ok).toBe(true);
  });
  it("manual documents need manual preparation flag", () => {
    const r = base({ stage: "preparation", docType: "TOR" });
    expect(checkTransition(r, "quality", { role: "registrar" }).ok).toBe(false);
    expect(checkTransition({ ...r, manualPrepared: true }, "quality", { role: "registrar" }).ok).toBe(true);
  });
  it("legacy TOR is never automated even with a printed job", () => {
    const r = base({ stage: "preparation", docType: "TOR", legacyRecord: true });
    expect(checkTransition(r, "quality", { role: "registrar", printJob: job("printed") }).ok).toBe(false);
  });
  it("QA requires every mandatory check and approval", () => {
    const r = base({ stage: "quality", qa: { checks: { identity: true }, result: "approved", rework: [] } });
    expect(checkTransition(r, "certification", { role: "registrar" }).ok).toBe(false);
    const full = base({ stage: "quality", qa: { checks: ALL_CTC, result: "approved", rework: [] } });
    expect(checkTransition(full, "certification", { role: "registrar" }).ok).toBe(true);
  });
  it("dry seal is enforced when required", () => {
    const r = base({ stage: "certification", certification: { by: "x", at: "", drySeal: false } });
    expect(checkTransition(r, "ready", { role: "registrar" }).ok).toBe(false);
    expect(checkTransition({ ...r, certification: { by: "x", at: "", drySeal: true } }, "ready", { role: "registrar" }).ok).toBe(true);
  });
  it("exceptions block forward movement", () => {
    expect(checkTransition(base({ exception: "on_hold" }), "awaiting_payment", { role: "registrar" }).ok).toBe(false);
  });
});

describe("separation of duties", () => {
  it("registrar cannot verify payments", () => {
    expect(checkPaymentVerification(pay("pending"), "registrar").ok).toBe(false);
    expect(checkPaymentVerification(pay("pending"), "cashier").ok).toBe(true);
  });
  it("cashier cannot approve QA", () => {
    const full = base({ stage: "quality", qa: { checks: ALL_CTC, result: "approved", rework: [] } });
    expect(checkTransition(full, "certification", { role: "cashier" }).ok).toBe(false);
  });
  it("supervisor cannot release documents", () => {
    const r = base({ stage: "ready", claim: { token: "T", issuedAt: "", status: "used", idVerified: true } });
    expect(checkTransition(r, "released", { role: "supervisor" }).ok).toBe(false);
  });
});

describe("duplicate prevention", () => {
  it("prevents duplicate payment verification", () => {
    expect(checkPaymentVerification(pay("verified"), "cashier").ok).toBe(false);
  });
  it("prevents duplicate payment creation", () => {
    expect(checkPaymentCreation(base({ stage: "awaiting_payment" }), pay("pending")).ok).toBe(false);
    expect(checkPaymentCreation(base({ stage: "awaiting_payment" }), pay("failed")).ok).toBe(true);
  });
  it("claim token cannot be reused", () => {
    const r = base({ stage: "ready", claim: { token: "T", issuedAt: "", status: "active" } });
    expect(checkClaim(r, "T").ok).toBe(true);
    expect(checkClaim({ ...r, claim: { ...r.claim!, status: "used" } }, "T").ok).toBe(false);
    expect(checkClaim(r, "WRONG").ok).toBe(false);
  });
  it("release requires used token + verified identity", () => {
    const r = base({ stage: "ready", claim: { token: "T", issuedAt: "", status: "active" } });
    expect(checkTransition(r, "released", { role: "registrar" }).ok).toBe(false);
    expect(checkTransition({ ...r, claim: { ...r.claim!, status: "used", idVerified: true } }, "released", { role: "registrar" }).ok).toBe(true);
  });
});
