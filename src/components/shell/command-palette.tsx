"use client";

import { Command } from "cmdk";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FileSearch, Play, Smartphone, Plus, RotateCcw } from "lucide-react";
import { MODULES } from "@/lib/roles";
import { useStore } from "@/lib/store";
import { DOC_TYPES, STAGE_SHORT } from "@/lib/catalog";
import { ModuleIcon } from "./portal-shell";

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const role = useStore((s) => s.role);
  const requests = useStore((s) => s.requests);
  const openRequest = useStore((s) => s.openRequest);
  const openPreview = useStore((s) => s.openPreview);
  const setPresentation = useStore((s) => s.setPresentation);
  const createIncoming = useStore((s) => s.createIncomingRequest);
  const [q, setQ] = useState("");

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return requests.filter((r) => !r.historical).slice(0, 6);
    return requests
      .filter((r) => r.id.toLowerCase().includes(t) || r.studentId.toLowerCase().includes(t) || r.studentAlias.toLowerCase().includes(t) || r.claim?.token.toLowerCase().includes(t))
      .slice(0, 12);
  }, [q, requests]);

  const run = (fn: () => void) => {
    onOpenChange(false);
    setQ("");
    fn();
  };

  const item = "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] text-ink-2 aria-selected:bg-line aria-selected:text-ink";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-[rgba(20,18,15,0.3)] backdrop-blur-[3px]" />
        <DialogPrimitive.Content className="glass-strong fixed left-1/2 top-[12vh] z-[91] w-[calc(100vw-24px)] max-w-[620px] -translate-x-1/2 overflow-hidden rounded-3xl !bg-glass-solid/95">
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Search requests and navigate modules</DialogPrimitive.Description>
          <Command shouldFilter={false} loop>
            <Command.Input
              value={q}
              onValueChange={setQ}
              autoFocus
              placeholder="Search by reference, student ID, claim token, or type a command…"
              className="h-14 w-full border-b border-line bg-transparent px-5 text-[14px] text-ink outline-none placeholder:text-ink-4"
            />
            <Command.List className="scroll-thin max-h-[56vh] overflow-y-auto p-2">
              <Command.Empty className="px-4 py-8 text-center text-[13px] text-ink-3">No matching records.</Command.Empty>
              {matches.length > 0 && (
                <Command.Group heading="Requests" className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
                  {matches.map((r) => (
                    <Command.Item key={r.id} value={`req-${r.id}`} onSelect={() => run(() => openRequest(r.id))} className={item}>
                      <FileSearch size={15} className="text-ink-3" />
                      <span className="font-mono text-[12px] text-ink">{r.id}</span>
                      <span className="truncate text-ink-3">
                        {r.studentId} · {DOC_TYPES[r.docType].short}
                      </span>
                      <span className="ml-auto text-[11px] text-ink-4">{STAGE_SHORT[r.stage]}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading="Actions" className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
                {[
                  { k: "new", label: "Simulate incoming CTC request", icon: <Plus size={15} />, fn: () => { const id = createIncoming("CTC"); toast.success("Request received", { description: id }); openRequest(id); } },
                  { k: "preview", label: "Open Student Experience Preview", icon: <Smartphone size={15} />, fn: () => openPreview() },
                  { k: "present", label: "Start presentation mode", icon: <Play size={15} />, fn: () => setPresentation({ active: true, step: 0, requestId: null }) },
                  { k: "settings", label: "Reset demo data…", icon: <RotateCcw size={15} />, fn: () => router.push("/settings#demo") },
                ]
                  .filter((a) => !q || a.label.toLowerCase().includes(q.toLowerCase()))
                  .map((a) => (
                    <Command.Item key={a.k} value={a.k} onSelect={() => run(a.fn)} className={item}>
                      <span className="text-ink-3">{a.icon}</span>
                      {a.label}
                    </Command.Item>
                  ))}
              </Command.Group>
              <Command.Group heading="Modules" className="[&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
                {MODULES.filter((m) => m.roles.includes(role))
                  .filter((m) => !q || m.label.toLowerCase().includes(q.toLowerCase()))
                  .map((m) => (
                    <Command.Item key={m.href} value={m.href} onSelect={() => run(() => router.push(m.href))} className={item}>
                      <ModuleIcon name={m.icon} className="text-ink-3" />
                      {m.label}
                      <span className="ml-auto text-[11px] text-ink-4">{m.description}</span>
                    </Command.Item>
                  ))}
              </Command.Group>
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
