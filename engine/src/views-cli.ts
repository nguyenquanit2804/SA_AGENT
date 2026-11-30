#!/usr/bin/env -S npx tsx
// sa-views --model <file> [--view V01..V06|all] [--flow FL-xx] [--out <dir>] [--profile …] [--baseline <dir>]
// Sinh view Mermaid + ViewArtifact (.view.json). Không --out thì in Mermaid ra stdout.
// sa-views --model <file> --check <dir>: kiểm VIEW-001..005 cho view đã lưu (thay cho sa-validate --views khi chỉ cần phần view).
// Bộ lọc FR-05.04 (lặp được, trong một chiều là OR, giữa các chiều là AND):
//   [--domain …]… [--system SYS-…]… [--application APP-…]… [--filter-flow FL-…]… [--status active|planned|deprecated]…
// So sánh FR-05.12 (in kết quả tạm thời, không ghi file view; VIEW-005):
//   sa-views --model <cũ> --compare <mới> [--json] [bộ lọc]
//   sa-views --store <dir> --from <v> --to <v> --actor <id> [--json] [bộ lọc]   (cần model.read)
import { mkdirSync, writeFileSync } from "node:fs";
import { GovernanceError, loadStore, requirePermission, versionModel } from "./baseline-ops.ts";
import { compareViews, type ViewComparison } from "./view-compare.ts";
import { normalizeFilters, ViewFilterError, type ViewFilters } from "./view-filter.ts";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { loadBaseline, readYaml } from "./load.ts";
import { buildCtx } from "./rules.ts";
import { checkView, loadViewDir } from "./view-check.ts";
import { generateViews, toArtifact, VIEW_IDS, viewFileBase, type ViewId } from "./views.ts";
import type { ArchitectureModel, LifecycleProfile } from "./types.ts";

