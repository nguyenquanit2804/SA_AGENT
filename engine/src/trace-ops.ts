// Cross-URD: truy vết Source Artifact → Evidence → Assertion → ProposedModelChange → ChangeSet → Model Version
// → Review/Decision → Approved Baseline (R1 Cross-URD "Traceability").
// trace(id) nhận id của bất kỳ mắt xích nào (cả id entity/relationship trong model) và trả chuỗi phía trước
// (nguồn gốc) và phía sau (nơi đã dùng tới). Chỉ đọc, không sửa store.
// [đề xuất] TraceNode/TraceEdge/TraceResult: baseline chưa định nghĩa; cần Model Steward chốt.
// Quyền: cần model.read. Nút SourceArtifact/EvidenceFragment chỉ hiện chi tiết (tên, locator, classification) khi
// actor có source.read; không bao giờ trả excerpt. Mỗi lần truy vết ghi audit trace.read.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { can, GovernanceError, loadStore, recordAudit, requirePermission, type Actor, type BaselineStore } from "./baseline-ops.ts";
import { listRuns, type DiscoveryRun } from "./discovery-ops.ts";
import { loadEvidence, type EvidenceStore } from "./evidence-ops.ts";
import type { ReviewCandidate } from "./review-ops.ts";

export type TraceKind =
  | "SourceArtifact" | "EvidenceFragment" | "DiscoveryRun" | "DiscoveryAssertion" | "ProposedModelChange"
  | "ReviewItemDecision" | "ChangeSet" | "ArchitectureBaselineVersion" | "ApprovalRecord" | "BaselineLink" | "ModelElement";
export type TraceNode = { kind: TraceKind; id: string; status?: string; label?: string; detail?: Record<string, unknown>; withheld?: true };
export type TraceEdge = { from: string; to: string; relation: string };
export type TraceResult = { root: string; upstream: TraceNode[]; downstream: TraceNode[]; nodes: TraceNode[]; edges: TraceEdge[] };
export type TraceSources = { store: BaselineStore; evidence?: EvidenceStore; candidates?: ReviewCandidate[]; runs?: DiscoveryRun[] };

const key = (kind: TraceKind, id: string) => `${kind}:${id}`;

function buildGraph(src: TraceSources, showSource: boolean) {
  const { store: s, evidence: es, candidates = [], runs = [] } = src;
  const nodes = new Map<string, TraceNode>();
  const edges: TraceEdge[] = [];
  const add = (n: TraceNode) => { const k = key(n.kind, n.id); if (!nodes.has(k)) nodes.set(k, n); return k; };
  const link = (from: string, to: string, relation: string) => edges.push({ from, to, relation });
  const ensure = (kind: TraceKind, id: string) => add({ kind, id });
  const element = (t: { type?: string; id: string }) => add({ kind: "ModelElement", id: t.id, label: t.type ?? "Relationship" });

  for (const a of es?.artifacts ?? []) {
    add(showSource ? { kind: "SourceArtifact", id: a.id, label: a.name, detail: { source_type: a.source_type, classification: a.classification ?? "internal", version: a.version } }
      : { kind: "SourceArtifact", id: a.id, withheld: true });
  }
  for (const f of es?.fragments ?? []) {
    const k = add(showSource ? { kind: "EvidenceFragment", id: f.id, detail: { locator: f.locator } } : { kind: "EvidenceFragment", id: f.id, withheld: true });
    link(ensure("SourceArtifact", f.artifact_id), k, "has_fragment");
  }
  for (const r of runs) {
    const k = add({ kind: "DiscoveryRun", id: r.id, status: r.status });
    for (const fid of r.input_fragment_ids) link(ensure("EvidenceFragment", fid), k, "read_by");
  }
  for (const c of candidates) {
    // Fragment/artifact trong candidate là bản chép từ evidence store; chỉ dùng khi store không có.
    for (const f of c.fragments ?? []) {
      if (!nodes.has(key("EvidenceFragment", f.id))) {
        const k = add(showSource ? { kind: "EvidenceFragment", id: f.id, detail: { locator: f.locator } } : { kind: "EvidenceFragment", id: f.id, withheld: true });
        link(ensure("SourceArtifact", f.artifact_id), k, "has_fragment");
      }
    }
    const run = c.run_id ? ensure("DiscoveryRun", c.run_id) : undefined;
    for (const a of c.assertions) {
      const k = add({ kind: "DiscoveryAssertion", id: a.id, status: a.status, label: a.predicate, detail: { assessment: a.assessment, candidate_id: c.id } });
      for (const e of a.evidence_ids) link(ensure("EvidenceFragment", e), k, "supports");
      if (run) link(run, k, "produced");
      if (a.subject) link(k, element(a.subject), "about");
    }
    for (const p of c.proposed_changes) {
      const st = s.proposal_status[p.id] ?? p.status;
      const k = add({ kind: "ProposedModelChange", id: p.id, status: st, label: `${p.operation} ${"type" in p.target ? p.target.type : "Relationship"}:${p.target.id}`, detail: { candidate_id: c.id, created_by: p.created_by } });
      for (const e of p.evidence_ids) link(ensure("EvidenceFragment", e), k, "supports");
      for (const a of p.assertion_ids) link(ensure("DiscoveryAssertion", a), k, "justifies");
      if (run && !p.assertion_ids.length) link(run, k, "produced");
    }
    for (const d of c.decisions) {
      const k = add({ kind: "ReviewItemDecision", id: d.id, status: d.decision, detail: { reviewer_id: d.reviewer_id, decided_at: d.decided_at, rationale: d.rationale } });
      link(ensure(d.item.kind === "assertion" ? "DiscoveryAssertion" : "ProposedModelChange", d.item.id), k, "decided");
    }
  }
  for (const cs of s.change_sets) {
    const k = add({ kind: "ChangeSet", id: cs.id, status: cs.status, detail: { base_version: cs.base_version, reviewed_by: cs.reviewed_by } });
    for (const ch of cs.changes) {
      const pk = ensure("ProposedModelChange", ch.id);
      link(pk, k, "included_in");
      link(pk, element(ch.target), "changes");
    }
  }
  for (const v of s.versions) {
    const k = add({ kind: "ArchitectureBaselineVersion", id: v.version, status: v.status, detail: { approved_by: v.approved_by, model_checksum: v.model_checksum } });
    if (v.change_set_id) link(ensure("ChangeSet", v.change_set_id), k, "produced_version");
  }
  for (const a of s.approvals) {
    const k = add({ kind: "ApprovalRecord", id: a.id, status: a.decision, detail: { reviewer_id: a.reviewer_id, decided_at: a.decided_at } });
    link(ensure("ArchitectureBaselineVersion", a.baseline_version), k, "approved_by");
  }
  for (const l of s.links) {
    const id = `BL-${l.baseline_version}`;
    const k = add({ kind: "BaselineLink", id, status: "published", detail: { model_version: l.model_version, validation_report_id: l.validation_report_id, approval_ids: l.approval_ids } });
    link(ensure("ArchitectureBaselineVersion", l.baseline_version), k, "published_as");
    for (const ap of l.approval_ids) link(ensure("ApprovalRecord", ap), k, "authorizes");
  }
  return { nodes, edges };
}

