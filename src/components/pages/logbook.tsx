"use client";

import { Fragment, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  createColumnHelper, flexRender, getCoreRowModel, getExpandedRowModel, getFilteredRowModel, getPaginationRowModel,
  getSortedRowModel, useReactTable, type SortingState,
} from "@tanstack/react-table";
import { ArrowDownUp, BookOpen, ChevronDown, ChevronRight, Download, EyeOff, Search } from "lucide-react";
import { DOC_TYPES, DOC_TYPE_IDS, STAGES, STAGE_LABEL } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import { cn, downloadText, fmtDate, fmtDateTime, toCSV } from "@/lib/utils";
import { PageHeader, PaymentBadge, StageBadge } from "../shared";
import { Badge, Button, EmptyState, Input, Panel, Select, SyntheticNote } from "../ui/primitives";

interface Row {
  ref: string;
  studentId: string;
  program: string;
  docType: string;
  docName: string;
  requested: string;
  evaluated?: string;
  released?: string;
  window: number;
  payment?: "pending" | "verified" | "failed" | "cancelled";
  stage: (typeof STAGES)[number];
  remarks: string;
  history: { at: string; action: string; actor: string }[];
  stageTimes: Record<string, string | undefined>;
}

const col = createColumnHelper<Row>();

/** Masks student IDs for roles that do not handle individual documents. */
const mask = (id: string) => id.replace(/\d{3}$/, "***");

