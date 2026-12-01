/**
 * Mock integration adapters. REGISYNC is independent of real university
 * infrastructure; each adapter defines the contract a future authorized
 * integration would implement, and returns simulated responses today.
 */

export interface IntegrationAdapter {
  id: string;
  name: string;
  system: string;
  direction: "inbound" | "outbound" | "bidirectional";
  contract: string[];
  mode: "simulated";
  ping: () => Promise<{ ok: boolean; latencyMs: number; message: string }>;
}

const simulatedPing = (min: number, max: number, message: string) => async () => {
  const latencyMs = Math.round(min + Math.random() * (max - min));
  await new Promise((r) => setTimeout(r, latencyMs));
  return { ok: true, latencyMs, message };
};

export const ADAPTERS: IntegrationAdapter[] = [
  {
    id: "odrs",
    name: "Online Document Request System",
    system: "Existing university ODRS (requests, appointments, tracking)",
    direction: "bidirectional",
    contract: ["GET /requests?since=… → new document requests", "PATCH /requests/{id}/status ← fulfillment stage updates"],
    mode: "simulated",
    ping: simulatedPing(80, 220, "Mock ODRS responded with synthetic request feed"),
  },
  {
    id: "sis",
    name: "Student Information System",
    system: "Grades and enrollment records (read-only)",
    direction: "inbound",
    contract: ["GET /students/{id}/grades → synthetic grade records", "GET /students/{id}/enrollment"],
    mode: "simulated",
    ping: simulatedPing(60, 160, "Mock SIS returned synthetic academic records"),
  },
  {
    id: "payments",
    name: "Payment gateway",
    system: "GCash / Maya / bank channels",
    direction: "bidirectional",
    contract: ["POST /intents → payment reference", "Webhook: payment.settled → cashier verification queue"],
    mode: "simulated",
    ping: simulatedPing(120, 320, "Sandbox-style mock — no credentials, no funds"),
  },
  {
    id: "docgen",
    name: "Document preparation service",
    system: "Template rendering for CTC, COR, COE",
    direction: "outbound",
    contract: ["POST /render {template, record} → SAMPLE-watermarked PDF"],
    mode: "simulated",
    ping: simulatedPing(90, 200, "Rendered synthetic preview"),
  },
  {
    id: "print",
    name: "Printing service",
    system: "Registrar print queue",
    direction: "outbound",
    contract: ["POST /jobs → job id", "Events: preparing → printing → printed | failed"],
    mode: "simulated",
    ping: simulatedPing(40, 120, "Simulated spooler online"),
  },
  {
    id: "notify",
    name: "Notification service",
    system: "Student email / SMS / push",
    direction: "outbound",
    contract: ["POST /notify {template, channel} — no personal data in payload beyond request reference"],
    mode: "simulated",
    ping: simulatedPing(50, 140, "Notifications routed to in-app preview only"),
  },
];
