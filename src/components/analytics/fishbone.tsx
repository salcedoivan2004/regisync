"use client";

import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Background, Controls, Handle, Position, ReactFlow, applyNodeChanges, type Edge, type Node, type NodeChange, type NodeProps } from "@xyflow/react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { DEFAULT_FISHBONE } from "@/lib/seed";
import type { FishboneCause, FishboneState } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useCan } from "../shared";
import { Badge, Button, Input, Label, Panel, Select, Textarea } from "../ui/primitives";
import { Interpretation } from "./tools";

const STATUS_META: Record<FishboneCause["status"], { label: string; tone: "neutral" | "warning" | "success"; cls: string }> = {
  hypothetical: { label: "Hypothetical", tone: "neutral", cls: "border-dashed border-line-strong" },
  under_review: { label: "Under review", tone: "warning", cls: "border-[var(--amber)]" },
  validated: { label: "Validated root cause", tone: "success", cls: "border-[var(--sage)] border-2" },
};

function HeadNode({ data }: NodeProps) {
  return (
    <div className="max-w-[220px] rounded-2xl bg-[var(--accent)] px-4 py-3 text-[13px] font-semibold leading-snug text-[var(--accent-ink)] shadow-lg">
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <div className="text-[9.5px] uppercase tracking-[0.14em] opacity-75">Effect / problem</div>
      {String(data.label)}
    </div>
  );
}
function CategoryNode({ data }: NodeProps) {
  return (
    <div className="rounded-xl bg-[var(--ink)] px-3 py-1.5 text-[12px] font-semibold text-[var(--bg)] shadow">
      <Handle type="target" position={data.top ? Position.Top : Position.Bottom} className="!opacity-0" />
      <Handle type="source" position={data.top ? Position.Bottom : Position.Top} className="!opacity-0" />
      {String(data.label)}
    </div>
  );
}
function CauseNode({ data, selected }: NodeProps) {
  const st = data.status as FishboneCause["status"];
  return (
    <div className={cn("max-w-[190px] rounded-lg border bg-[var(--glass-solid)] px-2.5 py-1.5 text-[11px] leading-snug text-[var(--ink)] shadow-sm", STATUS_META[st].cls, selected && "ring-2 ring-[var(--accent)]")}>
      <Handle type="source" position={Position.Right} className="!opacity-0" />
      {String(data.label)}
      {data.evidence ? <div className="mt-0.5 text-[9.5px] text-[var(--ink-3)]">◆ evidence linked</div> : null}
    </div>
  );
}
const nodeTypes = { head: HeadNode, category: CategoryNode, cause: CauseNode };

function layout(f: FishboneState): Node[] {
  const nodes: Node[] = [{ id: "head", type: "head", position: f.positions.head ?? { x: 980, y: 230 }, data: { label: f.problem } }];
  f.categories.forEach((c, i) => {
    const top = i % 2 === 0;
    const col = Math.floor(i / 2);
    const cx = 120 + col * 300;
    const id = `cat:${c}`;
    nodes.push({ id, type: "category", position: f.positions[id] ?? { x: cx, y: top ? 20 : 470 }, data: { label: c, top } });
    f.causes
      .filter((x) => x.category === c)
      .forEach((x, k) => {
        nodes.push({
          id: x.id,
          type: "cause",
          position: f.positions[x.id] ?? { x: cx + 40 + k * 26, y: top ? 80 + k * 52 : 410 - k * 52 },
          data: { label: x.text, status: x.status, evidence: x.evidence },
        });
      });
  });
  return nodes;
}

