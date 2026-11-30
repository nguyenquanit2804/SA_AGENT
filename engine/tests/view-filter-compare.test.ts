import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBaseline, readYaml } from "../src/load.ts";
import { buildCtx } from "../src/rules.ts";
import { checkView } from "../src/view-check.ts";
import { compareViews } from "../src/view-compare.ts";
import { filterModel, ViewFilterError } from "../src/view-filter.ts";
import { generateViews, modelFingerprint, toArtifact } from "../src/views.ts";
import type { ArchitectureModel } from "../src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baseline = loadBaseline();
const KBM = resolve(here, "../../architecture_ai_vi/DEMO-KBM/04-model.yaml");
const MIN = resolve(here, "fixtures/minimal.yaml");
const load = (p: string) => structuredClone(readYaml(p) as ArchitectureModel);
const ctx = (m: ArchitectureModel) => buildCtx(m, baseline.catalogue);
const ids = (m: ArchitectureModel, col: string) => (m.entities?.[col] ?? []).map((e) => e.id);

// ---- FR-05.04
test("lọc không đổi model gốc (fingerprint trước và sau bằng nhau)", () => {
  const m = load(KBM);
  const fp = modelFingerprint(m);
  const c = ctx(m);
  generateViews(c, { filters: { domain: ["access-control"] } });
  generateViews(c, { filters: { flow: ["FL-01"], model_status: ["active"] } });
  filterModel(c, { system: ["SYS-KBM"] });
  assert.equal(modelFingerprint(m), fp);
  assert.equal(modelFingerprint(c.model), fp);
});

test("lọc domain: giữ System/Service của domain, bỏ service domain khác", () => {
  const f = filterModel(ctx(load(KBM)), { domain: ["access-control"] });
  assert.ok(ids(f, "systems").includes("SYS-GATEWAY"));
  assert.ok(ids(f, "services").includes("SVC-IAM"));
  assert.ok(!ids(f, "services").includes("SVC-KN"));
  assert.ok(ids(f, "service_capabilities").includes("CAP-IAM-LOGIN"));
  assert.ok(!ids(f, "service_capabilities").includes("CAP-KN-SHARE"));
});

test("lọc flow: V05 chỉ còn flow đã chọn; relationship giữ khi cả hai đầu còn", () => {
  const c = ctx(load(KBM));
  const gs = generateViews(c, { filters: { flow: ["FL-01"] } });
  assert.deepEqual(gs.filter((g) => g.view_id === "V05").map((g) => g.key), ["V05-FL-01"]);
  const f = filterModel(c, { flow: ["FL-01"] });
  assert.ok(!ids(f, "flows").includes("FL-02"));
  const keep = new Set(Object.values(f.entities ?? {}).flatMap((xs) => (xs as { id: string }[]).map((e) => e.id)));
  for (const r of f.relationships ?? []) assert.ok(keep.has(r.source.id) && keep.has(r.target.id), r.id);
});

test("lọc AND giữa các chiều; model_status loại entity khác trạng thái", () => {
  const c = ctx(load(KBM));
  const both = filterModel(c, { domain: ["access-control"], flow: ["FL-01"] });
  const dom = filterModel(c, { domain: ["access-control"] });
  const flo = filterModel(c, { flow: ["FL-01"] });
  for (const s of ids(both, "services")) assert.ok(ids(dom, "services").includes(s) && ids(flo, "services").includes(s), s);
  assert.ok(ids(both, "services").length <= Math.min(ids(dom, "services").length, ids(flo, "services").length));
  const m = load(MIN);
  (m.entities!.services[0] as { status?: string }).status = "planned";
  assert.ok(!ids(filterModel(ctx(m), { model_status: ["active"] }), "services").includes("SVC-A"));
});

test("bộ lọc sai bị từ chối", () => {
  const c = ctx(load(KBM));
  assert.throws(() => filterModel(c, { domain: ["khong-co"] }), ViewFilterError);
  assert.throws(() => filterModel(c, { system: ["SVC-IAM"] }), ViewFilterError);
  assert.throws(() => filterModel(c, { model_status: ["retired"] }), ViewFilterError);
  assert.throws(() => generateViews(c, { filters: { host: ["x"] } as never }), ViewFilterError);
});

test("view đã lọc ghi @filter + artifact.filters; kiểm lại không báo VIEW-002/003", () => {
  const m = load(KBM);
  const c = ctx(m);
  const gs = generateViews(c, { filters: { domain: ["access-control"] } });
  for (const g of gs) {
    assert.match(g.content, /%% @filter \{"domain":\["access-control"\]\}/);
    const a = toArtifact(m, g, { baseline, now: new Date("2026-11-22T00:00:00Z") }) as unknown as Record<string, unknown>;
    assert.deepEqual(a.filters, { domain: ["access-control"] });
    const rs = checkView(c, { name: g.key, content: g.content, artifact: a }).map((f) => f.rule_id);
    assert.ok(!rs.includes("VIEW-002") && !rs.includes("VIEW-003") && !rs.includes("VIEW-005"), `${g.key}: ${rs}`);
  }
});

// ---- FR-05.12
test("so sánh hai version: liệt kê view đổi và không đổi; không sửa model", () => {
  const a = load(MIN), b = load(MIN);
  b.entities!.data_entities.push({ id: "DE-B", name: "Dữ liệu B" } as never);
  const fa = modelFingerprint(a), fb = modelFingerprint(b);
  const r = compareViews(ctx(a), ctx(b), { from_version: "1", to_version: "2" });
  const st = Object.fromEntries(r.views.map((v) => [v.key, v.status]));
  assert.equal(st.V06, "changed");
  assert.ok(r.views.find((v) => v.key === "V06")!.elements.some((e) => e.ref.id === "DE-B" && e.kind === "added"));
  assert.ok(Object.values(st).includes("unchanged"));
  assert.equal(r.summary.changed + r.summary.unchanged + r.summary.added + r.summary.removed, r.views.length);
  assert.equal(modelFingerprint(a), fa);
  assert.equal(modelFingerprint(b), fb);
  for (const k of ["diff", "diff_status", "change_status"]) assert.ok(!JSON.stringify(b).includes(`"${k}"`));
});

test("so sánh: đổi tên entity → modified; xoá flow → view V05 removed", () => {
  const a = load(KBM), b = load(KBM);
  b.entities!.services.find((s) => s.id === "SVC-IAM")!.name = "IAM Service v2";
  b.entities!.flows = b.entities!.flows.filter((f) => f.id !== "FL-04");
  const r = compareViews(ctx(a), ctx(b), { from_version: "1", to_version: "2" });
  const v = (k: string) => r.views.find((x) => x.key === k)!;
  assert.equal(v("V05-FL-04").status, "removed");
  assert.ok(r.views.some((x) => x.elements.some((e) => e.ref.id === "SVC-IAM" && e.kind === "modified")));
});

test("so sánh cùng model: mọi view unchanged", () => {
  const r = compareViews(ctx(load(KBM)), ctx(load(KBM)), { from_version: "1", to_version: "1" });
  assert.equal(r.summary.unchanged, r.views.length);
});
