"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  createColumnHelper, flexRender, getCoreRowModel, getExpandedRowModel, getFilteredRowModel, getPaginationRowModel,
  getSortedRowModel, useReactTable, type SortingState,
} from "@tanstack/react-table";
import { ArrowDownUp, ChevronDown, ChevronRight, Columns3, Download, GripVertical, Plus, ScanLine, Search, Table2, Ticket, UserCheck, Users, ShieldCheck, XCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { DOC_TYPES, DOC_TYPE_IDS, STAGES, STAGE_LABEL, STAGE_SHORT } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import type { DocRequest, Stage } from "@/lib/types";
import { checkClaim } from "@/lib/workflow";
import { cn, downloadText, fmtDate, toCSV, ago } from "@/lib/utils";
import { DocChip, ExceptionBadge, PageHeader, PaymentBadge, StageBadge, STAGE_COLOR, report, useActiveRequests, useCan } from "../shared";
import { Badge, Button, EmptyState, Input, Panel, Segmented, Select, Switch, Label } from "../ui/primitives";
import { NextAction } from "../modules/next-action";
import { ClaimSlip } from "../modules/claim-slip";

type View = "pipeline" | "table" | "release";

export function Fulfillment() {
  const sp = useSearchParams();
  const router = useRouter();
  const view = (sp.get("view") as View) || "pipeline";
  const setView = (v: View) => router.replace(`/fulfillment?view=${v}`, { scroll: false });
  const createIncoming = useStore((s) => s.createIncomingRequest);
  const openRequest = useStore((s) => s.openRequest);
  const canAdvance = useCan("request.advance");

  return (
    <div>
      <PageHeader
        eyebrow="Fulfillment · Registrar ⇄ Cashier"
        title="Document"
        italic="Fulfillment"
        description="Requests from the existing Online Document Request System (simulated integration) flow through payment, preparation, verification, certification and release. Every transition is validated — no stage can be skipped."
        actions={
          <>
            <Segmented
              layoutId="ff-view"
              value={view}
              onChange={setView}
              options={[
                { value: "pipeline", label: <><Columns3 size={14} /> Pipeline</> },
                { value: "table", label: <><Table2 size={14} /> Requests</> },
                { value: "release", label: <><Ticket size={14} /> Release desk</> },
              ]}
            />
            {canAdvance && (
              <Button
                variant="primary"
                onClick={() => {
                  const id = createIncoming(DOC_TYPE_IDS[Math.floor(Math.random() * 3)]);
                  toast.success("Request received from ODRS (simulated)", { description: id, action: { label: "Open", onClick: () => openRequest(id) } });
                }}
              >
                <Plus size={15} /> Simulate incoming
              </Button>
            )}
          </>
        }
      />
      <AnimatePresence mode="wait">
        <motion.div key={view} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
          {view === "pipeline" && <Pipeline />}
          {view === "table" && <RequestTable />}
          {view === "release" && <ReleaseDesk initialToken={sp.get("token") ?? ""} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ───────────────────────── Kanban pipeline ───────────────────────── */

function Pipeline() {
  const active = useActiveRequests();
  const openRequest = useStore((s) => s.openRequest);
  const advance = useStore((s) => s.advance);
  const [docFilter, setDocFilter] = useState<string>("all");
  const [showExceptions, setShowExceptions] = useState(true);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const canDrag = useCan("request.advance");

  const cols = useMemo(() => {
    const f = active.filter((r) => (docFilter === "all" || r.docType === docFilter) && (showExceptions || !r.exception) && r.exception !== "cancelled");
    return STAGES.map((s) => ({
      stage: s,
      items: f
        .filter((r) => r.stage === s)
        .sort((a, b) => (a.priority === b.priority ? (a.stageTimes[s] ?? "").localeCompare(b.stageTimes[s] ?? "") : a.priority === "rush" ? -1 : 1))
        .slice(0, s === "released" ? 12 : 100),
    }));
  }, [active, docFilter, showExceptions]);
  const cancelled = active.filter((r) => r.exception === "cancelled").length;

  const onDrop = (stage: Stage) => {
    setOver(null);
    if (!dragId) return;
    const r = active.find((x) => x.id === dragId);
    setDragId(null);
    if (!r || r.stage === stage) return;
    report(advance(dragId, stage), `Moved to ${STAGE_LABEL[stage]}`);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Select value={docFilter} onChange={(e) => setDocFilter(e.target.value)} aria-label="Filter document type">
          <option value="all">All document types</option>
          {DOC_TYPE_IDS.map((d) => (
            <option key={d} value={d}>{DOC_TYPES[d].name}</option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-[12.5px] text-ink-2">
          <Switch checked={showExceptions} onCheckedChange={setShowExceptions} label="Show exceptions" /> Show exceptions
        </label>
        <span className="text-[12px] text-ink-4">{cancelled} cancelled hidden</span>
        <span className="ml-auto hidden items-center gap-1.5 text-[11.5px] text-ink-3 md:flex">
          <GripVertical size={13} /> {canDrag ? "Drag cards to the next stage — prerequisites are enforced." : "Read-only for your role."}
        </span>
      </div>
      <LayoutGroup>
        <div className="scroll-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          {cols.map((c) => (
            <section
              key={c.stage}
              aria-label={STAGE_LABEL[c.stage]}
              onDragOver={(e) => {
                if (!canDrag) return;
                e.preventDefault();
                setOver(c.stage);
              }}
              onDragLeave={() => setOver((o) => (o === c.stage ? null : o))}
              onDrop={() => onDrop(c.stage)}
              className={cn("glass flex w-[272px] shrink-0 flex-col rounded-2xl transition-[box-shadow,background]", over === c.stage && "ring-2 ring-[var(--accent)]")}
            >
              <header className="flex items-center gap-2 px-4 pb-2 pt-3.5">
                <span className="h-2 w-2 rounded-full" style={{ background: STAGE_COLOR[c.stage] }} />
                <h2 className="text-[12.5px] font-semibold">{STAGE_LABEL[c.stage]}</h2>
                <span className="tnum ml-auto rounded-full bg-line px-2 text-[11px] font-semibold text-ink-2">{c.items.length}</span>
              </header>
              <div className="scroll-thin flex max-h-[64dvh] min-h-[220px] flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-3">
                <AnimatePresence initial={false}>
                  {c.items.map((r) => (
                    <motion.article
                      key={r.id}
                      layout="position"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className={cn(
                        "group rounded-xl border border-line bg-glass-solid p-3 shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-shadow hover:shadow-[0_6px_18px_-8px_rgba(0,0,0,0.3)]",
                        dragId === r.id && "opacity-40",
                        r.exception && "border-l-2 border-l-[var(--amber)]",
                      )}
                    >
                      <div
                        draggable={canDrag && c.stage !== "released"}
                        onDragStart={(e) => {
                          setDragId(r.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => setDragId(null)}
                        onClick={() => openRequest(r.id)}
                        onKeyDown={(e) => e.key === "Enter" && openRequest(r.id)}
                        role="button"
                        tabIndex={0}
                        className={cn("focus-ring -m-1 rounded-lg p-1", canDrag && "cursor-grab active:cursor-grabbing")}
                        aria-label={`Open ${r.id}`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11.5px] text-ink">{r.id}</span>
                          {r.priority === "rush" && <span className="h-1.5 w-1.5 rounded-full bg-accent" title="Priority" />}
                          <span className="ml-auto text-[10.5px] text-ink-4">{ago(r.stageTimes[r.stage])}</span>
                        </div>
                        <div className="mt-1.5"><DocChip req={r} /></div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-3">
                          <span>W{r.window}</span>·<span className="truncate">{r.studentId}</span>
                        </div>
                        {(r.exception || r.legacyRecord) && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            <ExceptionBadge ex={r.exception} />
                            {r.legacyRecord && <Badge tone="warning">Legacy</Badge>}
                          </div>
                        )}
                      </div>
                      {c.stage !== "released" && (
                        <div className="mt-2.5 border-t border-line pt-2.5">
                          <NextAction req={r} />
                        </div>
                      )}
                    </motion.article>
                  ))}
                </AnimatePresence>
                {c.items.length === 0 && <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-line-strong p-4 text-center text-[11.5px] text-ink-4">No requests</div>}
              </div>
            </section>
          ))}
        </div>
      </LayoutGroup>
    </div>
  );
}

/* ───────────────────────── Request table ───────────────────────── */

const col = createColumnHelper<DocRequest>();

function RequestTable() {
  const requests = useStore((s) => s.requests);
  const payments = useStore((s) => s.payments);
  const openRequest = useStore((s) => s.openRequest);
  const [includeHistory, setIncludeHistory] = useState(false);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("all");
  const [doc, setDoc] = useState("all");
  const [pay, setPay] = useState("all");
  const [sorting, setSorting] = useState<SortingState>([{ id: "requestedAt", desc: true }]);
  const payOf = useMemo(() => new Map(payments.map((p) => [p.id, p])), [payments]);

  const data = useMemo(
    () =>
      requests.filter(
        (r) =>
          (includeHistory || !r.historical) &&
          (stage === "all" || r.stage === stage || (stage === "exception" && r.exception)) &&
          (doc === "all" || r.docType === doc) &&
          (pay === "all" || (pay === "unpaid" ? !r.paymentId : payOf.get(r.paymentId ?? "")?.status === pay)),
      ),
    [requests, includeHistory, stage, doc, pay, payOf],
  );

  const columns = useMemo(
    () => [
      col.display({
        id: "expand",
        header: "",
        cell: ({ row }) => (
          <button onClick={row.getToggleExpandedHandler()} className="focus-ring rounded p-1 text-ink-3 hover:text-ink" aria-label={row.getIsExpanded() ? "Collapse" : "Expand"} aria-expanded={row.getIsExpanded()}>
            {row.getIsExpanded() ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ),
      }),
      col.accessor("id", { header: "Reference", cell: (i) => <span className="font-mono text-[12px]">{i.getValue()}</span> }),
      col.accessor("studentId", { header: "Student ID", cell: (i) => <span className="font-mono text-[11.5px] text-ink-2">{i.getValue()}</span> }),
      col.accessor("docType", { header: "Document", cell: (i) => <DocChip req={i.row.original} /> }),
      col.accessor("requestedAt", { header: "Requested", cell: (i) => <span className="tnum text-ink-2">{fmtDate(i.getValue(), "MMM d, h:mm a")}</span> }),
      col.accessor((r) => r.appointment.date + r.appointment.session, { id: "appointment", header: "Appointment", cell: (i) => <span className="tnum text-ink-2">{fmtDate(i.row.original.appointment.date + "T00:00:00", "MMM d")} · {i.row.original.appointment.session}</span> }),
      col.accessor((r) => payOf.get(r.paymentId ?? "")?.status ?? "unpaid", { id: "payment", header: "Payment", cell: (i) => <PaymentBadge status={payOf.get(i.row.original.paymentId ?? "")?.status} /> }),
      col.accessor("window", { header: "Window", cell: (i) => <span className="tnum">W{i.getValue()}</span> }),
      col.accessor("stage", { header: "Status", sortingFn: (a, b) => STAGES.indexOf(a.original.stage) - STAGES.indexOf(b.original.stage), cell: (i) => <div className="flex gap-1"><StageBadge stage={i.getValue()} short /><ExceptionBadge ex={i.row.original.exception} /></div> }),
      col.accessor("expectedRelease", { header: "Expected", cell: (i) => <span className="tnum text-ink-2">{fmtDate(i.getValue() + "T00:00:00", "MMM d")}</span> }),
    ],
    [payOf],
  );

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter: q },
    onSortingChange: setSorting,
    onGlobalFilterChange: setQ,
    globalFilterFn: (row, _c, v: string) => {
      const t = v.toLowerCase();
      const r = row.original;
      return r.id.toLowerCase().includes(t) || r.studentId.toLowerCase().includes(t) || r.program.toLowerCase().includes(t) || r.assignee.toLowerCase().includes(t);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getRowCanExpand: () => true,
    initialState: { pagination: { pageSize: 15 } },
  });

  const exportCsv = () => {
    const rows = table.getFilteredRowModel().rows.map(({ original: r }) => ({
      reference: r.id, student_id: r.studentId, program: r.program, document: DOC_TYPES[r.docType].name, copies: r.copies,
      requested: r.requestedAt, appointment: `${r.appointment.date} ${r.appointment.session}`, payment: payOf.get(r.paymentId ?? "")?.status ?? "unpaid",
      window: r.window, assignee: r.assignee, stage: STAGE_LABEL[r.stage], exception: r.exception ?? "", expected_release: r.expectedRelease,
    }));
    downloadText(`regisync-requests-${Date.now()}.csv`, toCSV(rows));
  };

  return (
    <Panel strong className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reference, student ID, program, personnel…" className="pl-8" aria-label="Search requests" />
        </div>
        <Select value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Stage filter">
          <option value="all">All stages</option>
          {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          <option value="exception">With exceptions</option>
        </Select>
        <Select value={doc} onChange={(e) => setDoc(e.target.value)} aria-label="Document filter">
          <option value="all">All documents</option>
          {DOC_TYPE_IDS.map((d) => <option key={d} value={d}>{DOC_TYPES[d].short}</option>)}
        </Select>
        <Select value={pay} onChange={(e) => setPay(e.target.value)} aria-label="Payment filter">
          <option value="all">Any payment</option>
          <option value="unpaid">Unpaid</option>
          <option value="pending">Pending</option>
          <option value="verified">Verified</option>
          <option value="failed">Failed</option>
        </Select>
        <label className="flex items-center gap-2 px-1 text-[12px] text-ink-2">
          <Switch checked={includeHistory} onCheckedChange={setIncludeHistory} label="Include history" /> History
        </label>
        <Button size="sm" variant="outline" onClick={exportCsv}><Download size={14} /> CSV</Button>
      </div>
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[980px] text-[12.5px]">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line text-left">
                {hg.headers.map((h) => (
                  <th key={h.id} className="px-3 py-2.5 font-medium text-ink-3" aria-sort={h.column.getIsSorted() === "asc" ? "ascending" : h.column.getIsSorted() === "desc" ? "descending" : undefined}>
                    {h.column.getCanSort() && h.id !== "expand" ? (
                      <button className="focus-ring inline-flex items-center gap-1 rounded hover:text-ink" onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <ArrowDownUp size={11} className={h.column.getIsSorted() ? "text-accent" : "opacity-40"} />
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <FragmentRow key={row.id}>
                <tr className="cursor-pointer border-b border-line transition-colors hover:bg-[color-mix(in_oklab,var(--ink)_3%,transparent)]" onClick={() => openRequest(row.original.id)}>
                  {row.getVisibleCells().map((c) => (
                    <td key={c.id} className="px-3 py-2.5" onClick={c.column.id === "expand" ? (e) => e.stopPropagation() : undefined}>
                      {flexRender(c.column.columnDef.cell, c.getContext())}
                    </td>
                  ))}
                </tr>
                {row.getIsExpanded() && (
                  <tr className="border-b border-line bg-[color-mix(in_oklab,var(--ink)_2.5%,transparent)]">
                    <td colSpan={columns.length} className="px-6 py-4">
                      <div className="grid gap-4 text-[12px] sm:grid-cols-4">
                        <div><div className="text-ink-4">Student (synthetic)</div><div>{row.original.studentAlias} · {row.original.yearLevel}</div><div className="text-ink-3">{row.original.program}</div></div>
                        <div><div className="text-ink-4">Purpose</div><div>{row.original.purpose}</div></div>
                        <div><div className="text-ink-4">Assigned</div><div>{row.original.assignee}</div></div>
                        <div className="flex items-start justify-end gap-2">{!row.original.historical && <NextAction req={row.original} />}<Button size="sm" variant="outline" onClick={() => openRequest(row.original.id)}>Open workspace</Button></div>
                      </div>
                    </td>
                  </tr>
                )}
              </FragmentRow>
            ))}
          </tbody>
        </table>
        {data.length === 0 && <EmptyState title="No requests match" body="Adjust filters or include historical records." />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-[12px] text-ink-3">
        <span className="tnum">
          {table.getFilteredRowModel().rows.length} records · page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
        </span>
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>Previous</Button>
          <Button size="sm" variant="outline" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>Next</Button>
        </div>
      </div>
    </Panel>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

/* ───────────────────────── Release desk ───────────────────────── */

function ReleaseDesk({ initialToken }: { initialToken: string }) {
  const requests = useStore((s) => s.requests);
  const release = useStore((s) => s.releaseWithClaim);
  const openRequest = useStore((s) => s.openRequest);
  const canRelease = useCan("release");
  const [token, setToken] = useState(initialToken);
  const [scanning, setScanning] = useState(false);
  const [claimedBy, setClaimedBy] = useState<"self" | "representative">("self");
  const [rep, setRep] = useState("");
  const [idOk, setIdOk] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => setToken(initialToken), [initialToken]);

  const clean = token.trim().toUpperCase();
  const match = requests.find((r) => r.claim?.token === clean);
  const check = clean ? checkClaim(match, clean) : null;
  const ready = requests.filter((r) => r.stage === "ready" && r.claim?.status === "active");
  const recent = requests.filter((r) => !r.historical && r.stage === "released").slice(0, 5);

  const simulateScan = (t: string) => {
    setScanning(true);
    setResult(null);
    setIdOk(false);
    setTimeout(() => {
      setToken(t);
      setScanning(false);
    }, 900);
  };

  const doRelease = () => {
    const r = release(clean, { claimedBy, representativeName: rep, idVerified: idOk });
    if (r.ok) {
      setResult({ ok: true, msg: `${r.requestId} released. Token invalidated — it cannot be used again.` });
      toast.success("Document released", { description: r.requestId });
    } else setResult({ ok: false, msg: r.reason });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
      <Panel strong className="p-5">
        <div className="eyebrow">Claim verification</div>
        <h2 className="mt-1 text-[18px] font-semibold">Scan or enter claim token</h2>
        <div className="relative mt-4 grid h-48 place-items-center overflow-hidden rounded-2xl bg-[#0e0f10]">
          <div className="absolute inset-6 rounded-xl border-2 border-dashed border-white/25" />
          {scanning && <motion.div className="absolute inset-x-6 h-0.5 bg-[var(--accent)] shadow-[0_0_14px_var(--accent)]" initial={{ top: "15%" }} animate={{ top: ["15%", "85%", "15%"] }} transition={{ duration: 1.2, ease: "easeInOut" }} />}
          <div className="relative text-center text-[12px] text-white/60">
            <ScanLine size={26} className="mx-auto mb-2 text-white/70" />
            {scanning ? "Reading QR…" : match ? <span className="font-mono text-white">{clean}</span> : "Simulated scanner — pick a claim slip below"}
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <Input value={token} onChange={(e) => { setToken(e.target.value); setResult(null); }} placeholder="RS-XXXX-XXXX-XXXX" className="font-mono uppercase" aria-label="Claim token" />
        </div>

        {check && !scanning && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={cn("mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12.5px]", check.ok ? "bg-sage-soft text-sage" : "bg-rose-soft text-rose")}>
            {check.ok ? <CheckCircle2 size={15} className="mt-px" /> : <XCircle size={15} className="mt-px" />}
            <span>{check.ok ? `Valid token for ${match!.id} — ${DOC_TYPES[match!.docType].name}` : check.reason}</span>
          </motion.div>
        )}

        {check?.ok && match && (
          <div className="mt-4 space-y-3 rounded-2xl border border-line p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] font-semibold">{match.studentAlias} <span className="text-ink-4">(synthetic)</span></div>
                <div className="font-mono text-[11.5px] text-ink-3">{match.studentId}</div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => openRequest(match.id)}>Details</Button>
            </div>
            <Segmented
              layoutId="claimant"
              value={claimedBy}
              onChange={setClaimedBy}
              size="sm"
              options={[{ value: "self", label: <><UserCheck size={13} /> Student</> }, { value: "representative", label: <><Users size={13} /> Representative</> }]}
            />
            {claimedBy === "representative" && (
              <div>
                <Label htmlFor="rep">Authorized representative name</Label>
                <Input id="rep" value={rep} onChange={(e) => setRep(e.target.value)} placeholder="As written on authorization letter" />
              </div>
            )}
            <label className="flex items-start gap-2.5 text-[12.5px] text-ink-2">
              <input type="checkbox" checked={idOk} onChange={(e) => setIdOk(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--sage)]" />
              {claimedBy === "self" ? "Valid ID presented and matches the record" : "Authorization letter, representative ID and student ID copy verified"}
            </label>
            <Button variant="success" className="w-full" disabled={!canRelease} onClick={doRelease}>
              <ShieldCheck size={15} /> {canRelease ? "Release document" : "Your role cannot release documents"}
            </Button>
          </div>
        )}
        {result && (
          <p className={cn("mt-3 rounded-xl px-3 py-2.5 text-[12.5px]", result.ok ? "bg-sage-soft text-sage" : "bg-rose-soft text-rose")}>{result.msg}</p>
        )}
      </Panel>

      <div className="space-y-4">
        <Panel className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="eyebrow">Ready for pickup · tap to simulate scan</div>
            <span className="tnum text-[12px] text-ink-3">{ready.length}</span>
          </div>
          <ul className="scroll-thin max-h-[260px] space-y-1 overflow-y-auto">
            {ready.map((r) => (
              <li key={r.id}>
                <button onClick={() => simulateScan(r.claim!.token)} className="focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-line">
                  <Ticket size={14} className="text-sage" />
                  <span className="font-mono text-[12px]">{r.claim!.token}</span>
                  <span className="ml-auto truncate text-[11.5px] text-ink-3">{DOC_TYPES[r.docType].short}</span>
                </button>
              </li>
            ))}
            {ready.length === 0 && <EmptyState title="Nothing ready for pickup" body="Certified documents appear here with active claim tokens." />}
          </ul>
        </Panel>
        {match && <ClaimSlip req={match} />}
        {!match && recent.length > 0 && (
          <Panel className="p-4">
            <div className="eyebrow mb-2">Recently released · try re-scanning (duplicate prevention)</div>
            <ul className="space-y-1">
              {recent.map((r) => (
                <li key={r.id}>
                  <button onClick={() => simulateScan(r.claim?.token ?? "")} className="focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-line">
                    <span className="font-mono text-[12px] text-ink-3 line-through">{r.claim?.token}</span>
                    <span className="ml-auto text-[11.5px] text-ink-4">{STAGE_SHORT[r.stage]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
