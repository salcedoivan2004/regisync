"use client";

import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";

/**
 * Simulated print service. Advances job states on a timer:
 * preparing (render) → printing (page progress) → printed | failed.
 * Concurrency is limited by the configured number of printers.
 * No physical printer integration.
 */
export function PrintEngine() {
  const failAt = useRef<Record<string, number>>({});
  const prepSince = useRef<Record<string, number>>({});

  useEffect(() => {
    const TICK = 250;
    const id = setInterval(() => {
      const s = useStore.getState();
      const { printJobs, capacity, printFailureRate, updatePrintJob } = s;
      const printing = printJobs.filter((j) => j.status === "printing");
      const preparing = printJobs.filter((j) => j.status === "preparing").sort((a, b) => (a.priority === b.priority ? a.updatedAt.localeCompare(b.updatedAt) : a.priority === "rush" ? -1 : 1));
      const now = Date.now();

      // Advance printing jobs
      for (const j of printing) {
        const secondsPerPage = 60 / Math.max(1, capacity.pagesPerMinute);
        const inc = (TICK / 1000 / (secondsPerPage * j.pages)) * 100 * 2.2; // demo acceleration
        const next = Math.min(100, j.progress + inc);
        const fa = failAt.current[j.id];
        if (fa !== undefined && next >= fa) {
          delete failAt.current[j.id];
          updatePrintJob(j.id, { status: "failed", progress: Math.round(fa), failureReason: ["Paper jam (simulated)", "Toner low (simulated)", "Spooler error (simulated)"][Math.floor(Math.random() * 3)] });
          continue;
        }
        if (next >= 100) {
          delete failAt.current[j.id];
          updatePrintJob(j.id, { status: "printed", progress: 100 });
        } else updatePrintJob(j.id, { progress: next });
      }

      // Promote preparing → printing when a printer is free (after ~1.2s render)
      let free = Math.max(1, capacity.printersAvailable) - printing.length;
      for (const j of preparing) {
        prepSince.current[j.id] ??= now;
        if (free <= 0) break;
        if (now - prepSince.current[j.id] < 1200) continue;
        delete prepSince.current[j.id];
        if (Math.random() < printFailureRate) failAt.current[j.id] = 35 + Math.random() * 45;
        updatePrintJob(j.id, { status: "printing", progress: 0 });
        free--;
      }
    }, TICK);
    return () => clearInterval(id);
  }, []);

  return null;
}
