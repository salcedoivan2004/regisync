"use client";

import { useShallow } from "zustand/react/shallow";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Check, ChevronLeft, CreditCard, Landmark, QrCode, Receipt, Star, Wallet, X, Building2, Loader2 } from "lucide-react";
import { DOC_TYPES, STAGES, STAGE_LABEL, feeBreakdown, peso } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import type { DocRequest, PaymentMethod } from "@/lib/types";
import { stageIndex } from "@/lib/workflow";
import { cn, fmtDate, fmtDateTime, ago } from "@/lib/utils";
import { ClaimSlip } from "./claim-slip";
import { Select } from "../ui/primitives";
import { FloatingPortal } from "../ui/floating-portal";
import { report } from "../shared";

type Screen = "home" | "pay" | "receipt" | "claim" | "feedback" | "alerts";

const STUDENT_COPY: Record<string, string> = {
  received: "Your request was received from the Online Document Request System.",
  awaiting_payment: "Fees are ready. Pay online to skip the cashier line.",
  payment_verified: "Payment confirmed by the Cashier's Office.",
  preparation: "The Registrar is preparing your document.",
  quality: "Your document is being checked for accuracy.",
  certification: "Your document is being signed and sealed.",
  ready: "Ready for pickup — bring your digital claim slip.",
  released: "Document released. Thank you!",
};

/**
 * Interactive mobile preview of PROPOSED student-facing features.
 * Reads and writes the same store as the admin portal — every student
 * action creates real (simulated) transactions visible to staff.
 */
