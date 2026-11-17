// NFR check: `archi validate` P95 ≤ 5 s on 5k entities / 20k relationships.
// Generates a synthetic, mostly valid model, writes it as YAML, then times
// load + validate over several runs. Run after `pnpm build`.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { stringify } from "yaml";
import { loadCatalog, loadModel, validateModel } from "../packages/engine/dist/index.js";

const SYSTEMS = 120;
const RUNS = Number(process.env.PERF_RUNS ?? 10);
const BUDGET_MS = 5000;

function generate() {
  const e = { systems: [], applications: [], application_components: [], services: [], service_capabilities: [], interfaces: [], data_entities: [], data_stores: [] };
  const rels = [];
  const ref = (type, id) => ({ type, id });
  const rel = (type, source, target, attributes) => rels.push({ id: `REL-${rels.length + 1}`, type, source, target, ...(attributes ? { attributes } : {}) });

  for (let s = 0; s < SYSTEMS; s++) {
    const sys = `SYS-${s}`, app = `APP-${s}`, ds = `DS-${s}`;
    e.systems.push({ id: sys, name: `System ${s}`, type: "internal", category: "business", status: "active" });
    e.applications.push({ id: app, name: `App ${s}`, type: "web", status: "active" });
    e.data_stores.push({ id: ds, name: `Store ${s}`, type: "relational" });
    rel("contains", ref("System", sys), ref("Application", app));
    rel("contains", ref("System", sys), ref("DataStore", ds));

    const cmps = [0, 1, 2, 3].map((c) => `CMP-${s}-${c}`);
    const svcs = Array.from({ length: 10 }, (_, v) => `SVC-${s}-${v}`);
    cmps.forEach((id, c) => {
      e.application_components.push({ id, name: id, type: "module" });
      rel("contains", ref("Application", app), ref("ApplicationComponent", id));
      if (c > 0) rel("depends-on", ref("ApplicationComponent", cmps[c - 1]), ref("ApplicationComponent", id));
      for (const svc of svcs) rel("uses", ref("ApplicationComponent", id), ref("Service", svc));
    });
    svcs.forEach((id, v) => {
      const cap = `CAP-${s}-${v}`, itf = `IF-${s}-${v}`;
      e.services.push({ id, name: id, status: "active" });
      e.service_capabilities.push({ id: cap, name: cap });
      e.interfaces.push({ id: itf, name: itf, type: "rest" });
      rel("contains", ref("System", sys), ref("Service", id));
      rel("provides", ref("Service", id), ref("ServiceCapability", cap));
      rel("exposed-by", ref("ServiceCapability", cap), ref("Interface", itf));
      rel("accesses", ref("Service", id), ref("DataStore", ds), { access_mode: "read" });
      for (let k = 1; k <= 7; k++) {
        rel("calls", ref("Service", id), ref("Service", svcs[(v + k) % 10]), { interaction_pattern: "sync", protocol: "HTTPS" });
      }
      if (v < 5) {
        const de = `DE-${s}-${v}`;
        e.data_entities.push({ id: de, name: de, attributes: [{ name: "id", role: "pk" }] });
        rel("owns", ref("Service", id), ref("DataEntity", de));
        rel("stored-in", ref("DataEntity", de), ref("DataStore", ds));
      }
    });
  }
  return {
    model_version: "0.2",
    metadata: { id: "perf", name: "Synthetic perf model", lifecycle: "review" },
    entities: e,
    relationships: rels,
  };
}

const model = generate();
const entityCount = Object.values(model.entities).reduce((n, list) => n + list.length, 0);
const file = join(mkdtempSync(join(tmpdir(), "archi-perf-")), "model.yaml");
writeFileSync(file, stringify(model));

const catalog = loadCatalog();
const times = [];
let last;
for (let i = 0; i < RUNS; i++) {
  const t0 = performance.now();
  last = validateModel(loadModel(file), { catalog });
  times.push(performance.now() - t0);
}
times.sort((a, b) => a - b);
const p95 = times[Math.min(times.length - 1, Math.ceil(times.length * 0.95) - 1)];
const fmt = (ms) => `${ms.toFixed(0)} ms`;

console.log(`entities=${entityCount} relationships=${model.relationships.length} runs=${RUNS}`);
console.log(`load+validate: min ${fmt(times[0])}  median ${fmt(times[Math.floor(times.length / 2)])}  p95 ${fmt(p95)}  (budget ${fmt(BUDGET_MS)})`);
console.log(`result: passed=${last.passed} errors=${last.counts.ERROR} warnings=${last.counts.WARNING} info=${last.counts.INFO}`);

if (entityCount < 5000 || model.relationships.length < 20000) {
  console.error("Generated model is smaller than the NFR size");
  process.exitCode = 1;
} else if (p95 > BUDGET_MS) {
  console.error(`P95 ${fmt(p95)} exceeds the ${fmt(BUDGET_MS)} budget`);
  process.exitCode = 1;
}