export function Logbook() {
  const sp = useSearchParams();
  const role = useStore((s) => s.role);
  const requests = useStore((s) => s.requests);
  const payments = useStore((s) => s.payments);
  const openRequest = useStore((s) => s.openRequest);
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [doc, setDoc] = useState("all");
  const [win, setWin] = useState("all");
  const [stage, setStage] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sorting, setSorting] = useState<SortingState>([{ id: "requested", desc: true }]);
  const masked = role !== "registrar";

  const rows = useMemo<Row[]>(() => {
    const payOf = new Map(payments.map((p) => [p.id, p.status]));
    return requests
      .filter((r) => (doc === "all" || r.docType === doc) && (win === "all" || r.window === Number(win)) && (stage === "all" || r.stage === stage))
      .filter((r) => (!from || r.requestedAt.slice(0, 10) >= from) && (!to || r.requestedAt.slice(0, 10) <= to))
      .map((r) => ({
        ref: r.id,
        studentId: masked ? mask(r.studentId) : r.studentId,
        program: r.program,
        docType: r.docType,
        docName: DOC_TYPES[r.docType].name,
        requested: r.requestedAt,
        evaluated: r.qa.reviewedAt ?? (r.stageTimes.certification as string | undefined),
        released: r.stageTimes.released,
        window: r.window,
        payment: payOf.get(r.paymentId ?? ""),
        stage: r.stage,
        remarks: [
          r.exception ? r.exception.replace("_", " ") : "",
          r.qa.rework.length ? `${r.qa.rework.length} rework` : "",
          r.legacyRecord ? "legacy record" : "",
          r.claim?.claimedBy === "representative" ? "claimed by representative" : "",
          r.priority === "rush" ? "priority" : "",
        ].filter(Boolean).join("; "),
        history: r.history.map((h) => ({ at: h.at, action: h.action, actor: h.actor })),
        stageTimes: r.stageTimes as Record<string, string | undefined>,
      }));
  }, [requests, payments, doc, win, stage, from, to, masked]);

  const columns = useMemo(
    () => [
      col.display({
        id: "x",
        cell: ({ row }) => (
          <button onClick={(e) => { e.stopPropagation(); row.toggleExpanded(); }} className="focus-ring rounded p-1 text-ink-3" aria-label="Toggle details" aria-expanded={row.getIsExpanded()}>
            {row.getIsExpanded() ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ),
      }),
      col.accessor("ref", { header: "Transaction", cell: (i) => <span className="font-mono text-[11.5px]">{i.getValue()}</span> }),
      col.accessor("studentId", { header: "Student ID", cell: (i) => <span className="font-mono text-[11.5px] text-ink-2">{i.getValue()}</span> }),
      col.accessor("program", { header: "Program", cell: (i) => <span className="text-ink-2">{i.getValue().replace("BS ", "")}</span> }),
      col.accessor("docType", { header: "Document", cell: (i) => <span className="font-mono text-[11px] font-semibold">{i.getValue()}</span> }),
      col.accessor("requested", { header: "Requested", cell: (i) => <span className="tnum">{fmtDate(i.getValue(), "MM/dd/yy")}</span> }),
      col.accessor("evaluated", { header: "Evaluated", cell: (i) => <span className="tnum text-ink-2">{i.getValue() ? fmtDate(i.getValue(), "MM/dd/yy") : "—"}</span> }),
      col.accessor("released", { header: "Released", cell: (i) => <span className="tnum text-ink-2">{i.getValue() ? fmtDate(i.getValue(), "MM/dd/yy") : "—"}</span> }),
      col.accessor("window", { header: "Win.", cell: (i) => <span className="tnum">{i.getValue()}</span> }),
      col.accessor("payment", { header: "Payment", cell: (i) => <PaymentBadge status={i.getValue()} /> }),
      col.accessor("stage", { header: "Status", sortingFn: (a, b) => STAGES.indexOf(a.original.stage) - STAGES.indexOf(b.original.stage), cell: (i) => <StageBadge stage={i.getValue()} short /> }),
      col.accessor("remarks", { header: "Remarks", cell: (i) => <span className="text-[11.5px] text-ink-3">{i.getValue() || "—"}</span> }),
    ],
    [],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, globalFilter: q },
    onSortingChange: setSorting,
    onGlobalFilterChange: setQ,
    globalFilterFn: (row, _c, v: string) => {
      const t = String(v).toLowerCase();
      const r = row.original;
      return [r.ref, r.studentId, r.program, r.docName, r.remarks].some((x) => x.toLowerCase().includes(t));
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getRowCanExpand: () => true,
    initialState: { pagination: { pageSize: 20 } },
  });

  const exportCsv = () =>
    downloadText(
      `regisync-logbook-${new Date().toISOString().slice(0, 10)}.csv`,
      toCSV(
        table.getFilteredRowModel().rows.map(({ original: r }) => ({
          transaction_reference: r.ref, student_id: r.studentId, program: r.program, document_type: r.docName,
          date_requested: r.requested.slice(0, 10), date_evaluated: r.evaluated?.slice(0, 10) ?? "", date_released: r.released?.slice(0, 10) ?? "",
          window: r.window, payment_status: r.payment ?? "unpaid", processing_status: STAGE_LABEL[r.stage], remarks: r.remarks,
        })),
      ),
    );

  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <div>
      <PageHeader
        eyebrow="Records · Automatically maintained"
        title="Digital"
        italic="Logbook"
        description="The digital equivalent of the registrar's transaction logbook. Entries are created and updated automatically as transactions advance — no manual encoding."
        actions={<Button variant="outline" onClick={exportCsv}><Download size={14} /> Export CSV</Button>}
      />
      <Panel strong className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search transaction, student ID, program, remarks…" className="pl-8" aria-label="Search logbook" />
          </div>
          <Select value={doc} onChange={(e) => setDoc(e.target.value)} aria-label="Document type">
            <option value="all">All documents</option>
            {DOC_TYPE_IDS.map((d) => <option key={d} value={d}>{DOC_TYPES[d].short}</option>)}
          </Select>
          <Select value={win} onChange={(e) => setWin(e.target.value)} aria-label="Window">
            <option value="all">All windows</option>
            {[1, 2, 3, 4, 5, 6, 7].map((w) => <option key={w} value={w}>Window {w}</option>)}
          </Select>
          <Select value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Status">
            <option value="all">All statuses</option>
            {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </Select>
          <div className="flex items-center gap-1.5 text-[12px] text-ink-3">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-[140px]" aria-label="From date" />
            to
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-[140px]" aria-label="To date" />
          </div>
        </div>
        {masked && (
          <div className="flex items-center gap-2 border-b border-line bg-azure-soft px-4 py-2 text-[11.5px] text-azure">
            <EyeOff size={13} /> Student identifiers are partially masked for your role (confidentiality control).
          </div>
        )}
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[1100px] text-[12.5px]">
            <thead className="sticky top-0 bg-glass-solid">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-line text-left">
                  {hg.headers.map((h) => (
                    <th key={h.id} className="whitespace-nowrap px-3 py-2.5 font-medium text-ink-3">
                      {h.column.getCanSort() && h.id !== "x" ? (
                        <button onClick={h.column.getToggleSortingHandler()} className="focus-ring inline-flex items-center gap-1 rounded hover:text-ink">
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
                <Fragment key={row.id}>
                  <tr className={cn("cursor-pointer border-b border-line hover:bg-[color-mix(in_oklab,var(--ink)_3%,transparent)]", q && row.original.ref === q && "bg-accent-soft")} onClick={() => openRequest(row.original.ref)}>
                    {row.getVisibleCells().map((c) => (
                      <td key={c.id} className="whitespace-nowrap px-3 py-2">{flexRender(c.column.columnDef.cell, c.getContext())}</td>
                    ))}
                  </tr>
                  {row.getIsExpanded() && (
                    <tr className="border-b border-line bg-[color-mix(in_oklab,var(--ink)_2.5%,transparent)]">
                      <td colSpan={columns.length} className="px-8 py-4">
                        <div className="grid gap-4 md:grid-cols-[1fr_1.4fr]">
                          <div>
                            <div className="eyebrow mb-2">Stage timestamps</div>
                            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11.5px]">
                              {STAGES.map((s) => (
                                <Fragment key={s}>
                                  <dt className="text-ink-4">{STAGE_LABEL[s]}</dt>
                                  <dd className="tnum">{fmtDateTime(row.original.stageTimes[s])}</dd>
                                </Fragment>
                              ))}
                            </dl>
                          </div>
                          <div>
                            <div className="eyebrow mb-2">Transaction history</div>
                            {row.original.history.length ? (
                              <ul className="space-y-1 text-[11.5px]">
                                {row.original.history.slice(-8).map((h, i) => (
                                  <li key={i}><span className="tnum text-ink-4">{fmtDateTime(h.at)}</span> · {h.action} <span className="text-ink-4">— {h.actor}</span></li>
                                ))}
                              </ul>
                            ) : (
                              <Badge>Historical seed record</Badge>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
          {filteredCount === 0 && <EmptyState icon={<BookOpen size={18} />} title="No logbook entries" body="Try widening the date range or clearing filters." />}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-[12px] text-ink-3">
          <span className="tnum">{filteredCount} entries · page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span>
          <div className="flex items-center gap-1.5">
            <Select value={table.getState().pagination.pageSize} onChange={(e) => table.setPageSize(Number(e.target.value))} className="h-8" aria-label="Rows per page">
              {[20, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
            </Select>
            <Button size="sm" variant="outline" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>Previous</Button>
            <Button size="sm" variant="outline" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>Next</Button>
          </div>
        </div>
      </Panel>
      <SyntheticNote className="mt-4" />
    </div>
  );
}
