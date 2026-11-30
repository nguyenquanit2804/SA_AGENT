import { readFileSync } from "node:fs";
import Ajv2020Mod from "ajv/dist/2020.js";
import type { ErrorObject } from "ajv";

// ajv là CJS; dưới NodeNext default import là module, class nằm ở .default.
const Ajv2020 = ((Ajv2020Mod as unknown as { default?: unknown }).default ?? Ajv2020Mod) as typeof Ajv2020Mod.default;
import { SCHEMA_PATH } from "./load.ts";
import type { RawFinding } from "./types.ts";

let compiled: ReturnType<InstanceType<typeof Ajv2020>["compile"]> | undefined;

function validator() {
  if (!compiled) {
    const schema = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    compiled = ajv.compile(schema);
  }
  return compiled;
}

export function schemaVersion(): string {
  const schema = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));
  return String(schema.$id ?? "unknown");
}

// Ánh xạ lỗi ajv sang rule ID:
// - thiếu id/name hoặc id rỗng → MOD-ID-002
// - enum/const sai, riêng DataAttribute.role → DATA-001
// - enum/const sai khác → MOD-SCH-002
// - còn lại → MOD-SCH-001
function ruleFor(e: ErrorObject): string {
  if (e.keyword === "required") {
    const p = (e.params as { missingProperty?: string }).missingProperty;
    if ((p === "id" || p === "name") && e.instancePath.startsWith("/entities/")) return "MOD-ID-002";
  }
  if (e.keyword === "minLength" && /\/id$/.test(e.instancePath)) return "MOD-ID-002";
  if (e.keyword === "enum" || e.keyword === "const") {
    if (/\/attributes\/\d+\/role$/.test(e.instancePath)) return "DATA-001";
    return "MOD-SCH-002";
  }
  return "MOD-SCH-001";
}

// Lỗi ajv thô (dùng cho import: liệt kê field không hỗ trợ theo JSON path).
export function schemaErrors(model: unknown): ErrorObject[] {
  const validate = validator();
  return validate(model) ? [] : [...(validate.errors ?? [])];
}

export function checkSchema(model: unknown): RawFinding[] {
  const validate = validator();
  if (validate(model)) return [];
  const seen = new Set<string>();
  const out: RawFinding[] = [];
  for (const e of validate.errors ?? []) {
    // oneOf/anyOf sinh lỗi trùng ở node cha; bỏ để report gọn.
    if (e.keyword === "oneOf" || e.keyword === "anyOf" || e.keyword === "if") continue;
    const rule_id = ruleFor(e);
    const where = e.instancePath || "/";
    const extra = e.keyword === "additionalProperties"
      ? ` (${(e.params as { additionalProperty: string }).additionalProperty})`
      : e.keyword === "enum" ? ` (cho phép: ${(e.params as { allowedValues: unknown[] }).allowedValues.join(", ")})` : "";
    const message = `Schema: ${where} ${e.message ?? e.keyword}${extra}`;
    const key = `${rule_id}|${message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ rule_id, message, affected_refs: refFromPath(model, e.instancePath) });
  }
  return out;
}

const COLLECTION_TYPE: Record<string, string> = {
  systems: "System", applications: "Application", application_components: "ApplicationComponent",
  services: "Service", service_capabilities: "ServiceCapability", interfaces: "Interface", events: "Event",
  data_entities: "DataEntity", data_stores: "DataStore", actors: "Actor", use_cases: "UseCase",
  flows: "Flow", flow_steps: "FlowStep",
};

// Lấy EntityRef / RelationshipRef từ instancePath nếu phần tử có id.
function refFromPath(model: unknown, path: string): RawFinding["affected_refs"] {
  const parts = path.split("/").filter(Boolean);
  const m = model as Record<string, any>;
  if (parts[0] === "entities" && parts.length >= 3) {
    const item = m?.entities?.[parts[1]]?.[Number(parts[2])];
    const type = COLLECTION_TYPE[parts[1]];
    if (item?.id && type) return [{ type: type as any, id: String(item.id) }];
  }
  if (parts[0] === "relationships" && parts.length >= 2) {
    const item = m?.relationships?.[Number(parts[1])];
    if (item?.id) return [{ id: String(item.id) }];
  }
  return [];
}
