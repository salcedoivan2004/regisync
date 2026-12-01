"use client";

import { useShallow } from "zustand/react/shallow";
import { useState } from "react";
import { Smartphone, PauseCircle, PlayCircle, XCircle, FileText, Receipt, History, Printer, ScanSearch, Stamp, Ticket } from "lucide-react";
import { DOC_TYPES, PAYMENT_METHOD_LABEL, QA_CHECK_LABEL, peso } from "@/lib/catalog";
import { can } from "@/lib/roles";
import { useStore } from "@/lib/store";
import type { DocRequest } from "@/lib/types";
import { usesAutomation } from "@/lib/workflow";
import { cn, fmtDate, fmtDateTime } from "@/lib/utils";
import { Sheet, Modal } from "../ui/overlay";
import { Badge, Button, Panel, Select, Tabs, TabsContent, TabsList, TabsTrigger, Textarea, Progress } from "../ui/primitives";
import { DocChip, ExceptionBadge, PaymentBadge, PrintBadge, StageBadge, report, useJobFor, usePaymentFor } from "../shared";
import { PipelineStepper } from "./pipeline-stepper";
import { NextAction } from "./next-action";
import { DocumentPreview } from "./document-preview";
import { ClaimSlip } from "./claim-slip";
import { StudentPhone } from "./student-preview";

export function RequestWorkspace() {
  const id = useStore((s) => s.focusRequestId);
  const req = useStore((s) => (id ? s.requests.find((r) => r.id === id) : undefined));
  const openRequest = useStore((s) => s.openRequest);
  return (
    <Sheet
      open={!!req}
      onOpenChange={(o) => !o && openRequest(null)}
      title={req ? `${req.id} · ${DOC_TYPES[req.docType].name}` : ""}
      description={req ? `${req.studentId} · ${req.program}` : undefined}
      width={1080}
    >
      {req && <WorkspaceBody req={req} />}
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] text-ink-4">{label}</div>
      <div className="mt-0.5 text-[13px] text-ink">{children}</div>
    </div>
  );
}

