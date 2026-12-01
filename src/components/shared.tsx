"use client";

import { toast } from "sonner";
import { useMemo } from "react";
import { DOC_TYPES, EXCEPTION_LABEL, PAYMENT_METHOD_LABEL, PRINT_LABEL, STAGE_LABEL, STAGE_SHORT } from "@/lib/catalog";
import { can, type Permission } from "@/lib/roles";
import { useStore } from "@/lib/store";
import type { DocRequest, ExceptionState, PaymentMethod, PaymentStatus, PrintStatus, Stage } from "@/lib/types";
import type { Check } from "@/lib/workflow";
import { Badge, type Tone } from "./ui/primitives";

export function useCan(p: Permission) {
  const role = useStore((s) => s.role);
  return can(role, p);
}

/** Runs a store action and surfaces its validation result as a toast. */
export function report(c: Check, success?: string) {
  if (c.ok) {
    if (success) toast.success(success);
  } else toast.error("Action blocked", { description: c.reason });
  return c.ok;
}

export const STAGE_TONE: Record<Stage, Tone> = {
  received: "neutral",
  awaiting_payment: "warning",
  payment_verified: "info",
  preparation: "plum",
  quality: "accent",
  certification: "info",
  ready: "success",
  released: "neutral",
};

export const STAGE_COLOR: Record<Stage, string> = {
  received: "var(--c7)",
  awaiting_payment: "var(--c4)",
  payment_verified: "var(--c2)",
  preparation: "var(--c5)",
  quality: "var(--c1)",
  certification: "var(--c6)",
  ready: "var(--c3)",
  released: "var(--ink-4)",
};

export function StageBadge({ stage, short }: { stage: Stage; short?: boolean }) {
  return (
    <Badge tone={STAGE_TONE[stage]} dot>
      {short ? STAGE_SHORT[stage] : STAGE_LABEL[stage]}
    </Badge>
  );
}

export function ExceptionBadge({ ex }: { ex: ExceptionState | null }) {
  if (!ex) return null;
  return <Badge tone={ex === "cancelled" ? "neutral" : ex === "on_hold" ? "warning" : "danger"}>{EXCEPTION_LABEL[ex]}</Badge>;
}

const PAY_TONE: Record<PaymentStatus, Tone> = { pending: "warning", verified: "success", failed: "danger", cancelled: "neutral" };
export function PaymentBadge({ status }: { status?: PaymentStatus }) {
  if (!status) return <Badge>Unpaid</Badge>;
  return (
    <Badge tone={PAY_TONE[status]} dot>
      {status[0].toUpperCase() + status.slice(1)}
    </Badge>
  );
}

const PRINT_TONE: Record<PrintStatus, Tone> = { queued: "neutral", preparing: "info", printing: "accent", printed: "success", failed: "danger", reprint: "warning" };
export function PrintBadge({ status }: { status: PrintStatus }) {
  return (
    <Badge tone={PRINT_TONE[status]} dot>
      {PRINT_LABEL[status]}
    </Badge>
  );
}

export function MethodLabel({ m }: { m: PaymentMethod }) {
  const color = { gcash: "#2f6fd6", maya: "#1a9e63", bank: "var(--ink-2)", cashier: "var(--amber)" }[m];
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-2">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {PAYMENT_METHOD_LABEL[m]}
    </span>
  );
}

export function DocChip({ req }: { req: Pick<DocRequest, "docType" | "copies"> }) {
  const d = DOC_TYPES[req.docType];
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-ink">
      <span className="rounded-md bg-[color-mix(in_oklab,var(--ink)_8%,transparent)] px-1.5 py-px font-mono text-[10.5px] font-semibold text-ink-2">{d.id}</span>
      {d.short}
      {req.copies > 1 && <span className="text-ink-3">×{req.copies}</span>}
    </span>
  );
}

/** Active (non-historical) operational requests. */
export function useActiveRequests() {
  const requests = useStore((s) => s.requests);
  return useMemo(() => requests.filter((r) => !r.historical), [requests]);
}

export function usePaymentFor(req?: DocRequest) {
  return useStore((s) => (req?.paymentId ? s.payments.find((p) => p.id === req.paymentId) : undefined));
}

export function useJobFor(req?: DocRequest) {
  return useStore((s) => (req?.printJobId ? s.printJobs.find((p) => p.id === req.printJobId) : undefined));
}

export function PageHeader({ eyebrow, title, italic, description, actions }: { eyebrow: string; title: string; italic?: string; description?: string; actions?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="mt-1.5 text-[28px] font-semibold leading-[1.1] tracking-[-0.025em] text-ink sm:text-[34px]">
          {title} {italic && <span className="display font-normal italic text-accent">{italic}</span>}
        </h1>
        {description && <p className="mt-2 max-w-[680px] text-[13.5px] leading-relaxed text-ink-3">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
