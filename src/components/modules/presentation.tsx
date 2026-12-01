"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Play, X, RotateCcw, Check, Loader2, ChevronsDown, ChevronsUp } from "lucide-react";
import { toast } from "sonner";
import { DOC_TYPES } from "@/lib/catalog";
import { ROLE_META } from "@/lib/roles";
import { useStore } from "@/lib/store";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "../ui/primitives";
import { FloatingPortal } from "../ui/floating-portal";
import { useRoleSwitch } from "../shell/portal-shell";
import { report } from "../shared";

interface Step {
  title: string;
  narrative: string;
  role: Role;
  route: (id: string) => string;
  action?: (id: string) => Promise<boolean> | boolean;
  actionLabel?: string;
  done?: (id: string) => boolean;
}

const S = () => useStore.getState();
const req = (id: string) => S().requests.find((r) => r.id === id);

const STEPS: Step[] = [
  {
    title: "Request arrives from the existing system",
    narrative: "A Certified True Copy of Grades request enters from the simulated Online Document Request System adapter. REGISYNC extends — not replaces — the existing ODRS.",
    role: "registrar",
    route: () => "/fulfillment",
    actionLabel: "Open request workspace",
    action: (id) => (S().openRequest(id), true),
  },
  {
    title: "Student Experience Preview",
    narrative: "The same transaction, seen from the student's phone. The preview shares application state with the admin portal — nothing here is a static screenshot.",
    role: "registrar",
    route: () => "/fulfillment",
    actionLabel: "Open student preview",
    action: (id) => (S().openRequest(null), S().openPreview(id), true),
  },
  {
    title: "Simulated online payment",
    narrative: "The student reviews fees and pays online (GCash simulation). This creates a pending payment in the Cashier's queue — removing the registrar → cashier → registrar walk.",
    role: "registrar",
    route: () => "/fulfillment",
    actionLabel: "Simulate GCash payment",
    action: (id) => report(S().studentPay(id, "gcash"), "Payment submitted (simulated)"),
    done: (id) => !!req(id)?.paymentId,
  },
  {
    title: "Cashier verifies the payment",
    narrative: "Switching to the Cashier role. Only cashier personnel may verify payments — registrar staff cannot (separation of duties enforced server-side and in the workflow guard).",
    role: "cashier",
    route: () => "/payments",
    actionLabel: "Verify payment",
    action: (id) => {
      const p = S().payments.find((x) => x.id === req(id)?.paymentId);
      return report(S().verifyPayment(p?.id ?? ""), "Payment verified · receipt issued");
    },
    done: (id) => S().payments.find((x) => x.id === req(id)?.paymentId)?.status === "verified",
  },
  {
    title: "Automatic registrar synchronization",
    narrative: "Back as Registrar: the request moved to Payment Verified automatically, the student received a confirmation and digital receipt, and dashboard metrics updated.",
    role: "registrar",
    route: () => "/fulfillment",
    actionLabel: "Inspect transaction",
    action: (id) => (S().openRequest(id), true),
  },
  {
    title: "Queue for automated printing",
    narrative: "CTC of Grades is automation-eligible. Preparation starts and the request joins the automated print queue. Legacy transcripts and diplomas follow a separate manual workflow.",
    role: "registrar",
    route: () => "/print-center",
    actionLabel: "Start preparation & queue",
    action: (id) => {
      S().openRequest(null);
      const r = req(id);
      if (r?.stage === "payment_verified" && !report(S().advance(id, "preparation"))) return false;
      return report(S().queuePrint(id), "Added to print queue");
    },
    done: (id) => !!req(id)?.printJobId,
  },
  {
    title: "Automated printing",
    narrative: "The simulated print service renders the sample document (watermarked SAMPLE) and prints it. Animations reflect actual job states: Preparing → Printing → Printed.",
    role: "registrar",
    route: () => "/print-center",
    actionLabel: "Print now",
    action: (id) => {
      const j = S().printJobs.find((x) => x.id === req(id)?.printJobId);
      return report(S().startPrint(j?.id ?? ""), "Printing…");
    },
    done: (id) => S().printJobs.find((x) => x.id === req(id)?.printJobId)?.status === "printed",
  },
  {
    title: "Quality assurance inspection",
    narrative: "Printing never bypasses verification. The inspector checks identity, completeness, accuracy, payment and format side-by-side with the document, then approves.",
    role: "registrar",
    route: (id) => `/quality-assurance?id=${id}`,
    actionLabel: "Forward, check & approve",
    action: (id) => {
      const r = req(id);
      if (r?.stage === "preparation" && !report(S().advance(id, "quality"))) return false;
      DOC_TYPES[req(id)!.docType].verification.forEach((c) => S().toggleCheck(id, c, true));
      return report(S().approveQA(id, "All checks passed (presentation)"), "QA approved");
    },
    done: (id) => ["certification", "ready", "released"].includes(req(id)?.stage ?? ""),
  },
  {
    title: "Certification & dry seal",
    narrative: "The authorized signatory certifies the document and applies the dry seal. Certification triggers the pickup notification and issues a one-time claim token.",
    role: "registrar",
    route: (id) => `/quality-assurance?id=${id}&tab=certify`,
    actionLabel: "Certify with dry seal",
    action: (id) => report(S().certify(id, true), "Certified · claim slip issued"),
    done: (id) => ["ready", "released"].includes(req(id)?.stage ?? ""),
  },
  {
    title: "Digital claim slip",
    narrative: "The student sees a QR claim slip. The QR encodes only a random one-time token — no name, ID or grades.",
    role: "registrar",
    route: () => "/fulfillment?view=release",
    actionLabel: "Show claim slip",
    action: (id) => (S().openPreview(id), true),
  },
  {
    title: "Verify claim and release",
    narrative: "At the Release Desk the token is scanned and identity is verified. After release the token is invalidated — a second scan is rejected.",
    role: "registrar",
    route: (id) => `/fulfillment?view=release&token=${req(id)?.claim?.token ?? ""}`,
    actionLabel: "Verify ID & release",
    action: (id) => report(S().releaseWithClaim(req(id)?.claim?.token ?? "", { claimedBy: "self", idVerified: true }), "Released · token invalidated"),
    done: (id) => req(id)?.stage === "released",
  },
  {
    title: "Digital logbook updated automatically",
    narrative: "The transaction appears in the digital logbook with request, evaluation and release dates — no manual encoding.",
    role: "registrar",
    route: (id) => `/logbook?q=${id}`,
  },
  {
    title: "Quality control analytics",
    narrative: "Check sheet, histogram, Pareto, scatter, fishbone and control charts are computed live from application data (synthetic).",
    role: "supervisor",
    route: () => "/analytics",
  },
  {
    title: "Process Improvement Lab",
    narrative: "Compare current and proposed workflows with a resource-constrained discrete-event simulation. Results are hypothetical and depend on stated assumptions.",
    role: "supervisor",
    route: () => "/lab",
  },
];

