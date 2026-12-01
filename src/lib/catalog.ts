import type {
  DocTypeConfig,
  DocTypeId,
  IssueCategory,
  PaymentMethod,
  QACheckId,
  Stage,
  ExceptionState,
  PrintStatus,
} from "./types";

/**
 * Configurable document catalog. Fees, turnaround and requirements are
 * SYNTHETIC demonstration assumptions — not official university values.
 */
export const DOC_TYPES: Record<DocTypeId, DocTypeConfig> = {
  CTC: {
    id: "CTC",
    name: "Certified True Copy of Grades",
    short: "CTC Grades",
    fee: 100,
    processingFee: 30,
    requirements: ["Valid school ID", "Cleared account"],
    method: "automated",
    automationEligible: true,
    turnaroundDays: 2,
    pages: 2,
    verification: ["identity", "completeness", "accuracy", "payment", "format"],
    certification: { required: true, drySeal: true, signatory: "Registrar-in-charge" },
    notes:
      "Primary automation candidate identified in the office interview. Generated from digital grade records.",
  },
  COR: {
    id: "COR",
    name: "Certificate of Registration",
    short: "COR",
    fee: 50,
    processingFee: 20,
    requirements: ["Enrollment record for the term"],
    method: "automated",
    automationEligible: true,
    turnaroundDays: 1,
    pages: 1,
    verification: ["identity", "completeness", "payment", "format"],
    certification: { required: true, drySeal: false, signatory: "Registration officer" },
    notes: "Template-based; eligible for automated generation and printing.",
  },
  COE: {
    id: "COE",
    name: "Certificate of Enrollment",
    short: "COE",
    fee: 60,
    processingFee: 20,
    requirements: ["Currently enrolled"],
    method: "automated",
    automationEligible: true,
    turnaroundDays: 1,
    pages: 1,
    verification: ["identity", "completeness", "payment", "format"],
    certification: { required: true, drySeal: true, signatory: "Registration officer" },
    notes: "Template-based certification.",
  },
  TOR: {
    id: "TOR",
    name: "Transcript of Records",
    short: "TOR",
    fee: 150,
    processingFee: 50,
    requirements: ["Clearance", "Request letter (for alumni)", "1x1 photo"],
    method: "manual",
    automationEligible: false,
    turnaroundDays: 7,
    pages: 3,
    verification: ["identity", "completeness", "accuracy", "payment", "format", "signatory"],
    certification: { required: true, drySeal: true, signatory: "University Registrar" },
    notes:
      "Manual workflow — legacy records may require retrieval and encoding before preparation.",
  },
  COG: {
    id: "COG",
    name: "Certificate of Graduation",
    short: "Cert. Graduation",
    fee: 100,
    processingFee: 30,
    requirements: ["Graduation evaluation completed", "Clearance"],
    method: "manual",
    automationEligible: false,
    turnaroundDays: 3,
    pages: 1,
    verification: ["identity", "completeness", "accuracy", "payment", "signatory"],
    certification: { required: true, drySeal: true, signatory: "University Registrar" },
    notes: "Depends on graduation evaluation; prepared manually.",
  },
  DIP: {
    id: "DIP",
    name: "Diploma",
    short: "Diploma",
    fee: 300,
    processingFee: 50,
    requirements: ["Board approval of graduation", "Clearance", "Valid ID"],
    method: "manual",
    automationEligible: false,
    turnaroundDays: 14,
    pages: 1,
    verification: ["identity", "completeness", "accuracy", "payment", "signatory"],
    certification: { required: true, drySeal: true, signatory: "University President & Registrar" },
    notes: "Never auto-printed. Prepared on security paper with multiple signatories.",
  },
  CERT: {
    id: "CERT",
    name: "Other Academic Certification",
    short: "Certification",
    fee: 80,
    processingFee: 20,
    requirements: ["Purpose statement"],
    method: "manual",
    automationEligible: false,
    turnaroundDays: 3,
    pages: 1,
    verification: ["identity", "completeness", "accuracy", "payment"],
    certification: { required: true, drySeal: true, signatory: "Registrar-in-charge" },
    notes: "Custom content (e.g., GWA, units earned, medium of instruction).",
  },
};

