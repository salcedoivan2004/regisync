"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BadgeCheck, Ban, CheckCheck, Download, Receipt, Scale, Search, ShieldAlert, Wallet } from "lucide-react";
import { toast } from "sonner";
import { DOC_TYPES, PAYMENT_METHOD_LABEL, peso } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import type { Payment, PaymentMethod } from "@/lib/types";
import { isoDay } from "@/lib/seed";
import { cn, downloadText, fmtDate, fmtDateTime, toCSV, ago } from "@/lib/utils";
import { MethodLabel, PageHeader, PaymentBadge, report, useCan } from "../shared";
import { Badge, Button, EmptyState, Input, Panel, PanelHeader, Segmented, Select, SyntheticNote, Textarea } from "../ui/primitives";
import { ChartFrame, ChartTooltip, axisProps, gridProps } from "../charts";
import { Modal } from "../ui/overlay";

const METHOD_COLORS: Record<PaymentMethod, string> = { gcash: "#2f6fd6", maya: "#1a9e63", bank: "var(--c7)", cashier: "var(--c4)" };

export function Payments() {
  const payments = useStore((s) => s.payments);
  const requests = useStore((s) => s.requests);
  const verify = useStore((s) => s.verifyPayment);
  const fail = useStore((s) => s.failPayment);
  const reconcile = useStore((s) => s.reconcile);
  const openRequest = useStore((s) => s.openRequest);
  const canVerify = useCan("payment.verify");
  const canReconcile = useCan("payment.reconcile");
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<"all" | Payment["status"]>("all");
  const [method, setMethod] = useState<"all" | PaymentMethod>("all");
  const [q, setQ] = useState("");
  const [rejecting, setRejecting] = useState<Payment | null>(null);
  const [reason, setReason] = useState("");
  const [remarks, setRemarks] = useState("");
  const [page, setPage] = useState(0);

  const reqOf = useMemo(() => new Map(requests.map((r) => [r.id, r])), [requests]);
  const today = isoDay(new Date());

  const m = useMemo(() => {
    const pending = payments.filter((p) => p.status === "pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const verified = payments.filter((p) => p.status === "verified");
    const vToday = verified.filter((p) => p.verifiedAt?.slice(0, 10) === today);
    const failed = payments.filter((p) => p.status === "failed");
    const unreconciled = verified.filter((p) => !p.reconciled);
    const daily: { day: string; total: number; count: number }[] = [];
    for (let i = 20; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      const k = isoDay(d);
      const xs = verified.filter((p) => p.verifiedAt?.slice(0, 10) === k);
      daily.push({ day: k, total: xs.reduce((a, p) => a + p.amount, 0), count: xs.length });
    }
    const methods = (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((k) => ({ key: k, name: PAYMENT_METHOD_LABEL[k], value: verified.filter((p) => p.method === k).length }));
    const avgVerifyMin =
      verified.slice(0, 400).reduce((a, p) => a + (new Date(p.verifiedAt!).getTime() - new Date(p.createdAt).getTime()) / 60000, 0) / Math.max(1, Math.min(400, verified.length));
    return { pending, verified, vToday, failed, unreconciled, daily, methods, avgVerifyMin };
  }, [payments, today]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return payments
      .filter((p) => (status === "all" || p.status === status) && (method === "all" || p.method === method))
      .filter((p) => !t || p.ref.toLowerCase().includes(t) || p.requestId.toLowerCase().includes(t) || (p.receiptNo ?? "").toLowerCase().includes(t))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [payments, status, method, q]);
  const pageRows = filtered.slice(page * 12, page * 12 + 12);
  const sel = payments.find((p) => p.id === selected) ?? m.pending[0];

  const exportCsv = () =>
    downloadText(
      `regisync-payments-${today}.csv`,
      toCSV(
        filtered.map((p) => ({
          reference: p.ref, request: p.requestId, amount_php_simulated: p.amount.toFixed(2), method: PAYMENT_METHOD_LABEL[p.method], status: p.status,
          submitted: p.createdAt, verified: p.verifiedAt ?? "", verified_by: p.verifiedBy ?? "", receipt: p.receiptNo ?? "", reconciled: p.reconciled ? "yes" : "no",
        })),
      ),
    );

  return (
    <div>
      <PageHeader
        eyebrow="Cashier's Office · Integrated"
        title="Payments &"
        italic="Transactions"
        description="Verify simulated online and on-site payments. Verification instantly synchronizes the registrar pipeline, print eligibility, dashboards and the student's preview. No real financial transactions are processed."
        actions={<Button variant="outline" onClick={exportCsv}><Download size={14} /> Export CSV</Button>}
      />

      {/* Financial summary — ledger-style hero */}
      <Panel strong className="relative mb-4 overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,var(--sage-soft),transparent_70%)]" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <div className="eyebrow">Verified collections today · simulated</div>
            <motion.div key={m.vToday.length} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className="tnum mt-2 text-[40px] font-semibold leading-none tracking-[-0.035em]">
              {peso(m.vToday.reduce((a, p) => a + p.amount, 0))}
            </motion.div>
            <div className="mt-2 text-[12px] text-ink-3">{m.vToday.length} receipts issued · avg. verification {m.avgVerifyMin > 120 ? `${(m.avgVerifyMin / 60).toFixed(1)} h` : `${m.avgVerifyMin.toFixed(0)} min`}</div>
          </div>
          {[
            { label: "Pending verification", v: m.pending.length, sub: peso(m.pending.reduce((a, p) => a + p.amount, 0)), tone: "text-amber" },
            { label: "Failed / rejected", v: m.failed.length, sub: "requires student retry", tone: "text-rose" },
            { label: "Unreconciled", v: m.unreconciled.length, sub: `${(((m.verified.length - m.unreconciled.length) / Math.max(1, m.verified.length)) * 100).toFixed(1)}% reconciled`, tone: "text-azure" },
          ].map((k) => (
            <div key={k.label} className="border-line sm:border-l sm:pl-5">
              <div className="eyebrow">{k.label}</div>
              <div className={cn("tnum mt-2 text-[28px] font-semibold leading-none tracking-tight", k.tone)}>{k.v}</div>
              <div className="tnum mt-1.5 text-[11.5px] text-ink-3">{k.sub}</div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        {/* Verification queue */}
        <Panel className="flex flex-col">
          <PanelHeader eyebrow="Verification queue" title={`${m.pending.length} awaiting cashier action`} action={!canVerify && <Badge tone="warning"><ShieldAlert size={12} /> Cashier role required</Badge>} />
          <ul className="scroll-thin mt-2 max-h-[420px] flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
            <AnimatePresence initial={false}>
              {m.pending.map((p) => {
                const r = reqOf.get(p.requestId);
                return (
                  <motion.li key={p.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40, transition: { duration: 0.25 } }}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelected(p.id)}
                      onKeyDown={(e) => e.key === "Enter" && setSelected(p.id)}
                      className={cn("focus-ring flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 transition-colors", sel?.id === p.id ? "border-line-strong bg-glass-solid" : "border-transparent hover:bg-line")}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12px]">{p.ref}</span>
                          <MethodLabel m={p.method} />
                        </div>
                        <div className="mt-0.5 truncate text-[11.5px] text-ink-3">
                          {p.requestId} · {r ? DOC_TYPES[r.docType].short : ""} · {ago(p.createdAt)}
                        </div>
                      </div>
                      <div className="tnum text-[15px] font-semibold">{peso(p.amount)}</div>
                      {canVerify && (
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); setRejecting(p); }} aria-label={`Reject ${p.ref}`}>
                            <Ban size={13} />
                          </Button>
                          <Button size="sm" variant="success" onClick={(e) => { e.stopPropagation(); report(verify(p.id), `Verified ${p.ref} — registrar synchronized`); }}>
                            <BadgeCheck size={14} /> Verify
                          </Button>
                        </div>
                      )}
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
            {m.pending.length === 0 && <EmptyState icon={<CheckCheck size={18} />} title="Queue clear" body="New simulated payments from the Student Experience Preview will appear here." />}
          </ul>
        </Panel>

        {/* Receipt preview */}
        <Panel className="p-5">
          <div className="eyebrow mb-3">Receipt preview</div>
          {sel ? <ReceiptCard p={sel} onOpen={() => openRequest(sel.requestId)} /> : <EmptyState icon={<Receipt size={18} />} title="Select a transaction" />}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <ChartFrame eyebrow="Daily payment totals" title="Verified collections (simulated ₱)" filename="daily-payments">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={m.daily} margin={{ top: 6, right: 8, left: 4, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="day" {...axisProps} tickFormatter={(d) => fmtDate(d + "T00:00:00", "MMM d")} minTickGap={20} />
              <YAxis {...axisProps} width={56} tickFormatter={(v) => `₱${(v / 1000).toFixed(1)}k`} />
              <Tooltip content={<ChartTooltip labelFormatter={(d: string) => fmtDate(d + "T00:00:00", "EEE, MMM d")} />} cursor={{ fill: "var(--line)" }} />
              <Bar dataKey="total" name="₱ verified" fill="var(--c3)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
        <ChartFrame eyebrow="Channels" title="Payment method distribution" filename="payment-methods">
          <div className="flex h-full items-center">
            <ResponsiveContainer width="55%" height="100%">
              <PieChart>
                <Pie data={m.methods} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="90%" paddingAngle={2} stroke="none">
                  {m.methods.map((x) => <Cell key={x.key} fill={METHOD_COLORS[x.key]} />)}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="flex-1 space-y-1.5 text-[12px]">
              {m.methods.map((x) => (
                <li key={x.key} className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: METHOD_COLORS[x.key] }} />
                  <span className="flex-1 text-ink-2">{x.name}</span>
                  <span className="tnum font-medium">{((x.value / Math.max(1, m.verified.length)) * 100).toFixed(0)}%</span>
                </li>
              ))}
            </ul>
          </div>
        </ChartFrame>
      </div>

      {/* Ledger */}
      <Panel strong className="mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="mr-auto px-2">
            <div className="eyebrow">Transaction ledger</div>
          </div>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
            <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Reference, request, receipt…" className="w-[220px] pl-8" aria-label="Search transactions" />
          </div>
          <Segmented layoutId="pay-status" size="sm" value={status} onChange={(v) => { setStatus(v); setPage(0); }} options={[{ value: "all", label: "All" }, { value: "pending", label: "Pending" }, { value: "verified", label: "Verified" }, { value: "failed", label: "Failed" }, { value: "cancelled", label: "Cancelled" }]} />
          <Select value={method} onChange={(e) => { setMethod(e.target.value as never); setPage(0); }} aria-label="Method filter">
            <option value="all">All methods</option>
            {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((k) => <option key={k} value={k}>{PAYMENT_METHOD_LABEL[k]}</option>)}
          </Select>
          {canReconcile && m.unreconciled.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => { m.unreconciled.forEach((p) => reconcile(p.id)); toast.success(`${m.unreconciled.length} transactions reconciled`); }}>
              <Scale size={14} /> Reconcile all ({m.unreconciled.length})
            </Button>
          )}
        </div>
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[860px] text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-left text-ink-3">
                {["Reference", "Request", "Method", "Submitted", "Verified", "Receipt", "Status", "Reconciled", "Amount"].map((h) => (
                  <th key={h} className={cn("px-3 py-2.5 font-medium", h === "Amount" && "text-right")}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((p) => (
                <tr key={p.id} onClick={() => setSelected(p.id)} className={cn("cursor-pointer border-b border-line hover:bg-[color-mix(in_oklab,var(--ink)_3%,transparent)]", sel?.id === p.id && "bg-[color-mix(in_oklab,var(--ink)_4%,transparent)]")}>
                  <td className="px-3 py-2.5 font-mono text-[11.5px]">{p.ref}</td>
                  <td className="px-3 py-2.5 font-mono text-[11.5px] text-ink-2">{p.requestId}</td>
                  <td className="px-3 py-2.5"><MethodLabel m={p.method} /></td>
                  <td className="tnum px-3 py-2.5 text-ink-2">{fmtDateTime(p.createdAt)}</td>
                  <td className="tnum px-3 py-2.5 text-ink-2">{fmtDateTime(p.verifiedAt)}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-ink-3">{p.receiptNo ?? "—"}</td>
                  <td className="px-3 py-2.5"><PaymentBadge status={p.status} /></td>
                  <td className="px-3 py-2.5">
                    {p.status === "verified" ? (
                      p.reconciled ? <span className="text-[12px] text-sage">✓ Matched</span> : canReconcile ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); reconcile(p.id); }}>Reconcile</Button> : <span className="text-[12px] text-ink-4">Open</span>
                    ) : <span className="text-ink-4">—</span>}
                  </td>
                  <td className="tnum px-3 py-2.5 text-right font-medium">{peso(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between p-3 text-[12px] text-ink-3">
          <span className="tnum">{filtered.length} transactions · total {peso(filtered.reduce((a, p) => a + p.amount, 0))} (simulated)</span>
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={(page + 1) * 12 >= filtered.length} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      </Panel>
      <SyntheticNote className="mt-4">All amounts, references and receipts are simulated. No payment credentials are collected and no funds move.</SyntheticNote>

      <Modal open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)} title={`Reject ${rejecting?.ref ?? ""}?`} description="The student is notified and may submit a new payment. This is logged to the check sheet.">
        <Select value={reason} onChange={(e) => setReason(e.target.value)} className="w-full" aria-label="Rejection reason">
          <option value="">Select reason…</option>
          <option>Reference not found in gateway settlement (simulated)</option>
          <option>Amount mismatch</option>
          <option>Duplicate submission</option>
          <option>Proof of payment unreadable</option>
        </Select>
        <Textarea className="mt-2" placeholder="Additional remarks (optional)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRejecting(null)}>Back</Button>
          <Button variant="danger" disabled={!reason} onClick={() => { if (report(fail(rejecting!.id, remarks.trim() ? `${reason} — ${remarks.trim()}` : reason), "Payment rejected")) { setRejecting(null); setReason(""); setRemarks(""); } }}>
            Reject payment
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function ReceiptCard({ p, onOpen }: { p: Payment; onOpen: () => void }) {
  return (
    <motion.div key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-2xl border border-line bg-glass-solid p-5">
      <div className="pointer-events-none absolute inset-0 grid -rotate-12 place-items-center text-[44px] font-bold tracking-[0.3em] text-[var(--accent)] opacity-[0.07]">SAMPLE</div>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--ink)] text-[var(--bg)]"><Wallet size={16} /></span>
          <div>
            <div className="text-[12.5px] font-semibold">Official receipt (simulated)</div>
            <div className="text-[11px] text-ink-3">Cashier&apos;s Office · Alangilan</div>
          </div>
        </div>
        <PaymentBadge status={p.status} />
      </div>
      <div className="tnum mt-5 text-[32px] font-semibold tracking-[-0.03em]">{peso(p.amount)}</div>
      <div className="mt-4 space-y-1.5 border-y border-dashed border-line-strong py-3">
        {p.breakdown.map((b) => (
          <div key={b.label} className="flex justify-between text-[12.5px]">
            <span className="text-ink-2">{b.label}</span>
            <span className="tnum">{peso(b.amount)}</span>
          </div>
        ))}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[12px]">
        {[
          ["Reference", p.ref],
          ["Receipt no.", p.receiptNo ?? "Pending"],
          ["Method", PAYMENT_METHOD_LABEL[p.method]],
          ["Submitted", fmtDateTime(p.createdAt)],
          ["Verified by", p.verifiedBy ?? "—"],
          ["Reconciled", p.reconciled ? "Yes" : "No"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-ink-4">{k}</dt>
            <dd className="truncate font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <Button size="sm" variant="outline" className="mt-4 w-full" onClick={onOpen}>Open linked request {p.requestId}</Button>
    </motion.div>
  );
}