export function Fishbone() {
  const fishbone = useStore((s) => s.fishbone);
  const setFishbone = useStore((s) => s.setFishbone);
  const canEdit = useCan("analytics.record");
  const [nodes, setNodes] = useState<Node[]>(() => layout(fishbone));
  const [selected, setSelected] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const [draft, setDraft] = useState({ category: fishbone.categories[0] ?? "", text: "", status: "hypothetical" as FishboneCause["status"], evidence: "" });

  useEffect(() => setNodes(layout(fishbone)), [fishbone]);

  const edges: Edge[] = useMemo(() => {
    const e: Edge[] = [];
    fishbone.categories.forEach((c) => {
      e.push({ id: `e-cat-${c}`, source: `cat:${c}`, target: "head", type: "straight", style: { stroke: "var(--ink-3)", strokeWidth: 1.6 } });
      fishbone.causes.filter((x) => x.category === c).forEach((x) => e.push({ id: `e-${x.id}`, source: x.id, target: `cat:${c}`, type: "straight", style: { stroke: "var(--line-strong)" } }));
    });
    return e;
  }, [fishbone]);

  const onNodesChange = useCallback((ch: NodeChange[]) => setNodes((ns) => applyNodeChanges(ch, ns)), []);
  const persistPositions = useCallback(
    (_: unknown, n: Node) => {
      setFishbone({ ...fishbone, positions: { ...fishbone.positions, [n.id]: n.position } });
    },
    [fishbone, setFishbone],
  );

  const sel = fishbone.causes.find((c) => c.id === selected);
  const update = (patch: Partial<FishboneCause>) => sel && setFishbone({ ...fishbone, causes: fishbone.causes.map((c) => (c.id === sel.id ? { ...c, ...patch } : c)) });
  const counts = { hypothetical: 0, under_review: 0, validated: 0 };
  fishbone.causes.forEach((c) => counts[c.status]++);

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
          <div className="mr-auto">
            <div className="eyebrow">Cause-and-effect (Ishikawa) diagram</div>
            <h3 className="mt-1 text-[14.5px] font-semibold">Drag nodes to reorganize · click a cause to edit</h3>
          </div>
          <Badge>{counts.hypothetical} hypothetical</Badge>
          <Badge tone="warning">{counts.under_review} under review</Badge>
          <Badge tone="success">{counts.validated} validated</Badge>
        </div>
        <div className="h-[560px]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onNodeDragStop={persistPositions}
            onNodeClick={(_, n) => setSelected(n.type === "cause" ? n.id : null)}
            onPaneClick={() => setSelected(null)}
            nodesDraggable={canEdit}
            fitView
            fitViewOptions={{ padding: 0.12 }}
            proOptions={{ hideAttribution: true }}
            minZoom={0.3}
          >
            <Background gap={22} size={1} color="var(--line-strong)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </Panel>

      <Panel className="space-y-5 p-5">
        <div>
          <Label htmlFor="fb-problem">Problem statement (effect)</Label>
          <Textarea id="fb-problem" disabled={!canEdit} value={fishbone.problem} onChange={(e) => setFishbone({ ...fishbone, problem: e.target.value })} className="min-h-[56px]" />
        </div>

        {sel ? (
          <div className="space-y-3 rounded-2xl border border-line p-4">
            <div className="flex items-center justify-between">
              <div className="eyebrow">Edit cause</div>
              <Button size="icon-sm" variant="ghost" disabled={!canEdit} aria-label="Delete cause" onClick={() => { setFishbone({ ...fishbone, causes: fishbone.causes.filter((c) => c.id !== sel.id) }); setSelected(null); }}>
                <Trash2 size={14} />
              </Button>
            </div>
            <Input disabled={!canEdit} value={sel.text} onChange={(e) => update({ text: e.target.value })} aria-label="Cause text" />
            <Select disabled={!canEdit} value={sel.category} onChange={(e) => update({ category: e.target.value })} className="w-full" aria-label="Category">
              {fishbone.categories.map((c) => <option key={c}>{c}</option>)}
            </Select>
            <Select disabled={!canEdit} value={sel.status} onChange={(e) => update({ status: e.target.value as FishboneCause["status"] })} className="w-full" aria-label="Validation status">
              {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
            <Textarea disabled={!canEdit} placeholder="Supporting evidence (e.g., Pareto rank, time-study observation, scatter r)" value={sel.evidence} onChange={(e) => update({ evidence: e.target.value })} />
            {sel.status === "validated" && !sel.evidence.trim() && <p className="text-[11.5px] text-amber">A validated root cause should cite supporting evidence.</p>}
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-dashed border-line-strong p-4">
            <div className="eyebrow">Add potential cause</div>
            <Select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} className="w-full" aria-label="Category">
              {fishbone.categories.map((c) => <option key={c}>{c}</option>)}
            </Select>
            <Input placeholder="Cause description" value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
            <Input placeholder="Evidence (optional)" value={draft.evidence} onChange={(e) => setDraft({ ...draft, evidence: e.target.value })} />
            <Button
              variant="primary"
              className="w-full"
              disabled={!canEdit || !draft.text.trim() || !draft.category}
              onClick={() => {
                setFishbone({ ...fishbone, causes: [...fishbone.causes, { id: `c${Date.now()}`, category: draft.category, text: draft.text.trim(), status: "hypothetical", evidence: draft.evidence }] });
                setDraft({ ...draft, text: "", evidence: "" });
              }}
            >
              <Plus size={14} /> Add cause
            </Button>
          </div>
        )}

        <div className="flex gap-2">
          <Input placeholder="New category (e.g., Policies)" value={newCat} onChange={(e) => setNewCat(e.target.value)} disabled={!canEdit} />
          <Button
            variant="outline"
            disabled={!canEdit || !newCat.trim() || fishbone.categories.includes(newCat.trim())}
            onClick={() => {
              setFishbone({ ...fishbone, categories: [...fishbone.categories, newCat.trim()] });
              setNewCat("");
            }}
          >
            Add
          </Button>
        </div>
        <Button size="sm" variant="ghost" disabled={!canEdit} onClick={() => { setFishbone(JSON.parse(JSON.stringify(DEFAULT_FISHBONE))); setSelected(null); }}>
          <RotateCcw size={13} /> Reset diagram
        </Button>
        <Interpretation defaultOpen>
          Causes start as <b className="text-ink-2">hypothetical</b> (from interviews and brainstorming). Promote a cause to <b className="text-ink-2">validated</b> only when supported by evidence — e.g., a Pareto priority, a significant correlation, or time-study measurements. The 6M categories are editable.
        </Interpretation>
      </Panel>
    </div>
  );
}
