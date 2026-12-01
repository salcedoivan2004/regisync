"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Bell, CreditCard, QrCode, Receipt, Route, Star, Plus, Info } from "lucide-react";
import { toast } from "sonner";
import { DOC_TYPES, STAGE_LABEL } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import { PageHeader, StageBadge, useActiveRequests } from "../shared";
import { Button, Panel, Select } from "../ui/primitives";
import { StudentPhone } from "../modules/student-preview";
import { NextAction } from "../modules/next-action";
import { PipelineStepper } from "../modules/pipeline-stepper";

const FEATURES = [
  { icon: Route, title: "Detailed tracking", body: "Eight-stage timeline with timestamps replaces a single status label." },
  { icon: CreditCard, title: "Online payment", body: "GCash, Maya, bank or cashier — removes the registrar → cashier → registrar walk." },
  { icon: Receipt, title: "Digital receipt", body: "Issued the moment the cashier verifies the payment." },
  { icon: Bell, title: "Ready notifications", body: "Push-style alerts for verification, QA, certification and pickup readiness." },
  { icon: QrCode, title: "Digital claim slip", body: "One-time QR token; no personal data encoded." },
  { icon: Star, title: "Service feedback", body: "Ratings flow into Reports for service quality monitoring." },
];

export function StudentPreviewPage() {
  const active = useActiveRequests();
  const createIncoming = useStore((s) => s.createIncomingRequest);
  const [id, setId] = useState<string>(() => active.find((r) => r.stage === "awaiting_payment" || r.stage === "received")?.id ?? active[0]?.id ?? "");
  const req = useMemo(() => active.find((r) => r.id === id), [active, id]);

  return (
    <div>
      <PageHeader
        eyebrow="Insight · Proposed student-facing functionality"
        title="Student Experience"
        italic="Preview"
        description="A live demonstration of what students would experience if REGISYNC's improvements were integrated into the existing Online Document Request System. It shares state with the administrative portal — actions here create real simulated transactions for staff, and staff actions update the phone instantly."
      />
      <div className="mb-4 flex items-start gap-2 rounded-2xl border border-[color-mix(in_oklab,var(--azure)_30%,transparent)] bg-azure-soft px-4 py-3 text-[12.5px] text-azure">
        <Info size={15} className="mt-px shrink-0" /> This is a demonstration interface, not an official student portal. Data is synthetic.
      </div>
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <div>
          <div className="mb-3 flex gap-2">
            <Select value={id} onChange={(e) => setId(e.target.value)} className="flex-1" aria-label="Request to preview">
              {active.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {DOC_TYPES[r.docType].short} · {STAGE_LABEL[r.stage]}
                </option>
              ))}
            </Select>
            <Button
              variant="outline"
              aria-label="Create new demo request"
              onClick={() => {
                const nid = createIncoming("CTC");
                setId(nid);
                toast.success("New demo request", { description: nid });
              }}
            >
              <Plus size={15} />
            </Button>
          </div>
          {req && <StudentPhone requestId={req.id} />}
        </div>
        <div className="space-y-4">
          {req && (
            <Panel strong className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="eyebrow">Administrative side · same transaction</div>
                <span className="ml-auto"><StageBadge stage={req.stage} /></span>
              </div>
              <div className="mt-3"><PipelineStepper req={req} /></div>
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
                <span className="text-[12.5px] text-ink-3">Next administrative action:</span>
                <NextAction req={req} size="md" />
                <span className="ml-auto flex items-center gap-1 text-[11.5px] text-ink-4">Switch roles from the top bar <ArrowRight size={12} /></span>
              </div>
            </Panel>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <Panel key={f.title} className="p-4">
                <f.icon size={18} className="text-accent" strokeWidth={1.7} />
                <div className="mt-2 text-[13.5px] font-semibold">{f.title}</div>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-3">{f.body}</p>
              </Panel>
            ))}
          </div>
          <Panel className="p-5 text-[12.5px] leading-relaxed text-ink-2">
            <div className="eyebrow mb-2">Synchronization map</div>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Student simulates payment → pending transaction appears in the Cashier&apos;s verification queue.</li>
              <li>Cashier verifies → student sees confirmation and digital receipt; registrar pipeline advances.</li>
              <li>Registrar preparation & automated printing → student tracking timeline updates.</li>
              <li>Quality assurance approval → progress advances to certification.</li>
              <li>Certification → pickup notification and QR claim slip.</li>
              <li>Release desk scan → claim status becomes “Claimed”; feedback unlocks.</li>
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
