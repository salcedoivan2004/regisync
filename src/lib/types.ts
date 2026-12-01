/**
 * REGISYNC domain model.
 * All records are SYNTHETIC — no real student, employee or payment data is used.
 */

export type Role = "registrar" | "cashier" | "supervisor" | "admin";

export type DocTypeId = "CTC" | "COR" | "TOR" | "COE" | "COG" | "DIP" | "CERT";

export type Stage =
  | "received"
  | "awaiting_payment"
  | "payment_verified"
  | "preparation"
  | "quality"
  | "certification"
  | "ready"
  | "released";

export type ExceptionState = "on_hold" | "correction" | "reprint" | "cancelled";

export type Session = "AM" | "PM";

export type PaymentMethod = "gcash" | "maya" | "bank" | "cashier";
export type PaymentStatus = "pending" | "verified" | "failed" | "cancelled";

export type PrintStatus =
  | "queued"
  | "preparing"
  | "printing"
  | "printed"
  | "failed"
  | "reprint";

export type QACheckId =
  | "identity"
  | "completeness"
  | "accuracy"
  | "payment"
  | "format"
  | "signatory";

export interface DocTypeConfig {
  id: DocTypeId;
  name: string;
  short: string;
  /** Synthetic fee in PHP per copy. */
  fee: number;
  /** Synthetic fixed processing / documentary stamp fee. */
  processingFee: number;
  requirements: string[];
  method: "automated" | "manual";
  automationEligible: boolean;
  turnaroundDays: number;
  pages: number;
  /** QA checks that must pass. */
  verification: QACheckId[];
  certification: { required: boolean; drySeal: boolean; signatory: string };
  notes: string;
}

export interface Activity {
  at: string;
  actor: string;
  role: Role | "student" | "system";
  action: string;
  detail?: string;
}

export interface QARecord {
  checks: Partial<Record<QACheckId, boolean>>;
  result: "pending" | "approved" | "rejected";
  reviewer?: string;
  reviewedAt?: string;
  remarks?: string;
  rework: { at: string; reason: string; by: string }[];
}

export interface ClaimInfo {
  token: string;
  issuedAt: string;
  status: "active" | "used" | "void";
  claimedAt?: string;
  claimedBy?: "self" | "representative";
  representativeName?: string;
  idVerified?: boolean;
  releasedBy?: string;
}

export interface DocRequest {
  id: string;
  studentId: string;
  studentAlias: string;
  program: string;
  yearLevel: string;
  docType: DocTypeId;
  copies: number;
  purpose: string;
  requestedAt: string;
  appointment: { date: string; session: Session };
  window: number;
  assignee: string;
  stage: Stage;
  exception: ExceptionState | null;
  priority: "normal" | "rush";
  expectedRelease: string;
  stageTimes: Partial<Record<Stage, string>>;
  history: Activity[];
  paymentId?: string;
  printJobId?: string;
  manualPrepared?: boolean;
  legacyRecord?: boolean;
  qa: QARecord;
  certification?: { by: string; at: string; drySeal: boolean };
  claim?: ClaimInfo;
  feedbackId?: string;
  /** Historical seed records keep compact histories. */
  historical?: boolean;
}

export interface Payment {
  id: string;
  ref: string;
  requestId: string;
  amount: number;
  breakdown: { label: string; amount: number }[];
  method: PaymentMethod;
  status: PaymentStatus;
  createdAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
  receiptNo?: string;
  reconciled: boolean;
  failureReason?: string;
}

export interface PrintJob {
  id: string;
  requestId: string;
  status: PrintStatus;
  priority: "normal" | "rush";
  progress: number;
  attempts: number;
  pages: number;
  createdAt: string;
  updatedAt: string;
  batchId?: string;
  failureReason?: string;
  reprintAuthorizedBy?: string;
}

export type IssueCategory =
  | "incomplete_requirements"
  | "payment_delay"
  | "printing_problem"
  | "document_correction"
  | "certification_delay"
  | "missed_appointment"
  | "processing_delay"
  | "other";

export interface IssueRecord {
  id: string;
  category: IssueCategory;
  at: string;
  window: number;
  requestId?: string;
  note: string;
  recordedBy: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  role: Role | "student" | "system";
  action: string;
  target: string;
  detail?: string;
}

export interface AppNotification {
  id: string;
  at: string;
  title: string;
  body: string;
  tone: "info" | "success" | "warning" | "danger";
  audience: Role | "all" | "student";
  requestId?: string;
  read: boolean;
}

export interface Appointment {
  id: string;
  date: string;
  session: Session;
  kind: "appointment" | "walkin";
  requestId?: string;
  status: "booked" | "served" | "no_show" | "cancelled" | "rescheduled";
}

export interface WindowConfig {
  id: number;
  label: string;
  personnel: string;
  focus: string;
  /** Configurable assumption: documents the window can process per day. */
  dailyCapacity: number;
  backOffice: { task: string; hoursPerDay: number }[];
}

export interface Feedback {
  id: string;
  requestId: string;
  rating: number;
  speed: number;
  clarity: number;
  comment: string;
  at: string;
}

export interface FishboneCause {
  id: string;
  category: string;
  text: string;
  status: "hypothetical" | "under_review" | "validated";
  evidence: string;
}

export interface FishboneState {
  problem: string;
  categories: string[];
  causes: FishboneCause[];
  positions: Record<string, { x: number; y: number }>;
}

export interface CapacitySettings {
  amCapacity: number;
  pmCapacity: number;
  printersAvailable: number;
  pagesPerMinute: number;
}
