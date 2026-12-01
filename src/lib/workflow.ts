import { DOC_TYPES, STAGES, STAGE_LABEL } from "./catalog";
import { can } from "./roles";
import type { DocRequest, Payment, PrintJob, Role, Stage } from "./types";

export type Check = { ok: true } | { ok: false; reason: string };

export interface TransitionContext {
  role: Role;
  payment?: Payment;
  printJob?: PrintJob;
}

export const stageIndex = (s: Stage) => STAGES.indexOf(s);
export const nextStage = (s: Stage): Stage | null => STAGES[stageIndex(s) + 1] ?? null;

/** Mandatory QA checks for a request (document-type specific). */
export function requiredChecks(req: DocRequest) {
  return DOC_TYPES[req.docType].verification;
}

export function qaComplete(req: DocRequest) {
  return requiredChecks(req).every((c) => req.qa.checks[c] === true);
}

export function isPrepared(req: DocRequest, printJob?: PrintJob) {
  const auto = DOC_TYPES[req.docType].automationEligible && !req.legacyRecord;
  if (auto) return printJob?.status === "printed";
  return req.manualPrepared === true;
}

export function usesAutomation(req: DocRequest) {
  return DOC_TYPES[req.docType].automationEligible && !req.legacyRecord;
}

/**
 * Validates a single-step forward transition. Every prerequisite is enforced
 * here so no UI path (drag-and-drop, buttons, presentation mode) can bypass
 * payment verification, quality assurance, certification or release checks.
 */
export function checkTransition(req: DocRequest, to: Stage, ctx: TransitionContext): Check {
  if (req.exception === "cancelled") return { ok: false, reason: "Request is cancelled." };
  if (req.stage === "released") return { ok: false, reason: "Request has already been released." };
  if (req.exception) {
    return { ok: false, reason: `Resolve the “${req.exception.replace("_", " ")}” exception first.` };
  }
  const expected = nextStage(req.stage);
  if (to !== expected) {
    if (stageIndex(to) <= stageIndex(req.stage)) {
      return { ok: false, reason: "Backward moves are recorded as exceptions (correction / reprint), not stage changes." };
    }
    return {
      ok: false,
      reason: `Stages cannot be skipped. Next required stage is “${expected ? STAGE_LABEL[expected] : "—"}”.`,
    };
  }

  switch (to) {
    case "awaiting_payment":
      if (!can(ctx.role, "request.advance")) return deny(ctx.role, "assess fees");
      return { ok: true };
    case "payment_verified":
      if (!ctx.payment) return { ok: false, reason: "No payment has been submitted for this request." };
      if (ctx.payment.status !== "verified")
        return { ok: false, reason: "Payment must be verified by the Cashier's Office before processing." };
      return { ok: true };
    case "preparation":
      if (!can(ctx.role, "request.advance")) return deny(ctx.role, "start preparation");
      if (ctx.payment?.status !== "verified") return { ok: false, reason: "Payment is not verified." };
      return { ok: true };
    case "quality":
      if (!can(ctx.role, "request.advance")) return deny(ctx.role, "forward to quality verification");
      if (!isPrepared(req, ctx.printJob))
        return {
          ok: false,
          reason: usesAutomation(req)
            ? "The automated print job must finish printing first."
            : "Mark the manual preparation as complete first.",
        };
      return { ok: true };
    case "certification":
      if (!can(ctx.role, "qa.review")) return deny(ctx.role, "approve quality verification");
      if (req.qa.result !== "approved" || !qaComplete(req))
        return { ok: false, reason: "All mandatory QA checks must pass and the document must be approved." };
      return { ok: true };
    case "ready": {
      if (!can(ctx.role, "certify")) return deny(ctx.role, "certify documents");
      const cfg = DOC_TYPES[req.docType].certification;
      if (!req.certification) return { ok: false, reason: "Certification has not been completed." };
      if (cfg.drySeal && !req.certification.drySeal)
        return { ok: false, reason: "Dry seal is required for this document type." };
      return { ok: true };
    }
    case "released":
      if (!can(ctx.role, "release")) return deny(ctx.role, "release documents");
      if (!req.claim) return { ok: false, reason: "No claim slip has been issued." };
      if (req.claim.status !== "used" || !req.claim.idVerified)
        return { ok: false, reason: "Claim token must be verified together with identity before release." };
      return { ok: true };
    default:
      return { ok: false, reason: "Unknown stage." };
  }
}

function deny(role: Role, what: string): Check {
  return { ok: false, reason: `Your role (${role}) is not authorized to ${what}.` };
}

/** Validates a claim token presented at the release window. */
export function checkClaim(req: DocRequest | undefined, token: string): Check {
  if (!req) return { ok: false, reason: "Token does not match any transaction." };
  if (!req.claim || req.claim.token !== token) return { ok: false, reason: "Invalid claim token." };
  if (req.claim.status === "used") return { ok: false, reason: "Token already used — document was released." };
  if (req.claim.status === "void") return { ok: false, reason: "Token has been voided." };
  if (req.stage !== "ready") return { ok: false, reason: "Document is not yet ready for pickup." };
  return { ok: true };
}

/** Duplicate-payment guard: a request may have at most one non-failed payment. */
export function checkPaymentCreation(req: DocRequest, existing?: Payment): Check {
  if (req.exception === "cancelled") return { ok: false, reason: "Request is cancelled." };
  if (existing && (existing.status === "pending" || existing.status === "verified"))
    return { ok: false, reason: "A payment for this request already exists." };
  if (stageIndex(req.stage) > stageIndex("awaiting_payment"))
    return { ok: false, reason: "Request is already paid." };
  return { ok: true };
}

export function checkPaymentVerification(payment: Payment | undefined, role: Role): Check {
  if (!can(role, "payment.verify")) return deny(role, "verify payments");
  if (!payment) return { ok: false, reason: "Payment not found." };
  if (payment.status === "verified") return { ok: false, reason: "Payment already verified (duplicate prevented)." };
  if (payment.status !== "pending") return { ok: false, reason: `Payment is ${payment.status}.` };
  return { ok: true };
}

/** Synthetic claim token — random, carries no student information. */
export function makeClaimToken(rand: () => number = Math.random) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 12; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
  return `RS-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
