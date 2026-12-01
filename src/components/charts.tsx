"use client";

import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { Download, Maximize2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button, Tip } from "./ui/primitives";

export const SERIES = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)", "var(--c7)"];

export const axisProps = {
  stroke: "var(--ink-4)",
  tick: { fill: "var(--ink-3)", fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: "var(--line-strong)" },
} as const;

export const gridProps = { stroke: "var(--line)", strokeDasharray: "2 4", vertical: false } as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function ChartTooltip({ active, payload, label, unit, labelFormatter }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-glass-solid px-3 py-2 text-[12px] shadow-xl">
      {label !== undefined && <div className="mb-1 font-medium text-ink">{labelFormatter ? labelFormatter(label) : label}</div>}
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {payload.map((p: any) => (
        <div key={p.dataKey + p.name} className="flex items-center gap-2 text-ink-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.fill || p.stroke }} />
          <span>{p.name}</span>
          <span className="tnum ml-auto pl-3 font-medium text-ink">
            {typeof p.value === "number" ? p.value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : p.value}
            {unit}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Chart frame with PNG download and fullscreen inspection. */
export function ChartFrame({
  title,
  eyebrow,
  children,
  height = 260,
  actions,
  footer,
  filename = "chart",
}: {
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
  height?: number;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  filename?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const download = async () => {
    if (!ref.current) return;
    const bg = getComputedStyle(document.body).getPropertyValue("--glass-solid") || "#fff";
    const url = await toPng(ref.current, { backgroundColor: bg.trim(), pixelRatio: 2 });
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.png`;
    a.click();
  };
  const body = (h: number | string) => (
    <div ref={ref} className="bg-transparent px-2 pb-2">
      <div style={{ height: h }}>{children}</div>
    </div>
  );
  return (
    <>
      <section className="glass flex flex-col rounded-2xl">
        <div className="flex items-start justify-between gap-2 px-5 pt-4">
          <div className="min-w-0">
            {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
            <h3 className="text-[14.5px] font-semibold tracking-[-0.01em]">{title}</h3>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {actions}
            <Tip content="Download PNG">
              <Button variant="ghost" size="icon-sm" onClick={download} aria-label={`Download ${title} as image`}>
                <Download size={15} />
              </Button>
            </Tip>
            <Tip content="Fullscreen">
              <Button variant="ghost" size="icon-sm" onClick={() => setFull(true)} aria-label={`Expand ${title}`}>
                <Maximize2 size={15} />
              </Button>
            </Tip>
          </div>
        </div>
        <div className="mt-2 flex-1">{body(height)}</div>
        {footer && <div className="border-t border-line px-5 py-3">{footer}</div>}
      </section>
      <AnimatePresence>
        {full && (
          <motion.div className="fixed inset-0 z-[95] grid place-items-center bg-[rgba(20,18,15,0.4)] p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setFull(false)}>
            <motion.div
              className="glass-strong flex h-[85dvh] w-full max-w-[1400px] flex-col rounded-3xl !bg-glass-solid p-5"
              initial={{ scale: 0.96 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label={title}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[17px] font-semibold">{title}</h3>
                <Button variant="ghost" size="icon-sm" onClick={() => setFull(false)} aria-label="Close fullscreen">
                  <X size={16} />
                </Button>
              </div>
              <div className="min-h-0 flex-1">{children}</div>
              {footer && <div className="mt-3 border-t border-line pt-3">{footer}</div>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
