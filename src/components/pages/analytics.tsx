"use client";

import { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { BarChart3, ClipboardList, Download, GitBranch, LineChart, ScatterChart, Sigma, TrendingUp, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { DOC_TYPES, DOC_TYPE_IDS, ISSUE_LABEL } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import { downloadText, parseCSV, toCSV } from "@/lib/utils";
import { PageHeader } from "../shared";
import { Badge, Button, Panel, Select, SyntheticNote, Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/primitives";
import { buildDataset, type AnalyticsFilter } from "../analytics/dataset";
import { CheckSheet, ControlChartTool, DescriptiveTool, HistogramTool, ParetoTool, ScatterTool } from "../analytics/tools";

const Fishbone = dynamic(() => import("../analytics/fishbone").then((m) => m.Fishbone), { ssr: false, loading: () => <div className="skeleton h-[560px]" /> });

export function Analytics() {
  const requests = useStore((s) => s.requests);
  const issues = useStore((s) => s.issues);
  const imported = useStore((s) => s.imported);
  const setImported = useStore((s) => s.setImported);
  const [f, setF] = useState<AnalyticsFilter>({ days: 45, doc: "all", window: "all" });
  const ds = useMemo(() => buildDataset(requests, issues, f), [requests, issues, f]);
  const fileRef = useRef<HTMLInputElement>(null);

  const onImport = async (file: File) => {
    if (file.size > 2_000_000) return toast.error("File too large", { description: "Maximum 2 MB." });
    const rows = parseCSV(await file.text());
    if (rows.length < 2) return toast.error("CSV needs a header row and data rows.");
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const vi = header.findIndex((h) => ["value", "observation", "y", "minutes", "hours"].includes(h));
    const li = header.findIndex((h) => ["label", "date", "day", "id", "x"].includes(h));
    const valueIdx = vi >= 0 ? vi : header.length - 1;
    const parsed = rows
      .slice(1)
      .map((r, i) => ({ label: (li >= 0 ? r[li] : String(i + 1))?.trim().slice(0, 40) || String(i + 1), value: Number(r[valueIdx]) }))
      .filter((r) => Number.isFinite(r.value))
      .slice(0, 5000);
    if (parsed.length < 2) return toast.error("No numeric values found", { description: "Use columns like: label,value" });
    setImported({ name: file.name.replace(/\.csv$/i, "").slice(0, 32), rows: parsed });
    toast.success(`Imported ${parsed.length} observations`, { description: "Available in Histogram and Control Chart." });
  };

  const exportData = () => {
    downloadText(
      `regisync-qc-daily-${new Date().toISOString().slice(0, 10)}.csv`,
      toCSV(ds.daily.map((d) => ({ day: d.day, volume: d.volume, released: d.released, rework: d.rework, mean_turnaround_h: d.meanTat.toFixed(3), mean_payment_wait_h: d.meanPayWait.toFixed(3), open_workload: d.backlog }))),
    );
    downloadText(
      `regisync-qc-issues-${new Date().toISOString().slice(0, 10)}.csv`,
      toCSV(ds.issues.map((i) => ({ id: i.id, recorded_at: i.at, category: ISSUE_LABEL[i.category], window: i.window, request: i.requestId ?? "", note: i.note }))),
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="IE 424 · Statistical Quality Control"
        title="Quality Control"
        italic="Analytics"
        description="The seven basic quality tools computed live from REGISYNC's operational data. Filters apply across every tool. Synthetic data is clearly labeled and must not be presented as research results."
        actions={
          <>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
            <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload size={14} /> Import CSV</Button>
            <Button variant="outline" onClick={exportData}><Download size={14} /> Export data</Button>
          </>
        }
      />

      <Panel className="mb-4 flex flex-wrap items-center gap-2 p-3">
        <Select value={f.days} onChange={(e) => setF({ ...f, days: Number(e.target.value) })} aria-label="Date range">
          {[7, 14, 30, 45, 60].map((d) => <option key={d} value={d}>Last {d} days</option>)}
        </Select>
        <Select value={f.doc} onChange={(e) => setF({ ...f, doc: e.target.value })} aria-label="Document type">
          <option value="all">All document types</option>
          {DOC_TYPE_IDS.map((d) => <option key={d} value={d}>{DOC_TYPES[d].name}</option>)}
        </Select>
        <Select value={f.window} onChange={(e) => setF({ ...f, window: e.target.value })} aria-label="Window">
          <option value="all">All windows</option>
          {[1, 2, 3, 4, 5, 6, 7].map((w) => <option key={w} value={w}>Window {w}</option>)}
        </Select>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
          <span className="tnum">{ds.requests.length} requests · {ds.released.length} released · {ds.issues.length} issues · {ds.daily.length} days</span>
          {imported && (
            <Badge tone="info">
              Imported: {imported.name} ({imported.rows.length})
              <button onClick={() => setImported(undefined)} aria-label="Remove imported dataset" className="ml-1"><X size={11} /></button>
            </Badge>
          )}
          <Badge tone="warning">Synthetic</Badge>
        </div>
      </Panel>

      <Tabs defaultValue="check">
        <TabsList className="mb-4">
          <TabsTrigger value="check"><ClipboardList size={14} /> Check sheet</TabsTrigger>
          <TabsTrigger value="hist"><BarChart3 size={14} /> Histogram</TabsTrigger>
          <TabsTrigger value="pareto"><TrendingUp size={14} /> Pareto</TabsTrigger>
          <TabsTrigger value="scatter"><ScatterChart size={14} /> Scatter</TabsTrigger>
          <TabsTrigger value="fishbone"><GitBranch size={14} /> Cause & effect</TabsTrigger>
          <TabsTrigger value="control"><LineChart size={14} /> Control charts</TabsTrigger>
          <TabsTrigger value="stats"><Sigma size={14} /> Descriptive</TabsTrigger>
        </TabsList>
        <TabsContent value="check"><CheckSheet ds={ds} /></TabsContent>
        <TabsContent value="hist"><HistogramTool ds={ds} /></TabsContent>
        <TabsContent value="pareto"><ParetoTool ds={ds} /></TabsContent>
        <TabsContent value="scatter"><ScatterTool ds={ds} /></TabsContent>
        <TabsContent value="fishbone"><Fishbone /></TabsContent>
        <TabsContent value="control"><ControlChartTool ds={ds} /></TabsContent>
        <TabsContent value="stats"><DescriptiveTool ds={ds} /></TabsContent>
      </Tabs>
      <SyntheticNote className="mt-6">
        CSV import accepts authorized, anonymized datasets with a header row (e.g. <code className="font-mono">label,value</code>). Imported data stays in this browser only.
      </SyntheticNote>
    </div>
  );
}