const { values } = parseArgs({
  options: {
    model: { type: "string" },
    view: { type: "string", default: "all" },
    flow: { type: "string" },
    out: { type: "string" },
    check: { type: "string" },
    profile: { type: "string" },
    baseline: { type: "string" },
    domain: { type: "string", multiple: true }, system: { type: "string", multiple: true },
    application: { type: "string", multiple: true }, "filter-flow": { type: "string", multiple: true },
    status: { type: "string", multiple: true },
    compare: { type: "string" }, store: { type: "string" }, from: { type: "string" }, to: { type: "string" },
    actor: { type: "string" }, json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run views -- --model <file> [--view V01..V06|all] [--flow FL-xx] [bộ lọc] [--out <dir>] | --check <dir> | --compare <file> ; hoặc --store <dir> --from <v> --to <v> --actor <id> (xem đầu file src/views-cli.ts)";
const die = (msg: string, code = 2): never => { console.error(msg); process.exit(code); };

let filters: ViewFilters | undefined;
try {
  filters = normalizeFilters({
    domain: values.domain, system: values.system, application: values.application,
    flow: values["filter-flow"], model_status: values.status,
  });
} catch (e) { if (e instanceof ViewFilterError) die(e.message); throw e; }

function printComparison(r: ViewComparison) {
  if (values.json) { console.log(JSON.stringify(r, null, 2)); return; }
  console.log(`So sánh view ${r.from_version} → ${r.to_version}${r.filters ? ` (lọc ${JSON.stringify(r.filters)})` : ""}`);
  for (const v of r.views) {
    const n = (k: string) => v.elements.filter((e) => e.kind === k).length;
    console.log(`  ${v.key.padEnd(10)} ${v.status.padEnd(9)} +${n("added")} -${n("removed")} ~${n("modified")} =${n("unchanged")}`);
    for (const e of v.elements.filter((e) => e.kind !== "unchanged"))
      console.log(`      ${e.kind.padEnd(8)} ${"type" in e.ref ? `${e.ref.type}:` : "Rel:"}${e.ref.id}`);
  }
  console.log(`→ ${r.summary.changed} đổi, ${r.summary.added} thêm, ${r.summary.removed} bỏ, ${r.summary.unchanged} không đổi`);
}

if (values.store) {
  if (!values.from || !values.to || !values.actor) die(`--store cần --from, --to, --actor. ${usage}`);
  const baseline = loadBaseline(values.baseline);
  try {
    const s = loadStore(values.store);
    requirePermission(s, { id: values.actor!, kind: "human" }, "model.read", new Date());
    const views = values.view === "all" ? undefined : values.view!.split(",").map((x) => x.trim().toUpperCase()) as ViewId[];
    const r = compareViews(buildCtx(versionModel(s, values.from!), baseline.catalogue), buildCtx(versionModel(s, values.to!), baseline.catalogue),
      { from_version: values.from!, to_version: values.to!, views, flow: values.flow, filters });
    printComparison(r);
  } catch (e) {
    if (e instanceof GovernanceError) die(`[${e.code}] ${e.message}`, 1);
    if (e instanceof ViewFilterError) die(e.message);
    throw e;
  }
  process.exit(0);
}
if (!values.model) die(usage);

const views = values.view === "all" ? VIEW_IDS : values.view!.split(",").map((s) => s.trim().toUpperCase()) as ViewId[];
const bad = views.filter((v) => !VIEW_IDS.includes(v));
if (bad.length) { console.error(`View không hợp lệ: ${bad.join(", ")}. ${usage}`); process.exit(2); }

const model = readYaml(values.model!) as ArchitectureModel;
const profile = (values.profile ?? model?.metadata?.lifecycle ?? "draft") as LifecycleProfile;
if (!["draft", "review", "approved"].includes(profile)) { console.error(`Profile không hợp lệ: ${profile}`); process.exit(2); }
const baseline = loadBaseline(values.baseline);
const ctx = buildCtx(model, baseline.catalogue);

if (values.compare) {
  const to = readYaml(values.compare) as ArchitectureModel;
  const ver = (m: ArchitectureModel, f: string) => String((m?.metadata as Record<string, unknown> | undefined)?.version ?? m?.model_version ?? f);
  try {
    printComparison(compareViews(ctx, buildCtx(to, baseline.catalogue), {
      from_version: ver(model, values.model!), to_version: ver(to, values.compare!), views, flow: values.flow, filters,
    }));
  } catch (e) { if (e instanceof ViewFilterError) die(e.message); throw e; }
  process.exit(0);
}

if (values.check) {
  let errors = 0;
  for (const v of loadViewDir(values.check)) {
    const fs = checkView(ctx, v);
    for (const f of fs) {
      const sev = baseline.rules.get(f.rule_id)?.severity[profile] ?? "WARNING";
      if (sev === "ERROR") errors++;
      console.log(`  ${sev.padEnd(7)} ${f.rule_id.padEnd(9)} ${f.message}`);
    }
    if (!fs.length) console.log(`  OK      ${v.name}`);
  }
  console.log(errors ? `→ FAIL (${errors} ERROR)` : "→ PASS");
  process.exit(errors ? 1 : 0);
}

let gen: ReturnType<typeof generateViews> = [];
try { gen = generateViews(ctx, { views, flow: values.flow, filters }); } catch (e) { if (e instanceof ViewFilterError) die(e.message); throw e; }
if (values.flow && !gen.some((g) => g.view_id === "V05")) { console.error(`Không có Flow ${values.flow}`); process.exit(2); }

if (!values.out) {
  for (const g of gen) process.stdout.write(`%% ===== ${g.key}\n${g.content}\n`);
} else {
  mkdirSync(values.out, { recursive: true });
  for (const g of gen) {
    const a = toArtifact(model, g, { baseline, profile });
    writeFileSync(join(values.out, `${viewFileBase(g)}.mmd`), g.content);
    writeFileSync(join(values.out, `${viewFileBase(g)}.view.json`), JSON.stringify({ ...a, ...(g.scope ? { scope: g.scope } : {}) }, null, 2) + "\n");
    console.log(`  ${g.key.padEnd(10)} ${a.sync_status.padEnd(13)} ${a.element_refs.length} refs${a.warnings.length ? `, ${a.warnings.length} cảnh báo` : ""}`);
  }
  console.log(`Đã ghi ${gen.length} view vào ${values.out}`);
}
