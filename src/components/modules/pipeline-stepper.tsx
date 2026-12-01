"use client";

import { motion } from "motion/react";
import { Check } from "lucide-react";
import { STAGES, STAGE_SHORT } from "@/lib/catalog";
import type { DocRequest } from "@/lib/types";
import { stageIndex } from "@/lib/workflow";
import { cn, fmtDateTime } from "@/lib/utils";

/** Horizontal stage tracker with timestamps; animates as the request advances. */
export function PipelineStepper({ req, compact }: { req: DocRequest; compact?: boolean }) {
  const cur = stageIndex(req.stage);
  const blocked = !!req.exception;
  return (
    <ol className="scroll-thin flex w-full items-start overflow-x-auto pb-1" aria-label="Processing stages">
      {STAGES.map((s, i) => {
        const done = i < cur || req.stage === "released";
        const active = i === cur && req.stage !== "released";
        return (
          <li key={s} className="flex min-w-[78px] flex-1 flex-col items-center text-center" aria-current={active ? "step" : undefined}>
            <div className="flex w-full items-center">
              <div className={cn("h-px flex-1", i === 0 ? "opacity-0" : done || active ? "bg-ink" : "bg-line-strong")} />
              <motion.div
                layout
                className={cn(
                  "relative grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[10px] font-semibold",
                  done && "border-ink bg-ink text-[var(--bg)]",
                  active && !blocked && "border-accent bg-accent text-accent-ink",
                  active && blocked && "border-amber bg-amber text-white",
                  !done && !active && "border-line-strong bg-glass-solid text-ink-4",
                )}
              >
                {done ? <Check size={12} strokeWidth={3} /> : i + 1}
                {active && !blocked && (
                  <motion.span className="absolute inset-0 rounded-full border border-accent" animate={{ scale: [1, 1.6], opacity: [0.6, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />
                )}
              </motion.div>
              <div className={cn("h-px flex-1", i === STAGES.length - 1 ? "opacity-0" : done ? "bg-ink" : "bg-line-strong")} />
            </div>
            <div className={cn("mt-1.5 text-[11px] font-medium", active ? "text-ink" : done ? "text-ink-2" : "text-ink-4")}>{STAGE_SHORT[s]}</div>
            {!compact && <div className="tnum mt-0.5 text-[10px] text-ink-4">{req.stageTimes[s] ? fmtDateTime(req.stageTimes[s]) : ""}</div>}
          </li>
        );
      })}
    </ol>
  );
}
