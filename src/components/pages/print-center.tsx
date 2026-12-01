"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpToLine, ClipboardCheck, FileStack, Layers, PlayCircle, Printer, ScanSearch, ShieldAlert, Sparkles, Wrench } from "lucide-react";
import { toast } from "sonner";
import { DOC_TYPES } from "@/lib/catalog";
import { can } from "@/lib/roles";
import { useStore } from "@/lib/store";
import type { DocRequest, PrintJob } from "@/lib/types";
import { usesAutomation } from "@/lib/workflow";
import { cn, ago } from "@/lib/utils";
import { DocChip, PageHeader, PrintBadge, report, useActiveRequests } from "../shared";
import { Badge, Button, EmptyState, Panel, PanelHeader, Progress, Slider, Switch, SyntheticNote } from "../ui/primitives";
import { DocumentPreview } from "../modules/document-preview";

export function PrintCenter() {
  const role = useStore((s) => s.role);
  const jobs = useStore((s) => s.printJobs);
  const capacity = useStore((s) => s.capacity);
  const failureRate = useStore((s) => s.printFailureRate);
  const autoForward = useStore((s) => s.autoForwardPrinted);
  const st = useStore.getState;
  const active = useActiveRequests();
  const reqOf = useMemo(() => new Map(active.map((r) => [r.id, r])), [active]);
  const [selected, setSelected] = useState<string | null>(null);
  const canManage = can(role, "print.manage");
  const canAuthorize = can(role, "print.authorizeReprint");
  const canConfig = canManage || can(role, "workload.configure");

  const eligible = active.filter((r) => r.stage === "preparation" && usesAutomation(r) && !r.printJobId && r.exception !== "on_hold");
  const awaitingPrep = active.filter((r) => r.stage === "payment_verified" && usesAutomation(r));
  const manual = active.filter((r) => r.stage === "preparation" && !usesAutomation(r));
  const queue = jobs
    .filter((j) => ["queued", "preparing", "printing", "failed", "reprint"].includes(j.status) && reqOf.has(j.requestId))
    .sort((a, b) => order(a) - order(b) || (a.priority === b.priority ? a.createdAt.localeCompare(b.createdAt) : a.priority === "rush" ? -1 : 1));
  const printed = jobs.filter((j) => j.status === "printed").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const printedAwaitingQA = printed.filter((j) => reqOf.get(j.requestId)?.stage === "preparation");
  const running = jobs.filter((j) => j.status === "printing");
  const sel = jobs.find((j) => j.id === selected) ?? running[0] ?? queue[0];
  const selReq = sel ? reqOf.get(sel.requestId) : undefined;

  const batch = () => {
    const q = queue.filter((j) => j.status === "queued");
    q.forEach((j) => st().startPrint(j.id));
    toast.success(`Batch started: ${q.length} job(s)`, { description: `${capacity.printersAvailable} printer(s) will process them in priority order.` });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Production · Automated"
        title="Automated"
        italic="Print Center"
        description="Template-based documents — led by Certified True Copies of Grades — are generated from synthetic records and printed automatically after payment verification. Printed output still passes quality verification, certification and dry-sealing."
        actions={
          canManage && (
            <>
              <Button variant="outline" disabled={!eligible.length} onClick={() => { eligible.forEach((r) => st().queuePrint(r.id)); toast.success(`${eligible.length} request(s) queued`); }}>
                <ArrowUpToLine size={14} /> Queue all eligible ({eligible.length})
              </Button>
              <Button variant="accent" disabled={!queue.some((j) => j.status === "queued")} onClick={batch}>
                <Layers size={14} /> Batch print
              </Button>
            </>
          )
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
        {/* Printer stage */}
        <Panel strong className="relative overflow-hidden p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="eyebrow">Production floor</div>
              <h2 className="mt-1 text-[17px] font-semibold">{capacity.printersAvailable} printer{capacity.printersAvailable > 1 ? "s" : ""} · {capacity.pagesPerMinute} ppm</h2>
            </div>
            <Badge tone={running.length ? "accent" : "neutral"} dot>{running.length ? `${running.length} printing` : "Idle"}</Badge>
          </div>
          <div className="mt-4 grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(capacity.printersAvailable, 3)}, minmax(0, 1fr))` }}>
            {Array.from({ length: Math.min(capacity.printersAvailable, 3) }).map((_, i) => (
              <PrinterViz key={i} job={running[i]} req={running[i] ? reqOf.get(running[i].requestId) : undefined} index={i} />
            ))}
          </div>
          {canConfig && (
            <div className="mt-6 grid gap-5 border-t border-line pt-5 sm:grid-cols-2">
              <Slider label="Printers available" min={1} max={4} value={capacity.printersAvailable} onChange={(v) => st().setCapacity({ printersAvailable: v })} />
              <Slider label="Pages per minute" min={5} max={60} step={5} value={capacity.pagesPerMinute} onChange={(v) => st().setCapacity({ pagesPerMinute: v })} />
              <Slider label="Simulated failure rate" min={0} max={0.3} step={0.01} value={failureRate} onChange={(v) => st().setPrintFailureRate(v)} format={(v) => `${Math.round(v * 100)}%`} />
              <label className="flex items-center justify-between gap-3 text-[12px] text-ink-2">
                Auto-forward printed documents to QA
                <Switch checked={autoForward} onCheckedChange={(v) => st().setAutoForward(v)} label="Auto-forward to QA" />
              </label>
            </div>
          )}
        </Panel>

        {/* Preview */}
        <Panel className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="eyebrow">Live document preview</div>
            {sel && <PrintBadge status={sel.status} />}
          </div>
          {selReq ? (
            <div className="mx-auto max-w-[360px]">
              <DocumentPreview req={selReq} />
              <div className="mt-3 text-center text-[11.5px] text-ink-3">
                {sel!.id} · {sel!.pages} page(s) · synthetic grade data · SAMPLE watermark enforced
              </div>
            </div>
          ) : (
            <EmptyState icon={<FileStack size={18} />} title="No job selected" body="Queue an eligible request to generate its document preview." />
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* Queue */}
        <Panel className="lg:col-span-2">
          <PanelHeader eyebrow="Print queue" title={`${queue.length} job(s)`} action={<span className="text-[11.5px] text-ink-4">Priority first, then FIFO</span>} />
          <ul className="mt-2 space-y-1.5 px-3 pb-3">
            <AnimatePresence initial={false}>
              {queue.map((j) => {
                const r = reqOf.get(j.requestId)!;
                return (
                  <motion.li key={j.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }} transition={{ type: "spring", stiffness: 420, damping: 34 }}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelected(j.id)}
                      onKeyDown={(e) => e.key === "Enter" && setSelected(j.id)}
                      className={cn("focus-ring grid grid-cols-[1fr_auto] items-center gap-3 rounded-2xl border px-4 py-3 sm:grid-cols-[1.2fr_1fr_auto]", sel?.id === j.id ? "border-line-strong bg-glass-solid" : "border-transparent hover:bg-line")}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12px]">{j.requestId}</span>
                          {j.priority === "rush" && <Badge tone="accent">Priority</Badge>}
                        </div>
                        <div className="mt-0.5"><DocChip req={r} /></div>
                      </div>
                      <div className="hidden sm:block">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-3">
                          <PrintBadge status={j.status} />
                          <span className="tnum">{Math.round(j.progress)}%</span>
                        </div>
                        <Progress value={j.progress} tone={j.status === "failed" || j.status === "reprint" ? "rose" : j.status === "printing" ? "accent" : "ink"} />
                        {j.failureReason && <div className="mt-1 truncate text-[11px] text-rose">{j.failureReason}</div>}
                      </div>
                      <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {j.status === "queued" && canManage && (
                          <Button size="sm" variant="primary" onClick={() => report(st().startPrint(j.id), "Printing started")}>
                            <PlayCircle size={14} /> Print
                          </Button>
                        )}
                        {(j.status === "failed" || j.status === "reprint") &&
                          (canAuthorize ? (
                            <Button size="sm" variant="accent" onClick={() => report(st().authorizeReprint(j.id), "Reprint authorized — job re-queued")}>
                              <ShieldAlert size={14} /> Authorize reprint
                            </Button>
                          ) : (
                            <span className="text-[11.5px] text-ink-3">Awaiting supervisor</span>
                          ))}
                        {(j.status === "preparing" || j.status === "printing") && <span className="text-[11.5px] text-ink-3">{j.status === "preparing" ? "Rendering…" : "Printing…"}</span>}
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
            {queue.length === 0 && <EmptyState icon={<Printer size={18} />} title="Print queue is empty" body="Requests appear here after payment verification and automation eligibility checks." />}
          </ul>
        </Panel>

        {/* Eligibility */}
        <div className="space-y-4">
          <Panel>
            <PanelHeader eyebrow="Eligibility check" title={`${eligible.length} eligible · not yet queued`} />
            <ul className="mt-2 space-y-1 px-3 pb-3">
              {eligible.map((r) => (
                <li key={r.id} className="flex items-center gap-2 rounded-xl px-3 py-2 hover:bg-line">
                  <Sparkles size={13} className="text-azure" />
                  <span className="font-mono text-[12px]">{r.id}</span>
                  <span className="truncate text-[11.5px] text-ink-3">{DOC_TYPES[r.docType].short}</span>
                  {canManage && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => report(st().queuePrint(r.id), "Queued")}>Queue</Button>}
                </li>
              ))}
              {awaitingPrep.length > 0 && (
                <li className="px-3 pt-1 text-[11.5px] text-ink-4">{awaitingPrep.length} paid request(s) awaiting “Start preparation”.</li>
              )}
              {eligible.length === 0 && awaitingPrep.length === 0 && <li className="px-3 py-4 text-[12px] text-ink-3">No eligible requests waiting.</li>}
            </ul>
          </Panel>
          <Panel>
            <PanelHeader eyebrow="Printed · awaiting QA handoff" title={`${printedAwaitingQA.length} document(s)`} />
            <ul className="mt-2 space-y-1 px-3 pb-3">
              {printedAwaitingQA.map((j) => (
                <li key={j.id} className="flex items-center gap-2 rounded-xl px-3 py-2 hover:bg-line">
                  <span className="font-mono text-[12px]">{j.requestId}</span>
                  {canManage && (
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => report(st().advance(j.requestId, "quality"), "Forwarded to QA")}>
                      <ScanSearch size={13} /> To QA
                    </Button>
                  )}
                </li>
              ))}
              {printedAwaitingQA.length === 0 && <li className="px-3 py-4 text-[12px] text-ink-3">Nothing waiting for handoff.</li>}
            </ul>
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel>
          <PanelHeader eyebrow="Manual workflow" title="Documents unsuitable for automation" action={<Wrench size={15} className="text-ink-3" />} />
          <p className="px-5 pt-1 text-[12px] text-ink-3">Legacy transcripts, diplomas and custom certifications are prepared by personnel — never auto-printed.</p>
          <ul className="mt-2 space-y-1 px-3 pb-3">
            {manual.map((r) => (
              <ManualRow key={r.id} r={r} canManage={canManage} />
            ))}
            {manual.length === 0 && <li className="px-3 py-4 text-[12px] text-ink-3">No manual documents in preparation.</li>}
          </ul>
        </Panel>
        <Panel>
          <PanelHeader eyebrow="Completion history" title={`${printed.length} printed`} />
          <ul className="scroll-thin mt-2 max-h-[300px] space-y-0.5 overflow-y-auto px-3 pb-3">
            {printed.slice(0, 40).map((j) => (
              <li key={j.id} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[12px] hover:bg-line">
                <span className="h-1.5 w-1.5 rounded-full bg-sage" />
                <span className="font-mono">{j.requestId}</span>
                <span className="text-ink-3">{j.pages}p · {j.attempts} attempt{j.attempts > 1 ? "s" : ""}</span>
                {j.reprintAuthorizedBy && <Badge tone="warning">Reprint</Badge>}
                <span className="ml-auto text-ink-4">{ago(j.updatedAt)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <SyntheticNote className="mt-4">Printing is simulated — no physical printer integration. Sample documents use synthetic records and always carry a SAMPLE watermark.</SyntheticNote>
    </div>
  );
}

function order(j: PrintJob) {
  return { printing: 0, preparing: 1, queued: 2, failed: 3, reprint: 3, printed: 4 }[j.status];
}

function ManualRow({ r, canManage }: { r: DocRequest; canManage: boolean }) {
  const st = useStore.getState;
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 hover:bg-line">
      <ClipboardCheck size={13} className={r.manualPrepared ? "text-sage" : "text-ink-4"} />
      <span className="font-mono text-[12px]">{r.id}</span>
      <DocChip req={r} />
      {r.legacyRecord && <Badge tone="warning">Legacy</Badge>}
      {r.exception && <Badge tone="danger">{r.exception.replace("_", " ")}</Badge>}
      <div className="ml-auto flex gap-1">
        {canManage && !r.manualPrepared && (
          <Button size="sm" variant="ghost" onClick={() => report(st().markManualPrepared(r.id), "Marked prepared")}>Mark prepared</Button>
        )}
        {canManage && r.manualPrepared && (
          <Button size="sm" variant="ghost" onClick={() => report(st().advance(r.id, "quality"), "Forwarded to QA")}>To QA</Button>
        )}
      </div>
    </li>
  );
}

/** Animated printer — every visual state maps to the real simulated job state. */
function PrinterViz({ job, req, index }: { job?: PrintJob; req?: DocRequest; index: number }) {
  const progress = job?.progress ?? 0;
  const busy = job?.status === "printing";
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-[190px] w-full max-w-[240px]">
        {/* input tray */}
        <div className="absolute left-[18%] right-[18%] top-0 h-10 rounded-t-lg border border-line-strong bg-[color-mix(in_oklab,var(--ink)_5%,transparent)]" />
        {/* body */}
        <div className="absolute inset-x-0 top-8 h-[92px] rounded-2xl border border-line-strong bg-glass-solid shadow-[0_12px_24px_-12px_rgba(0,0,0,0.4)]">
          <div className="absolute left-4 top-4 flex items-center gap-1.5">
            <motion.span
              className={cn("h-2 w-2 rounded-full", busy ? "bg-sage" : "bg-ink-4")}
              animate={busy ? { opacity: [1, 0.3, 1] } : { opacity: 1 }}
              transition={{ duration: 0.9, repeat: busy ? Infinity : 0 }}
            />
            <span className="font-mono text-[10px] text-ink-3">P{index + 1}</span>
          </div>
          <div className="absolute right-4 top-3.5 h-4 w-14 rounded bg-[#101112] px-1 font-mono text-[9px] leading-4 text-[#7fbf9a]">
            {busy ? `${Math.round(progress)}%` : "READY"}
          </div>
          {/* output slot */}
          <div className="absolute inset-x-6 bottom-4 h-1.5 rounded-full bg-[#0e0f10]" />
        </div>
        {/* paper coming out */}
        <AnimatePresence>
          {busy && (
            <motion.div
              key={job!.id}
              className="absolute left-[24%] right-[24%] top-[112px] origin-top overflow-hidden rounded-b-sm bg-[#fbfaf6] shadow-md"
              initial={{ height: 0 }}
              animate={{ height: 12 + progress * 0.62 }}
              exit={{ y: 30, opacity: 0 }}
              transition={{ type: "spring", stiffness: 80, damping: 20 }}
            >
              <div className="space-y-1 p-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-[3px] rounded bg-[#d9d5cc]" style={{ width: `${60 + ((i * 17) % 35)}%` }} />
                ))}
              </div>
              <div className="absolute inset-0 grid -rotate-12 place-items-center text-[10px] font-bold tracking-[0.3em] text-[#9b2c2c]/25">SAMPLE</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-1 h-8 text-center text-[11.5px]">
        {job && req ? (
          <>
            <div className="font-mono text-ink">{job.requestId}</div>
            <div className="text-ink-3">{DOC_TYPES[req.docType].short} · {job.pages}p</div>
          </>
        ) : (
          <div className="text-ink-4">Idle — waiting for jobs</div>
        )}
      </div>
    </div>
  );
}

