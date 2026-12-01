import { describe, expect, it } from "vitest";
import { DEFAULT_PARAMS, entityState, simulate } from "@/lib/simulation";
import { generateDemoData } from "@/lib/seed";

describe("discrete-event simulation", () => {
  it("is deterministic for a given seed", () => {
    const a = simulate("current", DEFAULT_PARAMS);
    const b = simulate("current", DEFAULT_PARAMS);
    expect(a.staffHours).toBe(b.staffHours);
    expect(a.avgTurnaround).toBe(b.avgTurnaround);
  });
  it("processes every request", () => {
    const r = simulate("proposed", DEFAULT_PARAMS);
    expect(r.traces).toHaveLength(DEFAULT_PARAMS.volume);
    expect(r.traces.every((t) => Number.isFinite(t.done))).toBe(true);
    expect(r.completedInHours + r.backlog).toBe(DEFAULT_PARAMS.volume);
  });
  it("never exceeds resource capacity", () => {
    const r = simulate("current", { ...DEFAULT_PARAMS, registrarStaff: 2, volume: 80 });
    const segs = r.traces.flatMap((t) => t.segments.filter((s) => t.steps[s.step].pool === "registrar" && s.end > s.start));
    for (const s of segs) {
      const busy = segs.filter((o) => o.start <= s.start && s.start < o.end).length;
      expect(busy).toBeLessThanOrEqual(2);
    }
  });
  it("service never starts before enqueue", () => {
    const r = simulate("current", DEFAULT_PARAMS);
    for (const t of r.traces) for (const s of t.segments) expect(s.start).toBeGreaterThanOrEqual(s.enq - 1e-9);
  });
  it("proposed flow has fewer physical transactions and manual steps under defaults", () => {
    const c = simulate("current", DEFAULT_PARAMS);
    const p = simulate("proposed", DEFAULT_PARAMS);
    expect(p.physicalTransactions).toBeLessThan(c.physicalTransactions);
    expect(p.manualSteps).toBeLessThan(c.manualSteps);
  });
  it("staff-hours equal busy time of staff pools", () => {
    const r = simulate("current", DEFAULT_PARAMS);
    const sum = (r.pools.registrar.busy + r.pools.cashier.busy + r.pools.certifier.busy) / 60;
    expect(r.staffHours).toBeCloseTo(sum);
  });
  it("entityState reflects pending/done", () => {
    const r = simulate("current", DEFAULT_PARAMS);
    const t = r.traces[0];
    expect(entityState(t, t.arrival - 1).phase).toBe("pending");
    expect(entityState(t, t.done + 1).phase).toBe("done");
  });
});

describe("synthetic seed", () => {
  const data = generateDemoData(new Date("2026-12-01T10:00:00"), 1);
  it("is internally consistent: verified payments for every paid stage", () => {
    const paid = data.requests.filter((r) => ["payment_verified", "preparation", "quality", "certification", "ready", "released"].includes(r.stage));
    for (const r of paid) {
      const p = data.payments.find((x) => x.id === r.paymentId);
      expect(p?.status).toBe("verified");
    }
  });
  it("uses synthetic identifiers only", () => {
    expect(data.requests.every((r) => r.studentId.startsWith("SYN-"))).toBe(true);
    expect(data.payments.every((p) => p.ref.startsWith("SIM-"))).toBe(true);
  });
  it("ready requests carry an active claim token", () => {
    for (const r of data.requests.filter((x) => x.stage === "ready")) expect(r.claim?.status).toBe("active");
  });
});
