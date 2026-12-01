import type { Role } from "./types";

export type Permission =
  | "request.view"
  | "request.advance"
  | "request.exception"
  | "payment.view"
  | "payment.verify"
  | "payment.reconcile"
  | "print.manage"
  | "print.authorizeReprint"
  | "qa.review"
  | "certify"
  | "release"
  | "logbook.view"
  | "appointments.configure"
  | "workload.configure"
  | "analytics.record"
  | "analytics.view"
  | "reports.view"
  | "settings.manage"
  | "demo.reset";

/**
 * Separation of duties: cashier verifies payments but cannot approve,
 * certify or release documents; registrar handles documents but cannot
 * verify payments; supervisor sees cross-department summaries and
 * authorizes exceptions (reprints, capacity) without day-to-day processing.
 */
export const PERMISSIONS: Record<Role, Permission[]> = {
  registrar: [
    "request.view",
    "request.advance",
    "request.exception",
    "payment.view",
    "print.manage",
    "qa.review",
    "certify",
    "release",
    "logbook.view",
    "analytics.record",
    "analytics.view",
    "reports.view",
    "demo.reset",
  ],
  cashier: [
    "request.view",
    "payment.view",
    "payment.verify",
    "payment.reconcile",
    "analytics.record",
    "reports.view",
    "demo.reset",
  ],
  supervisor: [
    "request.view",
    "request.exception",
    "payment.view",
    "print.authorizeReprint",
    "logbook.view",
    "appointments.configure",
    "workload.configure",
    "analytics.record",
    "analytics.view",
    "reports.view",
    "demo.reset",
  ],
  admin: [
    "request.view",
    "payment.view",
    "logbook.view",
    "appointments.configure",
    "workload.configure",
    "analytics.view",
    "reports.view",
    "settings.manage",
    "demo.reset",
  ],
};

export function can(role: Role, p: Permission) {
  return PERMISSIONS[role].includes(p);
}

export const ROLE_META: Record<Role, { label: string; persona: string; office: string }> = {
  registrar: { label: "Registrar Staff", persona: "R. Dela Cruz (synthetic)", office: "Registration Services" },
  cashier: { label: "Cashier", persona: "C. Mendoza (synthetic)", office: "Cashier's Office" },
  supervisor: { label: "Supervisor", persona: "S. Villanueva (synthetic)", office: "Office of the Registrar" },
  admin: { label: "System Admin", persona: "A. Ramos (synthetic)", office: "ICT Services" },
};

export interface ModuleDef {
  href: string;
  label: string;
  group: "Operations" | "Fulfillment" | "Capacity" | "Quality" | "Insight" | "System";
  roles: Role[];
  icon: string;
  description: string;
}

const ALL: Role[] = ["registrar", "cashier", "supervisor", "admin"];

export const MODULES: ModuleDef[] = [
  { href: "/command-center", label: "Command Center", group: "Operations", roles: ALL, icon: "radar", description: "Live operational overview" },
  { href: "/fulfillment", label: "Document Fulfillment", group: "Fulfillment", roles: ALL, icon: "kanban", description: "Pipeline, requests and releasing" },
  { href: "/payments", label: "Payments & Transactions", group: "Fulfillment", roles: ["cashier", "supervisor", "admin", "registrar"], icon: "wallet", description: "Cashier verification & reconciliation" },
  { href: "/print-center", label: "Automated Print Center", group: "Fulfillment", roles: ["registrar", "supervisor", "admin"], icon: "printer", description: "Automated production queue" },
  { href: "/quality-assurance", label: "Quality Assurance", group: "Fulfillment", roles: ["registrar", "supervisor", "admin"], icon: "scan", description: "Inspection & certification" },
  { href: "/appointments", label: "Appointments & Capacity", group: "Capacity", roles: ["registrar", "supervisor", "admin"], icon: "calendar", description: "Session capacity monitoring" },
  { href: "/workload", label: "Workload Management", group: "Capacity", roles: ["registrar", "supervisor", "admin"], icon: "layers", description: "Windows 1–7 workload" },
  { href: "/logbook", label: "Digital Logbook", group: "Capacity", roles: ["registrar", "supervisor", "admin"], icon: "book", description: "Transaction register" },
  { href: "/analytics", label: "Quality Control Analytics", group: "Quality", roles: ["registrar", "supervisor", "admin"], icon: "chart", description: "Seven basic QC tools" },
  { href: "/lab", label: "Process Improvement Lab", group: "Quality", roles: ALL, icon: "flask", description: "Comparative process simulation" },
  { href: "/student-preview", label: "Student Experience Preview", group: "Insight", roles: ALL, icon: "phone", description: "Proposed student-facing flow" },
  { href: "/reports", label: "Reports", group: "Insight", roles: ALL, icon: "file", description: "Consolidated exports" },
  { href: "/settings", label: "Settings", group: "System", roles: ALL, icon: "settings", description: "Catalog, capacity & demo data" },
];

export function canAccessPath(role: Role, pathname: string) {
  const mod = MODULES.find((m) => pathname === m.href || pathname.startsWith(m.href + "/"));
  if (!mod) return true;
  return mod.roles.includes(role);
}

export const ROLES: Role[] = ["registrar", "cashier", "supervisor", "admin"];
export function isRole(x: unknown): x is Role {
  return typeof x === "string" && (ROLES as string[]).includes(x);
}
