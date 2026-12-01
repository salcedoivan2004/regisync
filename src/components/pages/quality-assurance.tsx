"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, CheckCircle2, CircleAlert, History, RotateCcw, ScanSearch, Stamp, X } from "lucide-react";
import { DOC_TYPES, QA_CHECK_LABEL } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import type { DocRequest, QACheckId } from "@/lib/types";
import { qaComplete } from "@/lib/workflow";
import { cn, ago, fmtDateTime } from "@/lib/utils";
import { DocChip, PageHeader, report, useActiveRequests, useCan, usePaymentFor } from "../shared";
import { Badge, Button, EmptyState, Panel, Segmented, Textarea, Switch } from "../ui/primitives";
import { DocumentPreview } from "../modules/document-preview";
import { Modal } from "../ui/overlay";

type Tab = "inspect" | "certify";

export function QualityAssurance() {
  const sp = useSearchParams();
  const router = useRouter();
  const active = useActiveRequests();
  const tab = (sp.get("tab") as Tab) || "inspect";
  const inspectQ = active.filter((r) => r.stage === "quality");
  const certQ = active.filter((r) => r.stage === "certification");
  const list = tab === "inspect" ? inspectQ : certQ;
  const paramId = sp.get("id");
  const [selected, setSelected] = useState<string | null>(paramId);
  useEffect(() => setSelected(paramId), [paramId]);
  const req = list.find((r) => r.id === selected) ?? list[0];
  const [hl, setHl] = useState<string[]>([]);
  const allRework = useMemo(() => active.flatMap((r) => r.qa.rework.map((w) => ({ ...w, id: r.id }))).sort((a, b) => b.at.localeCompare(a.at)), [active]);

  const setTab = (t: Tab) => router.replace(`/quality-assurance?tab=${t}`, { scroll: false });

  return (
    <div>
      <PageHeader
        eyebrow="Inspection · Prepared → Verified → Certified → Released"
        title="Quality"
        italic="Assurance"
        description="Inspect each prepared document side-by-side with its verification checklist. Documents cannot advance to certification or release until every mandatory requirement passes."
        actions={
          <Segmented
            layoutId="qa-tab"
            value={tab}
            onChange={setTab}
            options={[
              { value: "inspect", label: <><ScanSearch size={14} /> Verification <span className="tnum text-ink-4">{inspectQ.length}</span></> },
              { value: "certify", label: <><Stamp size={14} /> Certification <span className="tnum text-ink-4">{certQ.length}</span></> },
            ]}
          />
        }
      />
      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)_360px]">
        <Panel className="p-2 xl:max-h-[calc(100dvh-220px)] xl:overflow-y-auto">
          <div className="eyebrow px-3 pb-2 pt-2">{tab === "inspect" ? "Awaiting verification" : "Awaiting certification"}</div>
          <ul className="space-y-1">
            {list.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setSelected(r.id)}
                  className={cn("focus-ring w-full rounded-xl px-3 py-2.5 text-left transition-colors", req?.id === r.id ? "bg-glass-solid shadow-[0_1px_3px_rgba(0,0,0,0.08)]" : "hover:bg-line")}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[12px]">{r.id}</span>
                    {r.qa.rework.length > 0 && <Badge tone="warning">Rework ×{r.qa.rework.length}</Badge>}
                  </div>
                  <div className="mt-1"><DocChip req={r} /></div>
                  <div className="mt-0.5 text-[11px] text-ink-4">in stage {ago(r.stageTimes[r.stage])}</div>
                </button>
              </li>
            ))}
            {list.length === 0 && <EmptyState icon={<CheckCircle2 size={18} />} title="Queue clear" body={tab === "inspect" ? "Prepared documents will appear here." : "Approved documents awaiting signature appear here."} />}
          </ul>
        </Panel>

        {req ? (
          <>
            <InspectionCanvas req={req} highlight={hl} />
            {tab === "inspect" ? <Checklist req={req} onHover={setHl} /> : <CertificationPanel req={req} />}
          </>
        ) : (
          <Panel className="xl:col-span-2">
            <EmptyState icon={<ScanSearch size={18} />} title="Nothing to inspect" body="Use the Document Fulfillment pipeline or presentation mode to forward documents to quality verification." />
          </Panel>
        )}
      </div>

      <Panel className="mt-4 p-5">
        <div className="mb-3 flex items-center gap-2">
          <History size={15} className="text-ink-3" />
          <div className="eyebrow">Rework history (active requests)</div>
        </div>
        <ul className="grid gap-2 md:grid-cols-2">
          {allRework.slice(0, 10).map((w, i) => (
            <li key={i} className="glass-inset rounded-xl px-3 py-2 text-[12px]">
              <span className="font-mono">{w.id}</span> · <span className="text-ink-2">{w.reason}</span>
              <div className="text-[11px] text-ink-4">{fmtDateTime(w.at)} · {w.by}</div>
            </li>
          ))}
          {allRework.length === 0 && <li className="text-[12.5px] text-ink-3">No rework recorded on active requests.</li>}
        </ul>
      </Panel>
    </div>
  );
}