export function PresentationOverlay() {
  const p = useStore((s) => s.presentation);
  const setP = useStore((s) => s.setPresentation);
  const role = useStore((s) => s.role);
  const router = useRouter();
  const { go } = useRoleSwitch();
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  const [mini, setMini] = useState(false);
  const previewOpen = useStore((s) => s.previewOpen);
  const savedFailure = useRef<number | null>(null);
  const id = p.requestId;
  const step = STEPS[p.step];
  const isDone = useStore(() => (id && step?.done ? step.done(id) : false));

  // Start: create a fresh, reproducible demo request
  useEffect(() => {
    if (p.active && !p.requestId) {
      const newId = S().createIncomingRequest("CTC");
      savedFailure.current = S().printFailureRate;
      S().setPrintFailureRate(0);
      setP({ requestId: newId, step: 0 });
    }
    if (!p.active && savedFailure.current !== null) {
      S().setPrintFailureRate(savedFailure.current);
      savedFailure.current = null;
    }
  }, [p.active, p.requestId, setP]);

  // Navigate + switch role when step changes
  useEffect(() => {
    if (!p.active || !id || !step) return;
    (async () => {
      if (S().role !== step.role) await go(step.role);
      router.push(step.route(id));
    })();
  }, [p.active, p.step, id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  if (!p.active || !step || !id) return null;

  const exit = () => {
    setP({ active: false, step: 0, requestId: null });
    S().closePreview();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  const perform = async () => {
    if (!step.action) return;
    setBusy(true);
    if (S().role !== step.role) await go(step.role);
    const ok = await step.action(id);
    setBusy(false);
    if (ok && !step.done) setTimeout(() => setP({ step: Math.min(STEPS.length - 1, p.step + 1) }), 300);
  };

  return (
    <FloatingPortal>
    <AnimatePresence>
      <motion.div
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className={cn(
          "glass-strong no-print fixed bottom-4 z-[120] -translate-x-1/2 rounded-[28px] !bg-glass-solid/95 transition-[left,width] duration-300",
          mini ? "w-[min(520px,calc(100vw-24px))] p-3" : "w-[min(760px,calc(100vw-24px))] p-4 sm:p-5",
          previewOpen ? "left-1/2 xl:left-[calc(50%-150px)]" : "left-1/2",
        )}
        role="region"
        aria-label="Presentation mode"
      >
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-accent-ink">Presentation</span>
          <span className="tnum text-[12px] text-ink-3">
            Step {p.step + 1} / {STEPS.length}
          </span>
          <span className="hidden text-[11.5px] text-ink-4 sm:inline">· as {ROLE_META[role].label}</span>
          <span className="ml-auto font-mono text-[11px] text-ink-3">{id}</span>
          <Button variant="ghost" size="icon-sm" aria-label={mini ? "Expand presentation panel" : "Minimize presentation panel"} onClick={() => setMini(!mini)}>
            {mini ? <ChevronsUp size={15} /> : <ChevronsDown size={15} />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={full ? "Exit fullscreen" : "Fullscreen"}
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
          >
            {full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Restart presentation with a fresh request"
            onClick={() => {
              setP({ requestId: null, step: 0 });
              toast("New demo request created");
            }}
          >
            <RotateCcw size={15} />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Exit presentation" onClick={exit}>
            <X size={16} />
          </Button>
        </div>
        {!mini && <div className="mt-2 flex gap-1" aria-hidden>
          {STEPS.map((_, i) => (
            <button key={i} onClick={() => setP({ step: i })} className={cn("h-1 flex-1 rounded-full transition-colors", i < p.step ? "bg-ink" : i === p.step ? "bg-accent" : "bg-line-strong")} tabIndex={-1} />
          ))}
        </div>}
        {mini ? (
          <div className="mt-1 truncate text-[13px] font-semibold text-ink">{step.title}</div>
        ) : (
        <AnimatePresence mode="wait">
          <motion.div key={p.step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="mt-3">
            <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink sm:text-[19px]">{step.title}</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{step.narrative}</p>
          </motion.div>
        </AnimatePresence>
        )}
        <div className={cn("flex items-center gap-2", mini ? "mt-2" : "mt-4")}>
          <Button variant="ghost" size="sm" disabled={p.step === 0} onClick={() => setP({ step: p.step - 1 })}>
            <ChevronLeft size={15} /> Back
          </Button>
          <div className="ml-auto flex items-center gap-2">
            {step.action && (
              <Button variant={isDone ? "outline" : "accent"} size="md" disabled={busy || isDone} onClick={perform}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : isDone ? <Check size={15} /> : <Play size={14} />}
                {isDone ? "Done" : step.actionLabel}
              </Button>
            )}
            <Button variant="primary" size="md" disabled={p.step === STEPS.length - 1} onClick={() => setP({ step: p.step + 1 })}>
              Next <ChevronRight size={15} />
            </Button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
    </FloatingPortal>
  );
}
