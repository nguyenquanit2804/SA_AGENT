// Model comparison: added / changed / removed / unchanged with field-level changes.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { ArchitectureModel, diffModels, renderDiff } from "@sa-agent/engine";

const BASE = parse(readFileSync(new URL("../../../fixtures/models/complete.yaml", import.meta.url), "utf8"));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any;
const clone = (): M => structuredClone(BASE);
const model = (m: M) => ArchitectureModel.parse(m);

describe("diffModels", () => {
  it("reports identical models", () => {
    const d = diffModels(model(clone()), model(clone()));
    expect(d.identical).toBe(true);
    expect(d.elements).toEqual([]);
    expect(d.counts.added + d.counts.changed + d.counts.removed).toBe(0);
    expect(renderDiff(d)).toContain("Hai phiên bản giống nhau.");
  });

  it("classifies added, changed and removed elements with field changes", () => {
    const a = clone();
    const b = clone();
    b.entities.service_capabilities.push({ id: "CAP-NEW", name: "Cancel order" });
    b.entities.services.find((s: M) => s.id === "SVC-A").domain = "Sales";
    b.relationships = b.relationships.filter((r: M) => r.id !== "REL-08");
    const d = diffModels(model(a), model(b));
    expect(d.identical).toBe(false);
    const by = Object.fromEntries(d.elements.map((e) => [e.key, e]));
    expect(by["CAP-NEW"]).toMatchObject({ status: "added", kind: "entity", type: "ServiceCapability", name: "Cancel order" });
    expect(by["REL-08"]).toMatchObject({ status: "removed", kind: "relationship", type: "exposed-by" });
    expect(by["SVC-A"]!.status).toBe("changed");
    expect(by["SVC-A"]!.fields!.find((f) => f.field === "domain")!.after).toBe("Sales");
    expect(d.counts).toMatchObject({ added: 1, changed: 1, removed: 1 });
    const md = renderDiff(d, "baseline v1", "hiện tại");
    expect(md).toContain("| Thêm | ServiceCapability | CAP-NEW |");
    expect(md).toContain("| Xoá | exposed-by | REL-08 |");
  });

  it("lists unchanged elements only on request and is order-independent", () => {
    const a = clone();
    const b = clone();
    b.relationships.reverse();
    for (const list of Object.values(b.entities) as M[][]) list.reverse();
    expect(diffModels(model(a), model(b)).identical).toBe(true);
    const all = diffModels(model(a), model(b), { includeUnchanged: true });
    expect(all.elements.length).toBe(all.counts.unchanged);
    expect(all.elements.every((e) => e.status === "unchanged")).toBe(true);
  });
});
