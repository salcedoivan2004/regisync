"use client";

import { QRCodeSVG } from "qrcode.react";
import { DOC_TYPES } from "@/lib/catalog";
import type { DocRequest } from "@/lib/types";
import { cn, fmtDate, fmtDateTime } from "@/lib/utils";
import { Badge } from "../ui/primitives";

/**
 * Digital claim slip. The QR encodes ONLY the random claim token —
 * no student name, ID, grades or other personal information.
 */
export function ClaimSlip({ req, className }: { req: DocRequest; className?: string }) {
  if (!req.claim) return null;
  const c = req.claim;
  const used = c.status !== "active";
  return (
    <div className={cn("relative overflow-hidden rounded-3xl border border-line bg-glass-solid p-5", className)}>
      <div className="flex items-start justify-between">
        <div>
          <div className="eyebrow">Digital claim slip</div>
          <div className="mt-1 text-[15px] font-semibold">{DOC_TYPES[req.docType].name}</div>
        </div>
        <Badge tone={c.status === "active" ? "success" : c.status === "used" ? "neutral" : "danger"} dot>
          {c.status === "active" ? "Valid" : c.status === "used" ? "Claimed" : "Void"}
        </Badge>
      </div>
      <div className="my-4 flex justify-center">
        <div className={cn("relative rounded-2xl bg-white p-3", used && "opacity-30")}>
          <QRCodeSVG value={c.token} size={148} level="M" />
          {used && <div className="absolute inset-0 grid place-items-center text-[18px] font-bold uppercase tracking-widest text-rose">used</div>}
        </div>
      </div>
      <div className="text-center font-mono text-[15px] tracking-[0.12em] text-ink">{c.token}</div>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-dashed border-line-strong pt-4 text-[12px]">
        <div>
          <div className="text-ink-4">Transaction</div>
          <div className="font-mono text-ink">{req.id}</div>
        </div>
        <div>
          <div className="text-ink-4">Pickup</div>
          <div className="text-ink">
            {fmtDate(req.appointment.date + "T08:00:00")} · {req.appointment.session}
          </div>
        </div>
        <div>
          <div className="text-ink-4">Window</div>
          <div className="text-ink">Window 7 · Releasing</div>
        </div>
        <div>
          <div className="text-ink-4">{c.status === "used" ? "Claimed" : "Issued"}</div>
          <div className="text-ink">{fmtDateTime(c.claimedAt ?? c.issuedAt)}</div>
        </div>
      </div>
      <p className="mt-3 text-[10.5px] leading-relaxed text-ink-4">
        Present this slip with a valid ID. Representatives must bring an authorization letter and IDs. The QR code contains only a one-time random token.
      </p>
    </div>
  );
}