function InspectionCanvas({ req, highlight }: { req: DocRequest; highlight: string[] }) {
  return (
    <Panel strong className="p-4 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[13px]">{req.id}</span>
        <DocChip req={req} />
        <span className="ml-auto text-[11.5px] text-ink-3">{req.studentAlias} · {req.studentId}</span>
      </div>
      <motion.div key={req.id} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto max-w-[520px]">
        <DocumentPreview req={req} highlight={highlight} />
      </motion.div>
    </Panel>
  );
}

function Checklist({ req, onHover }: { req: DocRequest; onHover: (k: string[]) => void }) {
  const toggle = useStore((s) => s.toggleCheck);
  const approve = useStore((s) => s.approveQA);
  const reject = useStore((s) => s.rejectQA);
  const pay = usePaymentFor(req);
  const canReview = useCan("qa.review");
  const cfg = DOC_TYPES[req.docType];
  const [remarks, setRemarks] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [kind, setKind] = useState<"correction" | "reprint">("correction");
  const [reason, setReason] = useState("");
  const done = cfg.verification.filter((c) => req.qa.checks[c]).length;
  const complete = qaComplete(req);

  return (
    <Panel className="flex flex-col p-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="eyebrow">Verification checklist</div>
          <div className="tnum mt-1 text-[15px] font-semibold">{done} / {cfg.verification.length} passed</div>
        </div>
        <div className="relative h-11 w-11">
          <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90">
            <circle cx="20" cy="20" r="16" fill="none" stroke="var(--line)" strokeWidth="4" />
            <motion.circle cx="20" cy="20" r="16" fill="none" stroke={complete ? "var(--sage)" : "var(--accent)"} strokeWidth="4" strokeLinecap="round" strokeDasharray={100.5} animate={{ strokeDashoffset: 100.5 * (1 - done / cfg.verification.length) }} />
          </svg>
        </div>
      </div>
      <ul className="mt-4 space-y-2">
        {cfg.verification.map((c: QACheckId) => {
          const on = !!req.qa.checks[c];
          const locked = c === "payment" && pay?.status !== "verified";
          return (
            <li key={c} onMouseEnter={() => onHover([c])} onMouseLeave={() => onHover([])} onFocus={() => onHover([c])} onBlur={() => onHover([])}>
              <button
                disabled={!canReview || locked}
                onClick={() => toggle(req.id, c, !on)}
                className={cn("focus-ring flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed", on ? "border-transparent bg-sage-soft" : "border-line hover:border-line-strong")}
                aria-pressed={on}
              >
                <motion.span animate={{ scale: on ? [1, 1.25, 1] : 1 }} className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border", on ? "border-sage bg-sage text-white" : "border-line-strong")}>
                  {on && <Check size={12} strokeWidth={3} />}
                </motion.span>
                <span>
                  <span className="block text-[13px] font-medium">{QA_CHECK_LABEL[c].label}</span>
                  <span className="block text-[11.5px] text-ink-3">{locked ? "Locked — payment not verified by cashier" : QA_CHECK_LABEL[c].hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Textarea className="mt-4" placeholder="QA remarks (optional)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="danger" disabled={!canReview} onClick={() => setRejectOpen(true)}>
          <X size={14} /> Reject
        </Button>
        <Button variant="success" disabled={!canReview || !complete} onClick={() => report(approve(req.id, remarks || undefined), "Approved — forwarded to certification")}>
          <Check size={14} /> Approve
        </Button>
      </div>
      {!complete && (
        <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-ink-3">
          <CircleAlert size={12} /> All mandatory checks must pass before approval.
        </p>
      )}
      {req.qa.rework.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="eyebrow mb-1.5">Rework history</div>
          {req.qa.rework.map((w, i) => (
            <div key={i} className="text-[11.5px] text-ink-3">
              <RotateCcw size={11} className="mr-1 inline" />
              {w.reason} · {fmtDateTime(w.at)}
            </div>
          ))}
        </div>
      )}
      <Modal open={rejectOpen} onOpenChange={setRejectOpen} title="Reject document" description="The request returns to preparation with an exception and the issue is logged to the check sheet.">
        <Segmented layoutId="rej-kind" value={kind} onChange={setKind} options={[{ value: "correction", label: "Requires correction" }, { value: "reprint", label: "Requires reprint" }]} />
        <Textarea className="mt-3" placeholder="Describe the defect (required)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRejectOpen(false)}>Back</Button>
          <Button
            variant="danger"
            onClick={() => {
              if (report(reject(req.id, kind, reason), kind === "reprint" ? "Rejected — reprint requires supervisor authorization" : "Returned for correction")) {
                setRejectOpen(false);
                setReason("");
              }
            }}
          >
            Confirm rejection
          </Button>
        </div>
      </Modal>
    </Panel>
  );
}

function CertificationPanel({ req }: { req: DocRequest }) {
  const certify = useStore((s) => s.certify);
  const canCertify = useCan("certify");
  const cfg = DOC_TYPES[req.docType];
  const [seal, setSeal] = useState(false);
  const [signed, setSigned] = useState(false);
  const [stamping, setStamping] = useState(false);
  useEffect(() => {
    setSeal(false);
    setSigned(false);
  }, [req.id]);

  return (
    <Panel className="flex flex-col p-5">
      <div className="eyebrow">Certification</div>
      <div className="mt-1 text-[15px] font-semibold">{cfg.certification.signatory}</div>
      <p className="mt-1 text-[12px] text-ink-3">QA approved by {req.qa.reviewer ?? "—"} {req.qa.reviewedAt && `· ${ago(req.qa.reviewedAt)}`}</p>
      <div className="mt-4 space-y-3">
        <label className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-3 text-[13px]">
          Signed by authorized signatory
          <Switch checked={signed} onCheckedChange={setSigned} label="Signed" />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-3 text-[13px]">
          <span>
            Dry seal applied
            <span className="block text-[11px] text-ink-3">{cfg.certification.drySeal ? "Required for this document type" : "Not required"}</span>
          </span>
          <Switch checked={seal} onCheckedChange={setSeal} label="Dry seal" />
        </label>
      </div>
      <div className="relative mt-5 grid h-28 place-items-center overflow-hidden rounded-2xl border border-dashed border-line-strong">
        <AnimatePresence>
          {stamping && (
            <motion.div initial={{ y: -80, scale: 1.3, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14 }} className="grid h-20 w-20 place-items-center rounded-full border-2 border-[var(--c7)] bg-[radial-gradient(circle,#efe9dd,#ddd5c3)] text-center text-[9px] font-semibold uppercase tracking-wider text-[#7a6f5c]">
              Dry seal
              <br />
              sample
            </motion.div>
          )}
        </AnimatePresence>
        {!stamping && <span className="text-[11.5px] text-ink-4">Seal impression preview</span>}
      </div>
      <Button
        variant="accent"
        className="mt-4"
        disabled={!canCertify || !signed}
        onClick={() => {
          setStamping(true);
          setTimeout(() => {
            report(certify(req.id, seal), "Certified — student notified & claim slip issued");
            setStamping(false);
          }, 700);
        }}
      >
        <Stamp size={15} /> Certify & issue claim slip
      </Button>
      {!signed && <p className="mt-2 text-[11.5px] text-ink-3">Confirm the signature to enable certification.</p>}
    </Panel>
  );
}
