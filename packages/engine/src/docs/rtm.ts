// Requirement traceability (URD-12): requirement → use case → flow → capability → service.
import { type ModelIndex } from "../project/model-index.js";
import type { FlowStep, UseCase } from "../schema.js";
import { named, table } from "./markdown.js";

export const UNLINKED_REQUIREMENT = "(chưa gắn yêu cầu)";

export type RtmRow = {
  requirement: string;
  useCase: string;
  flow?: string;
  role?: string;
  capabilities: string[];
  services: string[];
  gaps: string[];
  /** Model element IDs this row was derived from. */
  refs: string[];
};

export function rtmRows(ix: ModelIndex): RtmRow[] {
  const rows: RtmRow[] = [];
  for (const uc of ix.all<UseCase>("UseCase")) {
    const requirements = uc.requirement_refs?.length ? [...uc.requirement_refs].sort() : [UNLINKED_REQUIREMENT];
    const flows = ix.out(uc.id, "realized-by", "Flow");
    for (const requirement of requirements) {
      const base = requirement === UNLINKED_REQUIREMENT ? ["chưa gắn yêu cầu"] : [];
      if (flows.length === 0) {
        rows.push({ requirement, useCase: uc.id, capabilities: [], services: [], gaps: [...base, "thiếu flow"], refs: [uc.id] });
        continue;
      }
      for (const realized of flows) {
        const trace = traceFlow(ix, realized.target.id, base);
        rows.push({ requirement, useCase: uc.id, role: role(realized.attributes?.role), ...trace, refs: [uc.id, realized.id, ...trace.refs] });
      }
    }
  }
  return rows;
}

const role = (v: unknown) => (v === undefined ? undefined : String(v));

function traceFlow(ix: ModelIndex, flowId: string, gaps: string[]) {
  const refs = [flowId];
  const capabilities = new Set<string>();
  const services = new Set<string>();
  const out = [...gaps];
  const steps = ix.out(flowId, "contains", "FlowStep");
  if (steps.length === 0) out.push("flow chưa có bước");
  for (const s of steps) {
    refs.push(s.id, s.target.id);
    const step = ix.get(s.target.id)?.entity as FlowStep | undefined;
    const invokes = ix.out(s.target.id, "invokes", "ServiceCapability");
    if (step?.type === "invoke" && invokes.length === 0) out.push(`bước ${s.target.id} chưa rõ capability`);
    for (const inv of invokes) {
      refs.push(inv.id, inv.target.id);
      capabilities.add(inv.target.id);
      const providers = ix.in(inv.target.id, "provides", "Service");
      if (providers.length === 0) out.push(`thiếu service cung cấp ${inv.target.id}`);
      for (const p of providers) {
        refs.push(p.id, p.source.id);
        services.add(p.source.id);
      }
    }
  }
  return { flow: flowId, capabilities: [...capabilities].sort(), services: [...services].sort(), gaps: [...new Set(out)], refs };
}

export function rtmTable(ix: ModelIndex, rows: RtmRow[]): string {
  const list = (ids: string[]) => ids.map((id) => named(ix.name(id), id)).join(", ");
  return table(
    ["Yêu cầu", "Use case", "Flow (vai trò)", "Capability", "Service", "Trạng thái"],
    rows.map((r) => [
      r.requirement,
      named(ix.name(r.useCase), r.useCase),
      r.flow ? `${named(ix.name(r.flow), r.flow)}${r.role ? ` (${r.role})` : ""}` : undefined,
      list(r.capabilities),
      list(r.services),
      r.gaps.length ? `Thiếu: ${r.gaps.join("; ")}` : "Đầy đủ",
    ]),
  );
}