// DiscoveryRun nối tới mọi fragment và assertion của run; chỉ mở rộng qua run khi run là gốc,
// để truy vết một fragment không kéo theo toàn bộ assertion khác của cùng run.
function reach(start: string[], next: Map<string, string[]>) {
  const seen = new Set<string>();
  const q = [...start];
  const roots = new Set(start);
  while (q.length) {
    const k = q.shift()!;
    if (k.startsWith("DiscoveryRun:") && !roots.has(k)) continue;
    for (const n of next.get(k) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  }
  return seen;
}

export function trace(src: TraceSources, id: string, actor: Actor, now: Date): TraceResult {
  const s = src.store;
  requirePermission(s, actor, "model.read", now);
  const { nodes, edges } = buildGraph(src, can(s, actor.id, "source.read", now));
  const roots = [...nodes.keys()].filter((k) => k.slice(k.indexOf(":") + 1) === id);
  if (!roots.length) throw new GovernanceError("not_found", `Không tìm thấy ${id} trong chuỗi truy vết của project ${s.project_id}.`);
  const fwd = new Map<string, string[]>(), back = new Map<string, string[]>();
  for (const e of edges) {
    (fwd.get(e.from) ?? fwd.set(e.from, []).get(e.from)!).push(e.to);
    (back.get(e.to) ?? back.set(e.to, []).get(e.to)!).push(e.from);
  }
  // Model element: phía trước là change/assertion nhắc tới nó; phía sau đi tiếp từ các change đó.
  const elementRoots = roots.filter((k) => k.startsWith("ModelElement:"));
  const up = reach(roots, back);
  const downFrom = [...roots.filter((k) => !k.startsWith("ModelElement:")),
    ...[...up].filter((k) => elementRoots.length && k.startsWith("ProposedModelChange:"))];
  const down = reach(downFrom, fwd);
  for (const r of roots) { up.delete(r); down.delete(r); }
  // Không đi ngang sang element khác khi đi xuống (change → element là lá).
  const order = (ks: Set<string>) => [...ks].map((k) => nodes.get(k)!).filter(Boolean);
  const all = new Set([...roots, ...up, ...down]);
  recordAudit(s, actor, "trace.read", { kind: nodes.get(roots[0])!.kind, id }, now);
  return {
    root: id,
    upstream: order(up),
    downstream: order(down),
    nodes: [...all].map((k) => nodes.get(k)!),
    edges: edges.filter((e) => all.has(e.from) && all.has(e.to)),
  };
}

// Đọc mọi nguồn truy vết từ thư mục store: store.json, evidence.json, reviews/*.json, discovery/*.json.
export function loadTraceSources(dir: string): TraceSources {
  const store = loadStore(dir);
  const rd = resolve(dir, "reviews");
  const candidates = existsSync(rd)
    ? readdirSync(rd).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(resolve(rd, f), "utf8")) as ReviewCandidate)
    : [];
  return { store, evidence: loadEvidence(dir, store.project_id), candidates, runs: listRuns(dir) };
}

// Nhóm theo mắt xích để kiểm chuỗi đủ hay thiếu.
export function chainKinds(r: TraceResult): Set<TraceKind> {
  return new Set(r.nodes.map((n) => n.kind));
}
