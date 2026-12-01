"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, BadgeCheck, Hourglass, Printer, ScanSearch, Stamp, Ticket, Wallet, Smartphone, ShieldAlert, ClipboardCheck } from "lucide-react";
import { DOC_TYPES } from "@/lib/catalog";
import { can } from "@/lib/roles";
import { useStore } from "@/lib/store";
import type { DocRequest } from "@/lib/types";
import { usesAutomation } from "@/lib/workflow";
import { report, useJobFor, usePaymentFor } from "../shared";
import { Button } from "../ui/primitives";

/**
 * Context-aware primary action for a request, respecting the current role.
 * Every action is still validated by the store's workflow guard.
 */
export function NextAction({ req, size = "sm", onDone }: { req: DocRequest; size?: "sm" | "md"; onDone?: () => void }) {
  const role = useStore((s) => s.role);
  const router = useRouter();
  const pay = usePaymentFor(req);
  const job = useJobFor(req);
  const s = useStore.getState;
  const openPreview = useStore((st) => st.openPreview);
  const openRequest = useStore((st) => st.openRequest);
  const auto = usesAutomation(req);

  const btn = (label: string, icon: React.ReactNode, fn: () => void, variant: "primary" | "accent" | "glass" | "success" = "primary", disabled = false) => (
    <Button
      size={size}
      variant={variant}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        fn();
        onDone?.();
      }}
    >
      {icon}
      {label}
    </Button>
  );
  const waiting = (label: string) => (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-3">
      <Hourglass size={13} /> {label}
    </span>
  );

  if (req.exception === "cancelled") return waiting("Cancelled");
  if (req.exception === "on_hold") return waiting("On hold — resolve to continue");

  switch (req.stage) {
    case "received":
      return can(role, "request.advance") ? btn("Assess fees", <Wallet size={14} />, () => report(s().assessFees(req.id), "Fees assessed — awaiting payment")) : waiting("Awaiting registrar assessment");
    case "awaiting_payment":
      if (!pay || pay.status === "failed" || pay.status === "cancelled")
        return btn("Student pays (preview)", <Smartphone size={14} />, () => openPreview(req.id), "glass");
      if (can(role, "payment.verify")) return btn("Verify payment", <BadgeCheck size={14} />, () => report(s().verifyPayment(pay.id), "Payment verified — registrar notified"), "success");
      return waiting("Awaiting cashier verification");
    case "payment_verified":
      return can(role, "request.advance") ? btn("Start preparation", <ArrowRight size={14} />, () => report(s().advance(req.id, "preparation"), "Preparation started")) : waiting("Queued for registrar");
    case "preparation":
      if (!can(role, "request.advance") && !can(role, "print.authorizeReprint")) return waiting("In preparation");
      if (auto) {
        if (!job) return can(role, "print.manage") ? btn("Add to print queue", <Printer size={14} />, () => report(s().queuePrint(req.id), "Added to automated print queue")) : waiting("Awaiting print queue");
        if (job.status === "queued") return can(role, "print.manage") ? btn("Print now", <Printer size={14} />, () => report(s().startPrint(job.id), "Print job started"), "accent") : waiting("Queued for printing");
        if (job.status === "preparing" || job.status === "printing") return waiting(`${job.status === "preparing" ? "Rendering" : "Printing"} ${Math.round(job.progress)}%`);
        if (job.status === "failed" || job.status === "reprint")
          return can(role, "print.authorizeReprint") ? btn("Authorize reprint", <ShieldAlert size={14} />, () => report(s().authorizeReprint(job.id), "Reprint authorized"), "accent") : waiting("Awaiting supervisor reprint authorization");
        return can(role, "request.advance") ? btn("Forward to QA", <ScanSearch size={14} />, () => report(s().advance(req.id, "quality"), "Forwarded to quality verification")) : waiting("Printed");
      }
      if (!can(role, "request.advance")) return waiting("Manual preparation");
      if (!req.manualPrepared) return btn(req.legacyRecord ? "Mark retrieved & prepared" : "Mark prepared", <ClipboardCheck size={14} />, () => report(s().markManualPrepared(req.id), `${DOC_TYPES[req.docType].short} marked prepared`), "glass");
      return btn("Forward to QA", <ScanSearch size={14} />, () => report(s().advance(req.id, "quality"), "Forwarded to quality verification"));
    case "quality":
      return can(role, "qa.review") ? btn("Inspect", <ScanSearch size={14} />, () => { openRequest(null); router.push(`/quality-assurance?id=${req.id}`); }, "accent") : waiting("Under quality verification");
    case "certification":
      return can(role, "certify") ? btn("Certify", <Stamp size={14} />, () => { openRequest(null); router.push(`/quality-assurance?id=${req.id}&tab=certify`); }, "accent") : waiting("Awaiting certification");
    case "ready":
      return can(role, "release") ? btn("Release desk", <Ticket size={14} />, () => { openRequest(null); router.push(`/fulfillment?view=release&token=${req.claim?.token ?? ""}`); }, "success") : waiting("Ready for pickup");
    case "released":
      return <span className="inline-flex items-center gap-1.5 text-[12px] text-sage"><BadgeCheck size={14} /> Released</span>;
  }
}