export const DOC_TYPE_IDS = Object.keys(DOC_TYPES) as DocTypeId[];

/** Pristine copy used to reset configurable catalog values. */
export const DEFAULT_DOC_TYPES: Record<DocTypeId, DocTypeConfig> = JSON.parse(JSON.stringify(DOC_TYPES));

export type CatalogPatch = Partial<Pick<DocTypeConfig, "fee" | "processingFee" | "turnaroundDays" | "automationEligible">>;

/** Applies persisted admin overrides onto the live catalog. */
export function applyCatalog(overrides: Partial<Record<DocTypeId, CatalogPatch>>) {
  for (const id of DOC_TYPE_IDS) {
    Object.assign(DOC_TYPES[id], DEFAULT_DOC_TYPES[id], overrides[id] ?? {});
    DOC_TYPES[id].method = DOC_TYPES[id].automationEligible ? "automated" : "manual";
  }
}

export const STAGES: Stage[] = [
  "received",
  "awaiting_payment",
  "payment_verified",
  "preparation",
  "quality",
  "certification",
  "ready",
  "released",
];

export const STAGE_LABEL: Record<Stage, string> = {
  received: "Request Received",
  awaiting_payment: "Awaiting Payment",
  payment_verified: "Payment Verified",
  preparation: "Document Preparation",
  quality: "Quality Verification",
  certification: "Certification",
  ready: "Ready for Pickup",
  released: "Released",
};

export const STAGE_SHORT: Record<Stage, string> = {
  received: "Received",
  awaiting_payment: "Payment",
  payment_verified: "Verified",
  preparation: "Preparation",
  quality: "Quality",
  certification: "Certification",
  ready: "Ready",
  released: "Released",
};

export const EXCEPTION_LABEL: Record<ExceptionState, string> = {
  on_hold: "On Hold",
  correction: "Requires Correction",
  reprint: "Requires Reprint",
  cancelled: "Cancelled",
};

export const PRINT_LABEL: Record<PrintStatus, string> = {
  queued: "Queued",
  preparing: "Preparing",
  printing: "Printing",
  printed: "Printed",
  failed: "Failed",
  reprint: "Requires Reprint",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  gcash: "GCash",
  maya: "Maya",
  bank: "Bank transfer",
  cashier: "Cashier (on-site)",
};

export const QA_CHECK_LABEL: Record<QACheckId, { label: string; hint: string }> = {
  identity: { label: "Student information", hint: "Name, ID and program match the record" },
  completeness: { label: "Completeness", hint: "All required sections and terms are present" },
  accuracy: { label: "Accuracy", hint: "Grades, units and dates match the source record" },
  payment: { label: "Payment confirmed", hint: "Linked payment is verified by the cashier" },
  format: { label: "Format & layout", hint: "Template, margins and watermark are correct" },
  signatory: { label: "Signatory routing", hint: "Correct signatories identified for certification" },
};

export const ISSUE_LABEL: Record<IssueCategory, string> = {
  incomplete_requirements: "Incomplete requirements",
  payment_delay: "Payment verification delay",
  printing_problem: "Printing problem",
  document_correction: "Document correction",
  certification_delay: "Certification delay",
  missed_appointment: "Missed appointment",
  processing_delay: "Processing delay",
  other: "Other documented issue",
};

export const PROGRAMS = [
  "BS Industrial Engineering",
  "BS Mechanical Engineering",
  "BS Electrical Engineering",
  "BS Civil Engineering",
  "BS Computer Engineering",
  "BS Electronics Engineering",
  "BS Chemical Engineering",
  "BS Architecture",
  "BS Information Technology",
  "BS Computer Science",
];

export const PURPOSES = [
  "Scholarship application",
  "Employment",
  "Transfer",
  "Board examination",
  "Graduate school application",
  "Personal copy",
  "Internship requirement",
];

export function feeBreakdown(docType: DocTypeId, copies: number, rush = false) {
  const d = DOC_TYPES[docType];
  const items = [
    { label: `${d.short} × ${copies}`, amount: d.fee * copies },
    { label: "Processing & documentary stamp", amount: d.processingFee },
  ];
  if (rush) items.push({ label: "Priority handling", amount: 50 });
  return items;
}

export const peso = (n: number) =>
  "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