function WorkspaceBody({ req }: { req: DocRequest }) {
  const role = useStore((s) => s.role);
  const windows = useStore((s) => s.windows);
  const audit = useStore(useShallow((s) => s.audit.filter((a) => a.target === req.id || a.target === req.paymentId)));
  const reassign = useStore((s) => s.reassign);
  const setException = useStore((s) => s.setException);
  const pay = usePaymentFor(req);
  const job = useJobFor(req);
  const cfg = DOC_TYPES[req.docType];
  const [exModal, setExModal] = useState<null | "on_hold" | "cancelled">(null);
  const [reason, setReason] = useState("");

  return (
    <div className="grid gap-0 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-5 p-6">
        <div className="flex flex-wrap items-center gap-2">
          <StageBadge stage={req.stage} />
          <ExceptionBadge ex={req.exception} />
          {req.priority === "rush" && <Badge tone="accent">Priority</Badge>}
          {usesAutomation(req) ? <Badge tone="info">Automation eligible</Badge> : <Badge>Manual workflow</Badge>}
          {req.legacyRecord && <Badge tone="warning">Legacy record</Badge>}
          <div className="ml-auto flex flex-wrap gap-2">
            <NextAction req={req} size="md" />
          </div>
        </div>

        <Panel className="px-4 py-4">
          <PipelineStepper req={req} />
        </Panel>

        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview"><FileText size={13} /> Overview</TabsTrigger>
            <TabsTrigger value="payment"><Receipt size={13} /> Payment</TabsTrigger>
            <TabsTrigger value="document"><Printer size={13} /> Document & QA</TabsTrigger>
            <TabsTrigger value="history"><History size={13} /> Audit history</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-4 space-y-4">
            <Panel className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-3">
              <Field label="Document"><DocChip req={req} /></Field>
              <Field label="Purpose">{req.purpose}</Field>
              <Field label="Requested">{fmtDateTime(req.requestedAt)}</Field>
              <Field label="Student (synthetic)">{req.studentAlias} · <span className="font-mono text-[12px]">{req.studentId}</span></Field>
              <Field label="Year level">{req.yearLevel}</Field>
              <Field label="Appointment">{fmtDate(req.appointment.date + "T08:00:00")} · {req.appointment.session}</Field>
              <Field label="Expected release">{fmtDate(req.expectedRelease + "T08:00:00")}</Field>
              <Field label="Payment"><PaymentBadge status={pay?.status} /></Field>
              <Field label="Printing">{job ? <PrintBadge status={job.status} /> : <span className="text-ink-3">{usesAutomation(req) ? "Not queued" : "Manual"}</span>}</Field>
            </Panel>
            <Panel className="flex flex-wrap items-end gap-4 p-5">
              <div>
                <div className="text-[11px] text-ink-4">Assigned window</div>
                <Select
                  value={req.window}
                  disabled={!can(role, "request.advance") && !can(role, "workload.configure")}
                  onChange={(e) => reassign(req.id, Number(e.target.value))}
                  className="mt-1"
                  aria-label="Assigned window"
                >
                  {windows.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label} — {w.focus}
                    </option>
                  ))}
                </Select>
              </div>
              <Field label="Assigned personnel">{req.assignee}</Field>
              <div className="ml-auto flex flex-wrap gap-2">
                {can(role, "request.exception") && req.stage !== "released" && req.exception !== "cancelled" && (
                  <>
                    {req.exception === "on_hold" ? (
                      <Button size="sm" variant="outline" onClick={() => report(setException(req.id, null), "Hold released")}>
                        <PlayCircle size={14} /> Resume
                      </Button>
                    ) : (
                      !req.exception && (
                        <Button size="sm" variant="outline" onClick={() => setExModal("on_hold")}>
                          <PauseCircle size={14} /> Put on hold
                        </Button>
                      )
                    )}
                    <Button size="sm" variant="danger" onClick={() => setExModal("cancelled")}>
                      <XCircle size={14} /> Cancel request
                    </Button>
                  </>
                )}
              </div>
            </Panel>
            <Panel className="p-5">
              <div className="eyebrow mb-2">Requirements ({cfg.method === "automated" ? "automated" : "manual"} workflow)</div>
              <ul className="flex flex-wrap gap-2">
                {cfg.requirements.map((r) => (
                  <li key={r} className="glass-inset rounded-full px-3 py-1 text-[12px] text-ink-2">{r}</li>
                ))}
              </ul>
              <p className="mt-3 text-[12px] text-ink-3">{cfg.notes}</p>
            </Panel>
          </TabsContent>

          <TabsContent value="payment" className="mt-4 space-y-4">
            {!pay ? (
              <Panel className="p-6 text-[13px] text-ink-3">No payment yet. Students pay online through the Student Experience Preview (simulated gateway) or at the cashier.</Panel>
            ) : (
              <Panel className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="eyebrow">Simulated payment</div>
                    <div className="tnum mt-1 text-[26px] font-semibold tracking-tight">{peso(pay.amount)}</div>
                  </div>
                  <PaymentBadge status={pay.status} />
                </div>
                <div className="mt-4 space-y-1.5 border-t border-line pt-3">
                  {pay.breakdown.map((b) => (
                    <div key={b.label} className="flex justify-between text-[12.5px]">
                      <span className="text-ink-2">{b.label}</span>
                      <span className="tnum">{peso(b.amount)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-3">
                  <Field label="Reference"><span className="font-mono text-[12px]">{pay.ref}</span></Field>
                  <Field label="Method">{PAYMENT_METHOD_LABEL[pay.method]}</Field>
                  <Field label="Submitted">{fmtDateTime(pay.createdAt)}</Field>
                  <Field label="Verified">{fmtDateTime(pay.verifiedAt)}</Field>
                  <Field label="Verified by">{pay.verifiedBy ?? "—"}</Field>
                  <Field label="Receipt">{pay.receiptNo ?? "—"}</Field>
                </div>
                {pay.failureReason && <p className="mt-3 rounded-xl bg-rose-soft px-3 py-2 text-[12.5px] text-rose">{pay.failureReason}</p>}
              </Panel>
            )}
          </TabsContent>

          <TabsContent value="document" className="mt-4 grid gap-4 md:grid-cols-[minmax(0,260px)_1fr]">
            <DocumentPreview req={req} compact />
            <div className="space-y-3">
              {job && (
                <Panel className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[13px] font-medium"><Printer size={14} /> Print job {job.id}</div>
                    <PrintBadge status={job.status} />
                  </div>
                  <Progress value={job.progress} tone={job.status === "failed" ? "rose" : "accent"} className="mt-3" />
                  <div className="mt-2 text-[11.5px] text-ink-3">
                    {job.pages} page(s) · attempt {job.attempts}
                    {job.reprintAuthorizedBy ? ` · reprint authorized by ${job.reprintAuthorizedBy}` : ""}
                  </div>
                </Panel>
              )}
              <Panel className="p-4">
                <div className="mb-2 flex items-center gap-2 text-[13px] font-medium"><ScanSearch size={14} /> Quality assurance</div>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {cfg.verification.map((c) => (
                    <li key={c} className="flex items-center gap-2 text-[12.5px]">
                      <span className={cn("h-2 w-2 rounded-full", req.qa.checks[c] ? "bg-sage" : "bg-line-strong")} />
                      {QA_CHECK_LABEL[c].label}
                    </li>
                  ))}
                </ul>
                <div className="mt-2 text-[12px] text-ink-3">
                  Result: <b className="text-ink">{req.qa.result}</b>
                  {req.qa.reviewer && ` · ${req.qa.reviewer}`}
                  {req.qa.rework.length > 0 && ` · ${req.qa.rework.length} rework cycle(s)`}
                </div>
              </Panel>
              <Panel className="p-4">
                <div className="mb-1 flex items-center gap-2 text-[13px] font-medium"><Stamp size={14} /> Certification</div>
                <div className="text-[12.5px] text-ink-3">
                  {req.certification ? `Certified by ${req.certification.by} · ${fmtDateTime(req.certification.at)}${req.certification.drySeal ? " · dry seal applied" : ""}` : `Requires ${cfg.certification.signatory}${cfg.certification.drySeal ? " + dry seal" : ""}`}
                </div>
              </Panel>
              {req.claim && (
                <Panel className="p-4">
                  <div className="mb-1 flex items-center gap-2 text-[13px] font-medium"><Ticket size={14} /> Pickup</div>
                  <div className="text-[12.5px] text-ink-3">
                    Token <span className="font-mono text-ink">{req.claim.token}</span> · {req.claim.status}
                    {req.claim.claimedBy && ` · claimed by ${req.claim.claimedBy}${req.claim.representativeName ? ` (${req.claim.representativeName})` : ""}`}
                  </div>
                </Panel>
              )}
            </div>
          </TabsContent>

          <TabsContent value="history" className="mt-4">
            <Panel className="p-5">
              <ol className="relative space-y-4 border-l border-line pl-5">
                {[...req.history].reverse().map((h, i) => (
                  <li key={i} className="relative">
                    <span className={cn("absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border-2 border-[var(--glass-solid)]", h.role === "system" ? "bg-azure" : h.role === "student" ? "bg-amber" : h.role === "cashier" ? "bg-sage" : "bg-accent")} />
                    <div className="text-[13px] font-medium text-ink">{h.action}</div>
                    <div className="text-[11.5px] text-ink-3">
                      {fmtDateTime(h.at)} · {h.actor}
                      {h.detail && <> · {h.detail}</>}
                    </div>
                  </li>
                ))}
                {req.history.length === 0 && <li className="text-[12.5px] text-ink-3">Historical record — stage timestamps only.</li>}
              </ol>
              {audit.length > 0 && <div className="mt-4 border-t border-line pt-3 text-[11.5px] text-ink-4">{audit.length} audit log entries linked to this transaction.</div>}
            </Panel>
          </TabsContent>
        </Tabs>
        {req.claim && req.stage !== "released" && <ClaimSlip req={req} className="lg:hidden" />}
      </div>

      <aside className="border-t border-line bg-[color-mix(in_oklab,var(--ink)_2.5%,transparent)] p-5 lg:border-l lg:border-t-0">
        <div className="mb-3 flex items-center gap-2">
          <Smartphone size={14} className="text-ink-3" />
          <span className="eyebrow">Student Experience Preview</span>
        </div>
        <StudentPhone requestId={req.id} scale={0.86} />
      </aside>

      <Modal
        open={!!exModal}
        onOpenChange={(o) => !o && setExModal(null)}
        title={exModal === "cancelled" ? "Cancel this request?" : "Put request on hold"}
        description={exModal === "cancelled" ? "Pending payments are voided and any claim token is invalidated. This cannot be undone." : "Forward movement is blocked until the hold is released."}
      >
        <Textarea placeholder="Reason (recorded in the audit trail)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setExModal(null)}>Back</Button>
          <Button
            variant={exModal === "cancelled" ? "danger" : "primary"}
            onClick={() => {
              if (report(setException(req.id, exModal!, reason || undefined), exModal === "cancelled" ? "Request cancelled" : "Request on hold")) {
                setExModal(null);
                setReason("");
              }
            }}
          >
            Confirm
          </Button>
        </div>
      </Modal>
    </div>
  );
}
