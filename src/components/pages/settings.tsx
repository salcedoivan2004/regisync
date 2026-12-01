"use client";

import { useShallow } from "zustand/react/shallow";
import { useState } from "react";
import { useTheme } from "next-themes";
import { Database, Download, Link2, Monitor, Moon, Plug, RotateCcw, ShieldCheck, Sun, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { DOC_TYPES, DOC_TYPE_IDS, peso } from "@/lib/catalog";
import { ADAPTERS } from "@/lib/adapters";
import { PERMISSIONS, ROLE_META, ROLES } from "@/lib/roles";
import { useStore } from "@/lib/store";
import { downloadText, fmtDateTime } from "@/lib/utils";
import { PageHeader, report, useCan } from "../shared";
import { Badge, Button, Input, Panel, PanelHeader, Segmented, Switch } from "../ui/primitives";
import { Modal } from "../ui/overlay";

export function SettingsPage() {
  const canManage = useCan("settings.manage");
  const catalog = useStore((s) => s.catalog);
  const update = useStore((s) => s.updateCatalog);
  const resetCatalog = useStore((s) => s.resetCatalog);
  const resetDemo = useStore((s) => s.resetDemo);
  const seededAt = useStore((s) => s.seededAt);
  const counts = useStore(useShallow((s) => ({ r: s.requests.length, p: s.payments.length, i: s.issues.length, a: s.audit.length })));
  const { theme, setTheme } = useTheme();
  const [confirm, setConfirm] = useState(false);
  const [pings, setPings] = useState<Record<string, string>>({});

  const exportBackup = () => {
    const s = useStore.getState();
    const data = { exportedAt: new Date().toISOString(), note: "REGISYNC synthetic demo dataset", requests: s.requests, payments: s.payments, printJobs: s.printJobs, issues: s.issues, appointments: s.appointments, windows: s.windows, feedback: s.feedback, fishbone: s.fishbone, capacity: s.capacity, catalog: s.catalog };
    downloadText(`regisync-demo-backup-${Date.now()}.json`, JSON.stringify(data, null, 1), "application/json");
  };

  return (
    <div>
      <PageHeader eyebrow="System" title="Settings &" italic="configuration" description="Document catalog, appearance, integration adapters, access control overview and demonstration data." />

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Panel className="overflow-hidden">
          <PanelHeader
            eyebrow="Document catalog"
            title="Per-document processing rules"
            action={
              <>
                {!canManage && <Badge tone="warning">Admin role required to edit</Badge>}
                {canManage && Object.keys(catalog).length > 0 && (
                  <Button size="sm" variant="ghost" onClick={resetCatalog}><RotateCcw size={13} /> Defaults</Button>
                )}
              </>
            }
          />
          <div className="scroll-thin mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-[12.5px]">
              <thead>
                <tr className="border-y border-line text-left text-ink-3">
                  {["Document", "Fee / copy (₱, synthetic)", "Processing fee", "Turnaround (days)", "Automation", "Verification checks", "Certification"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {DOC_TYPE_IDS.map((id) => {
                  const d = DOC_TYPES[id];
                  return (
                    <tr key={id} className="border-b border-line align-top">
                      <td className="px-4 py-3">
                        <div className="font-medium">{d.name}</div>
                        <div className="mt-0.5 max-w-[220px] text-[11px] text-ink-4">{d.requirements.join(" · ")}</div>
                      </td>
                      <td className="px-4 py-3">
                        {canManage ? <Input type="number" min={0} className="h-8 w-24" defaultValue={d.fee} onBlur={(e) => report(update(id, { fee: Number(e.target.value) }), "Fee updated")} aria-label={`${d.name} fee`} /> : <span className="tnum">{peso(d.fee)}</span>}
                      </td>
                      <td className="px-4 py-3">
                        {canManage ? <Input type="number" min={0} className="h-8 w-20" defaultValue={d.processingFee} onBlur={(e) => report(update(id, { processingFee: Number(e.target.value) }), "Processing fee updated")} aria-label={`${d.name} processing fee`} /> : <span className="tnum">{peso(d.processingFee)}</span>}
                      </td>
                      <td className="px-4 py-3">
                        {canManage ? <Input type="number" min={0} className="h-8 w-20" defaultValue={d.turnaroundDays} onBlur={(e) => report(update(id, { turnaroundDays: Number(e.target.value) }), "Turnaround updated")} aria-label={`${d.name} turnaround`} /> : <span className="tnum">{d.turnaroundDays}</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Switch checked={d.automationEligible} onCheckedChange={(v) => canManage ? report(update(id, { automationEligible: v }), v ? "Marked automation-eligible" : "Switched to manual workflow") : toast.error("Admin role required")} label={`${d.name} automation`} />
                          <span className="text-[11.5px] text-ink-3">{d.automationEligible ? "Automated" : "Manual"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11.5px] text-ink-3">{d.verification.length} checks</td>
                      <td className="px-4 py-3 text-[11.5px] text-ink-3">{d.certification.signatory}{d.certification.drySeal ? " + dry seal" : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel className="p-5">
            <div className="eyebrow mb-3">Appearance</div>
            <Segmented
              layoutId="theme"
              value={(theme as "light" | "dark" | "system") ?? "system"}
              onChange={setTheme}
              options={[{ value: "light", label: <><Sun size={14} /> Light</> }, { value: "dark", label: <><Moon size={14} /> Dark</> }, { value: "system", label: <><Monitor size={14} /> System</> }]}
            />
            <p className="mt-3 text-[11.5px] text-ink-3">Reduced-motion preferences from your operating system are respected automatically.</p>
          </Panel>

          <Panel id="demo" className="p-5">
            <div className="flex items-center gap-2">
              <Database size={15} className="text-ink-3" />
              <div className="eyebrow">Persistent demonstration mode</div>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-ink-2">
              Data is stored in <b>this browser only</b> (localStorage). Resetting regenerates the synthetic dataset here without affecting any other user&apos;s session.
            </p>
            <dl className="tnum mt-3 grid grid-cols-2 gap-2 text-[12px]">
              <div className="glass-inset rounded-lg px-3 py-2"><dt className="text-ink-4">Requests</dt><dd className="font-medium">{counts.r}</dd></div>
              <div className="glass-inset rounded-lg px-3 py-2"><dt className="text-ink-4">Payments</dt><dd className="font-medium">{counts.p}</dd></div>
              <div className="glass-inset rounded-lg px-3 py-2"><dt className="text-ink-4">Issues</dt><dd className="font-medium">{counts.i}</dd></div>
              <div className="glass-inset rounded-lg px-3 py-2"><dt className="text-ink-4">Audit entries</dt><dd className="font-medium">{counts.a}</dd></div>
            </dl>
            <div className="mt-1.5 text-[11px] text-ink-4">Generated {fmtDateTime(seededAt)}</div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="danger" onClick={() => setConfirm(true)}><RotateCcw size={14} /> Reset demo data</Button>
              <Button variant="outline" onClick={exportBackup}><Download size={14} /> Export JSON</Button>
            </div>
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel>
          <PanelHeader eyebrow="Integration adapters" title="Mock connectors" action={<Plug size={15} className="text-ink-3" />} />
          <ul className="space-y-2 p-4">
            {ADAPTERS.map((a) => (
              <li key={a.id} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link2 size={13} className="text-ink-3" />
                  <span className="text-[13px] font-medium">{a.name}</span>
                  <Badge tone="info">{a.direction}</Badge>
                  <Badge tone="warning">Simulated</Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto"
                    onClick={async () => {
                      setPings((p) => ({ ...p, [a.id]: "…" }));
                      const r = await a.ping();
                      setPings((p) => ({ ...p, [a.id]: `${r.latencyMs} ms · ${r.message}` }));
                    }}
                  >
                    {pings[a.id] === "…" ? <Loader2 size={13} className="animate-spin" /> : "Test"}
                  </Button>
                </div>
                <div className="mt-1 text-[11.5px] text-ink-3">{a.system}</div>
                <ul className="mt-1.5 space-y-0.5 font-mono text-[10.5px] text-ink-4">{a.contract.map((c) => <li key={c}>{c}</li>)}</ul>
                {pings[a.id] && pings[a.id] !== "…" && <div className="mt-1.5 flex items-center gap-1 text-[11px] text-sage"><CheckCircle2 size={11} /> {pings[a.id]}</div>}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <PanelHeader eyebrow="Access control" title="Role permissions (server-enforced)" action={<ShieldCheck size={15} className="text-ink-3" />} />
          <div className="scroll-thin overflow-x-auto p-4">
            <table className="w-full min-w-[520px] text-[11.5px]">
              <thead>
                <tr className="text-left text-ink-3">
                  <th className="py-1.5 font-medium">Permission</th>
                  {ROLES.map((r) => <th key={r} className="py-1.5 text-center font-medium">{ROLE_META[r].label.split(" ")[0]}</th>)}
                </tr>
              </thead>
              <tbody>
                {Array.from(new Set(ROLES.flatMap((r) => PERMISSIONS[r]))).map((p) => (
                  <tr key={p} className="border-t border-line">
                    <td className="py-1.5 font-mono text-[10.5px]">{p}</td>
                    {ROLES.map((r) => <td key={r} className="py-1.5 text-center">{PERMISSIONS[r].includes(p) ? <span className="text-sage">●</span> : <span className="text-ink-4">·</span>}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-[11px] leading-relaxed text-ink-4">
              Separation of duties: cashier verifies payments but cannot approve, certify or release; registrar handles documents but cannot verify payments; supervisor authorizes reprints and capacity changes.
            </p>
          </div>
        </Panel>
      </div>

      <Panel className="mt-4 p-5 text-[12.5px] leading-relaxed text-ink-2">
        <div className="eyebrow mb-2">About this prototype</div>
        REGISYNC is an academic prototype developed for IE 424 — Manufacturing and Quality Control, for the case study “Process Evaluation and Quality Improvement of Student Document Request and Releasing at Batangas State University through Time Study and Statistical Quality Control.” It is not an official university system. All student records, personnel names, payments and documents are synthetic. Interview-based context is used as motivation only and is not presented as validated statistical findings.
      </Panel>

      <Modal open={confirm} onOpenChange={setConfirm} title="Reset demonstration data?" description="This regenerates the synthetic dataset in this browser. Your changes (payments, releases, issues, fishbone edits) will be lost. Other users are unaffected.">
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              resetDemo();
              setConfirm(false);
              toast.success("Demo data reset");
            }}
          >
            Reset
          </Button>
        </div>
      </Modal>
    </div>
  );
}
