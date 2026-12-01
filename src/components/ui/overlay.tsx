"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Slide-over panel used for contextual workspaces. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  width = 720,
  side = "right",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  width?: number;
  side?: "right" | "left";
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-[60] bg-[rgba(20,18,15,0.28)] backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content asChild forceMount>
              <motion.div
                className={cn(
                  "glass-strong fixed top-2 bottom-2 z-[61] flex w-[calc(100vw-16px)] flex-col overflow-hidden rounded-3xl !bg-glass-solid/95",
                  side === "right" ? "right-2" : "left-2",
                )}
                style={{ maxWidth: width }}
                initial={{ x: side === "right" ? 40 : -40, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: side === "right" ? 40 : -40, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 36 }}
              >
                <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
                  <div className="min-w-0">
                    <DialogPrimitive.Title className="truncate text-[15px] font-semibold text-ink">{title}</DialogPrimitive.Title>
                    {description ? (
                      <DialogPrimitive.Description className="mt-0.5 text-[12.5px] text-ink-3">{description}</DialogPrimitive.Description>
                    ) : (
                      <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
                    )}
                  </div>
                  <DialogPrimitive.Close className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-ink-3 hover:bg-line hover:text-ink" aria-label="Close">
                    <X size={16} />
                  </DialogPrimitive.Close>
                </div>
                <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">{children}</div>
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  width = 480,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  width?: number;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-[70] bg-[rgba(20,18,15,0.32)] backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </DialogPrimitive.Overlay>
            <div className="pointer-events-none fixed inset-0 z-[71] grid place-items-center p-4">
              <DialogPrimitive.Content asChild forceMount>
                <motion.div
                  className="glass-strong pointer-events-auto max-h-[90dvh] w-full overflow-y-auto rounded-3xl !bg-glass-solid/95 p-6"
                  style={{ maxWidth: width }}
                  initial={{ y: 12, scale: 0.98, opacity: 0 }}
                  animate={{ y: 0, scale: 1, opacity: 1 }}
                  exit={{ y: 8, scale: 0.98, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                >
                  <DialogPrimitive.Title className="text-[16px] font-semibold text-ink">{title}</DialogPrimitive.Title>
                  <DialogPrimitive.Description className={description ? "mt-1 text-[12.5px] text-ink-3" : "sr-only"}>{description ?? title}</DialogPrimitive.Description>
                  <div className="mt-4">{children}</div>
                </motion.div>
              </DialogPrimitive.Content>
            </div>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