export function StudentPhone({ requestId, scale = 1 }: { requestId: string; scale?: number }) {
  const req = useStore((s) => s.requests.find((r) => r.id === requestId));
  const pay = useStore((s) => (req?.paymentId ? s.payments.find((p) => p.id === req.paymentId) : undefined));
  const notes = useStore(useShallow((s) => s.notifications.filter((n) => n.audience === "student" && n.requestId === requestId)));
  const [screen, setScreen] = useState<Screen>("home");
  const [toast, setToast] = useState<string | null>(null);
  const lastNote = notes[0];

  useEffect(() => {
    if (!lastNote) return;
    setToast(lastNote.title);
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [lastNote?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!req) return null;
  return (
    <div className="mx-auto" style={{ width: 300 * scale }}>
      <div
        className="relative overflow-hidden rounded-[44px] border-[7px] border-[#1b1b1d] bg-[#f6f4f0] text-[#1d1c1a] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.45)] dark:border-[#2a2a2d]"
        style={{ height: 610 * scale, fontSize: 13 * scale }}
      >
        <div className="absolute left-1/2 top-2 z-30 h-[22px] w-[90px] -translate-x-1/2 rounded-full bg-[#1b1b1d]" />
        <div className="flex items-center justify-between px-6 pt-3 text-[11px] font-semibold">
          <span className="tnum">9:41</span>
          <span className="text-[9px] tracking-wider text-[#9b2c2c]">DEMO</span>
        </div>
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ y: -60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -60, opacity: 0 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
              className="absolute inset-x-3 top-9 z-40 flex items-center gap-2 rounded-2xl bg-white/90 p-2.5 shadow-lg backdrop-blur"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#9b2c2c] text-white">
                <Bell size={13} />
              </span>
              <span className="min-w-0">
                <span className="block text-[9.5px] uppercase tracking-wide text-[#888]">REGISYNC · now</span>
                <span className="block truncate text-[11.5px] font-semibold">{toast}</span>
              </span>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="scroll-thin absolute inset-x-0 bottom-[58px] top-8 overflow-y-auto px-4 pb-4 pt-3">
          <AnimatePresence mode="wait">
            <motion.div key={screen} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
              {screen === "home" && <HomeScreen req={req} payStatus={pay?.status} go={setScreen} />}
              {screen === "pay" && <PayScreen req={req} back={() => setScreen("home")} />}
              {screen === "receipt" && <ReceiptScreen requestId={req.id} back={() => setScreen("home")} />}
              {screen === "claim" && (
                <div>
                  <Back onClick={() => setScreen("home")} />
                  {req.claim ? <ClaimSlip req={req} className="!rounded-2xl !border-[#e5e1da] !bg-white !p-4 [&_*]:!text-[#1d1c1a]" /> : <p className="text-[12px] text-[#777]">Your claim slip appears once the document is certified.</p>}
                </div>
              )}
              {screen === "feedback" && <FeedbackScreen req={req} back={() => setScreen("home")} />}
              {screen === "alerts" && (
                <div>
                  <Back onClick={() => setScreen("home")} />
                  <div className="mb-2 text-[15px] font-semibold">Notifications</div>
                  {notes.length === 0 && <p className="text-[12px] text-[#888]">No notifications yet.</p>}
                  <ul className="space-y-2">
                    {notes.map((n) => (
                      <li key={n.id} className="rounded-xl bg-white p-2.5 text-[11.5px] shadow-sm">
                        <div className="font-semibold">{n.title}</div>
                        <div className="text-[#777]">{n.body}</div>
                        <div className="mt-0.5 text-[10px] text-[#aaa]">{ago(n.at)}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        <nav className="absolute inset-x-0 bottom-0 flex h-[58px] items-start justify-around border-t border-[#e8e4dd] bg-white/85 pt-2 backdrop-blur" aria-label="Student preview navigation">
          {[
            { k: "home", icon: <Building2 size={17} />, label: "Track" },
            { k: "pay", icon: <Wallet size={17} />, label: "Pay" },
            { k: "claim", icon: <QrCode size={17} />, label: "Claim" },
            { k: "alerts", icon: <Bell size={17} />, label: "Alerts" },
          ].map((t) => (
            <button key={t.k} onClick={() => setScreen(t.k as Screen)} className={cn("flex flex-col items-center gap-0.5 text-[9.5px]", screen === t.k ? "text-[#9b2c2c]" : "text-[#999]")}>
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
      </div>
      <p className="mt-2 text-center text-[10.5px] leading-snug text-ink-4">Demonstration of proposed student-facing features — not an official student portal.</p>
    </div>
  );
}

function Back({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="mb-2 flex items-center gap-0.5 text-[12px] text-[#9b2c2c]">
      <ChevronLeft size={14} /> Back
    </button>
  );
}

function HomeScreen({ req, payStatus, go }: { req: DocRequest; payStatus?: string; go: (s: Screen) => void }) {
  const cur = stageIndex(req.stage);
  const cfg = DOC_TYPES[req.docType];
  const total = feeBreakdown(req.docType, req.copies, req.priority === "rush").reduce((a, b) => a + b.amount, 0);
  const needsPay = (req.stage === "received" || req.stage === "awaiting_payment") && (!payStatus || payStatus === "failed" || payStatus === "cancelled");
  return (
    <div>
      <div className="text-[11px] text-[#888]">Hello, {req.studentAlias.split(" ").slice(-1)[0]}</div>
      <div className="text-[17px] font-semibold leading-tight">My document request</div>
      <div className="mt-3 rounded-2xl bg-white p-3.5 shadow-sm">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[13px] font-semibold">{cfg.name}</div>
            <div className="font-mono text-[10.5px] text-[#888]">{req.id}</div>
          </div>
          <div className="tnum text-[13px] font-semibold">{peso(total)}</div>
        </div>
        <p className="mt-2 text-[11.5px] leading-snug text-[#555]">{req.exception === "cancelled" ? "This request was cancelled." : STUDENT_COPY[req.stage]}</p>
        {needsPay && req.exception !== "cancelled" && (
          <button onClick={() => go("pay")} className="mt-3 h-9 w-full rounded-xl bg-[#1d1c1a] text-[12.5px] font-semibold text-white">
            Review fees & pay online
          </button>
        )}
        {payStatus === "pending" && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#fbf1df] px-3 py-2 text-[11.5px] text-[#8a5a10]">
            <Loader2 size={13} className="animate-spin" /> Awaiting cashier verification
          </div>
        )}
        {payStatus === "verified" && (
          <button onClick={() => go("receipt")} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e5e1da] py-2 text-[12px]">
            <Receipt size={13} /> View digital receipt
          </button>
        )}
        {req.stage === "ready" && (
          <button onClick={() => go("claim")} className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#3f7559] text-[12.5px] font-semibold text-white">
            <QrCode size={14} /> Show claim slip
          </button>
        )}
        {req.stage === "released" && !req.feedbackId && (
          <button onClick={() => go("feedback")} className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#1d1c1a] text-[12.5px] font-semibold text-white">
            <Star size={14} /> Rate this service
          </button>
        )}
      </div>
      <div className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-[#999]">Progress</div>
      <ol className="mt-2 space-y-0">
        {STAGES.map((s, i) => {
          const done = i < cur || req.stage === "released";
          const active = i === cur && req.stage !== "released";
          return (
            <li key={s} className="flex gap-3">
              <div className="flex flex-col items-center">
                <motion.span
                  layout
                  className={cn("grid h-5 w-5 place-items-center rounded-full border-2", done ? "border-[#3f7559] bg-[#3f7559] text-white" : active ? "border-[#9b2c2c] bg-white" : "border-[#ddd] bg-white")}
                >
                  {done && <Check size={11} strokeWidth={3} />}
                  {active && <span className="h-2 w-2 rounded-full bg-[#9b2c2c]" />}
                </motion.span>
                {i < STAGES.length - 1 && <span className={cn("w-0.5 flex-1", done ? "bg-[#3f7559]" : "bg-[#e5e1da]")} style={{ minHeight: 18 }} />}
              </div>
              <div className="pb-2.5">
                <div className={cn("text-[12px] leading-5", active ? "font-semibold" : done ? "text-[#333]" : "text-[#aaa]")}>{STAGE_LABEL[s]}</div>
                {req.stageTimes[s] && <div className="tnum text-[10px] text-[#999]">{fmtDateTime(req.stageTimes[s])}</div>}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 rounded-2xl bg-white p-3 text-[11.5px] shadow-sm">
        <div className="text-[#888]">Scheduled pickup</div>
        <div className="font-semibold">
          {fmtDate(req.appointment.date + "T08:00:00", "EEE, MMM d")} · {req.appointment.session === "AM" ? "8:00–12:00" : "1:00–5:00"}
        </div>
      </div>
    </div>
  );
}

const METHODS: { m: PaymentMethod; label: string; icon: React.ReactNode; color: string }[] = [
  { m: "gcash", label: "GCash", icon: <Wallet size={15} />, color: "#2f6fd6" },
  { m: "maya", label: "Maya", icon: <CreditCard size={15} />, color: "#1a9e63" },
  { m: "bank", label: "Online banking", icon: <Landmark size={15} />, color: "#444" },
  { m: "cashier", label: "Pay at cashier", icon: <Building2 size={15} />, color: "#a86b12" },
];

function PayScreen({ req, back }: { req: DocRequest; back: () => void }) {
  const studentPay = useStore((s) => s.studentPay);
  const pay = useStore((s) => (req.paymentId ? s.payments.find((p) => p.id === req.paymentId) : undefined));
  const [method, setMethod] = useState<PaymentMethod>("gcash");
  const [busy, setBusy] = useState(false);
  const items = feeBreakdown(req.docType, req.copies, req.priority === "rush");
  const total = items.reduce((a, b) => a + b.amount, 0);
  const canPay = (req.stage === "received" || req.stage === "awaiting_payment") && (!pay || pay.status === "failed" || pay.status === "cancelled") && req.exception !== "cancelled";

  if (pay && (pay.status === "pending" || pay.status === "verified")) {
    return (
      <div>
        <Back onClick={back} />
        <div className="mt-6 flex flex-col items-center text-center">
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cn("grid h-14 w-14 place-items-center rounded-full", pay.status === "verified" ? "bg-[#3f7559] text-white" : "bg-[#fbf1df] text-[#a86b12]")}>
            {pay.status === "verified" ? <Check size={26} /> : <Loader2 size={24} className="animate-spin" />}
          </motion.div>
          <div className="mt-3 text-[15px] font-semibold">{pay.status === "verified" ? "Payment confirmed" : "Payment submitted"}</div>
          <p className="mt-1 text-[11.5px] text-[#777]">{pay.status === "verified" ? `Receipt ${pay.receiptNo}` : "The Cashier's Office will verify your simulated payment. You'll be notified here."}</p>
          <div className="tnum mt-3 text-[20px] font-semibold">{peso(pay.amount)}</div>
          <div className="font-mono text-[10.5px] text-[#999]">{pay.ref}</div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Back onClick={back} />
      <div className="text-[15px] font-semibold">Review fees</div>
      <div className="mt-2 rounded-2xl bg-white p-3 shadow-sm">
        {items.map((i) => (
          <div key={i.label} className="flex justify-between py-1 text-[12px]">
            <span className="text-[#555]">{i.label}</span>
            <span className="tnum">{peso(i.amount)}</span>
          </div>
        ))}
        <div className="mt-1 flex justify-between border-t border-dashed border-[#ddd] pt-2 text-[13px] font-semibold">
          <span>Total</span>
          <span className="tnum">{peso(total)}</span>
        </div>
      </div>
      <div className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-[#999]">Payment method (simulated)</div>
      <div className="mt-2 space-y-1.5">
        {METHODS.map((x) => (
          <button key={x.m} onClick={() => setMethod(x.m)} className={cn("flex w-full items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 text-[12.5px]", method === x.m ? "border-[#1d1c1a]" : "border-[#ebe7e0]")}>
            <span className="grid h-7 w-7 place-items-center rounded-lg text-white" style={{ background: x.color }}>
              {x.icon}
            </span>
            {x.label}
            {method === x.m && <Check size={14} className="ml-auto" />}
          </button>
        ))}
      </div>
      <button
        disabled={!canPay || busy}
        onClick={() => {
          setBusy(true);
          setTimeout(() => {
            report(studentPay(req.id, method), "Simulated payment submitted — pending cashier verification");
            setBusy(false);
          }, 900);
        }}
        className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#9b2c2c] text-[13px] font-semibold text-white disabled:opacity-40"
      >
        {busy ? <Loader2 size={15} className="animate-spin" /> : null}
        {busy ? "Contacting gateway…" : `Simulate payment · ${peso(total)}`}
      </button>
      <p className="mt-2 text-center text-[10px] leading-snug text-[#999]">Demo only. No real payment credentials are collected or charged.</p>
    </div>
  );
}

function ReceiptScreen({ requestId, back }: { requestId: string; back: () => void }) {
  const req = useStore((s) => s.requests.find((r) => r.id === requestId))!;
  const pay = useStore((s) => s.payments.find((p) => p.id === req.paymentId));
  if (!pay) return <Back onClick={back} />;
  return (
    <div>
      <Back onClick={back} />
      <div className="relative overflow-hidden rounded-2xl bg-white p-4 shadow-sm">
        <div className="pointer-events-none absolute inset-0 grid -rotate-12 place-items-center text-[34px] font-bold tracking-[0.3em] text-[#9b2c2c]/10">SAMPLE</div>
        <div className="text-center">
          <div className="text-[10px] uppercase tracking-[0.2em] text-[#999]">Digital receipt (simulated)</div>
          <div className="tnum mt-1 text-[24px] font-semibold">{peso(pay.amount)}</div>
          <div className="text-[11px] text-[#3f7559]">{pay.status === "verified" ? "Verified by Cashier's Office" : pay.status}</div>
        </div>
        <div className="mt-3 space-y-1 border-t border-dashed border-[#ddd] pt-3 text-[11.5px]">
          {[
            ["Receipt no.", pay.receiptNo ?? "—"],
            ["Reference", pay.ref],
            ["Request", req.id],
            ["Method", pay.method.toUpperCase()],
            ["Paid", fmtDateTime(pay.createdAt)],
            ["Verified", fmtDateTime(pay.verifiedAt)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <span className="text-[#888]">{k}</span>
              <span className="truncate font-mono text-[10.5px]">{v}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 border-t border-dashed border-[#ddd] pt-2">
          {pay.breakdown.map((b) => (
            <div key={b.label} className="flex justify-between text-[11px] text-[#555]">
              <span>{b.label}</span>
              <span className="tnum">{peso(b.amount)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FeedbackScreen({ req, back }: { req: DocRequest; back: () => void }) {
  const submit = useStore((s) => s.submitFeedback);
  const [rating, setRating] = useState(5);
  const [speed, setSpeed] = useState(4);
  const [clarity, setClarity] = useState(5);
  const [comment, setComment] = useState("");
  if (req.feedbackId)
    return (
      <div>
        <Back onClick={back} />
        <div className="mt-8 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#3f7559] text-white">
            <Check size={22} />
          </div>
          <div className="mt-3 text-[14px] font-semibold">Thank you for your feedback</div>
          <p className="text-[11.5px] text-[#777]">Aggregated results help improve the service.</p>
        </div>
      </div>
    );
  const Stars = ({ v, set, label }: { v: number; set: (n: number) => void; label: string }) => (
    <div className="mt-3">
      <div className="text-[11.5px] text-[#666]">{label}</div>
      <div className="mt-1 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => set(n)} aria-label={`${label}: ${n} star${n > 1 ? "s" : ""}`}>
            <Star size={22} className={n <= v ? "fill-[#d4a03a] text-[#d4a03a]" : "text-[#ddd]"} />
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div>
      <Back onClick={back} />
      <div className="text-[15px] font-semibold">Rate your experience</div>
      <Stars v={rating} set={setRating} label="Overall satisfaction" />
      <Stars v={speed} set={setSpeed} label="Processing speed" />
      <Stars v={clarity} set={setClarity} label="Clarity of updates" />
      <textarea value={comment} onChange={(e) => setComment(e.target.value.slice(0, 280))} placeholder="Optional comment" className="mt-3 h-20 w-full rounded-xl border border-[#e5e1da] bg-white p-2 text-[12px] outline-none" />
      <button onClick={() => report(submit(req.id, { rating, speed, clarity, comment }), "Feedback recorded")} className="mt-3 h-10 w-full rounded-xl bg-[#1d1c1a] text-[13px] font-semibold text-white">
        Submit feedback
      </button>
    </div>
  );
}

/** Floating dock version opened from anywhere in the portal. */
export function StudentPreviewDock() {
  const open = useStore((s) => s.previewOpen);
  const id = useStore((s) => s.previewRequestId);
  const close = useStore((s) => s.closePreview);
  const openPreview = useStore((s) => s.openPreview);
  const requests = useStore((s) => s.requests);
  const options = useMemo(() => requests.filter((r) => !r.historical).slice(0, 60), [requests]);
  return (
    <FloatingPortal>
    <AnimatePresence>
      {open && id && (
        <motion.div
          drag
          dragMomentum={false}
          initial={{ opacity: 0, y: 30, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 360, damping: 30 }}
          className="glass-strong scroll-thin fixed bottom-4 right-4 z-[110] max-h-[calc(100dvh-32px)] w-[330px] overflow-y-auto rounded-[32px] !bg-glass-solid/90 p-3"
          role="dialog"
          aria-label="Student Experience Preview"
        >
          <div className="mb-2 flex cursor-grab items-center gap-2 px-1 active:cursor-grabbing">
            <div className="min-w-0 flex-1">
              <div className="eyebrow !text-[9.5px]">Student Experience Preview</div>
              <Select value={id} onChange={(e) => openPreview(e.target.value)} className="mt-1 h-8 w-full text-[12px]" aria-label="Preview request">
                {options.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} · {DOC_TYPES[r.docType].short} · {STAGE_LABEL[r.stage]}
                  </option>
                ))}
              </Select>
            </div>
            <button onClick={close} className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-ink-3 hover:bg-line" aria-label="Close preview">
              <X size={16} />
            </button>
          </div>
          <StudentPhone requestId={id} scale={0.98} />
        </motion.div>
      )}
    </AnimatePresence>
    </FloatingPortal>
  );
}
