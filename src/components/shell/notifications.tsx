"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { BellOff } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Role } from "@/lib/types";
import { ago, cn } from "@/lib/utils";
import { EmptyState } from "../ui/primitives";

const TONE_DOT = { info: "bg-azure", success: "bg-sage", warning: "bg-amber", danger: "bg-rose" } as const;

export function NotificationsPanel({ open, onClose, role }: { open: boolean; onClose: () => void; role: Role }) {
  const all = useStore((s) => s.notifications);
  const markRead = useStore((s) => s.markRead);
  const openRequest = useStore((s) => s.openRequest);
  const items = all.filter((n) => n.audience === role || n.audience === "all").slice(0, 30);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    setTimeout(() => document.addEventListener("mousedown", onDown), 0);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          role="dialog"
          aria-label="Notifications"
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={{ type: "spring", stiffness: 480, damping: 34 }}
          className="glass-strong fixed right-3 top-[72px] z-[85] w-[min(380px,calc(100vw-24px))] origin-top-right rounded-3xl !bg-glass-solid/95 sm:absolute sm:right-0 sm:top-11"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="text-[13.5px] font-semibold">Notifications</div>
            <button className="focus-ring rounded-md text-[12px] text-ink-3 hover:text-ink" onClick={() => markRead()}>
              Mark all read
            </button>
          </div>
          <ul className="scroll-thin max-h-[420px] overflow-y-auto p-1.5">
            {items.length === 0 && <EmptyState icon={<BellOff size={18} />} title="You're all caught up" body="Operational alerts for your role will appear here." />}
            {items.map((n) => (
              <li key={n.id}>
                <button
                  className={cn("focus-ring flex w-full gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-line", !n.read && "bg-[color-mix(in_oklab,var(--ink)_3%,transparent)]")}
                  onClick={() => {
                    markRead(n.id);
                    if (n.requestId) {
                      openRequest(n.requestId);
                      onClose();
                    }
                  }}
                >
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", TONE_DOT[n.tone], n.read && "opacity-30")} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-medium text-ink">{n.title}</span>
                    <span className="block truncate text-[12px] text-ink-3">{n.body}</span>
                  </span>
                  <span className="shrink-0 text-[10.5px] text-ink-4">{ago(n.at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
