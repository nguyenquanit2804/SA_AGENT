// Deterministic Spring/JPA reader on the synthetic spring-shop fixture: JPA entities become
// DataEntities with pk/fk, @RestController classes become Interfaces, @FeignClient becomes an
// observation only, and the change set passes checkChangeSet at draft.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLLECTION_KEYS, checkChangeSet, parseJavaSource, proposeChangeSet, scanSources } from "@sa-agent/engine";

const ROOT = fileURLToPath(new URL("../../../fixtures/sources/spring-shop", import.meta.url));
const NOW = "2026-11-15T00:00:00Z";
const MODEL = { model_version: "0.2", metadata: { id: "shop", name: "Shop", lifecycle: "draft" }, entities: Object.fromEntries(COLLECTION_KEYS.map((k) => [k, []])), relationships: [] };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any;

describe("parseJavaSource", () => {
  it("ignores mappings inside comments and reads RequestMapping method", () => {
    const src = `@RestController\n@RequestMapping("/a")\nclass AController {\n  // @DeleteMapping("/x")\n  /* @GetMapping("/y") */\n  @RequestMapping(value = "/z", method = RequestMethod.PUT)\n  Object z() { return null; }\n}\n`;
    const f = parseJavaSource(src);
    expect(f.controller!.endpoints.map((e) => `${e.method} ${e.path}`)).toEqual(["PUT /a/z"]);
  });

  it("skips static, transient and collection fields of an entity", () => {
    const src = `@Entity\nclass X {\n  @Id private Long id;\n  @Transient private String t;\n  @OneToMany(mappedBy = "x") private java.util.List<Y> ys;\n  private static final long S = 1L;\n  private String name;\n}\n`;
    const f = parseJavaSource(src);
    expect(f.entity!.table).toBe("X");
    expect(f.entity!.fields.map((x) => `${x.column}${x.pk ? "*" : ""}`)).toEqual(["id*", "name"]);
  });
});

describe("proposeChangeSet on Spring sources", () => {
  const r = proposeChangeSet(MODEL, [scanSources(ROOT)], { now: NOW, changeSetId: "CS-SPRING-1" });
  const cs = r.changeSet!;
  const after = (id: string) => cs.changes.find((c) => c.target.id === id)?.after as M;

  it("proposes applications, controller interfaces, JPA tables and the join column", () => {
    expect(after("APP-ORDER-SERVICE")).toMatchObject({ name: "order-service", type: "backend" });
    expect(after("APP-INVENTORY-SERVICE")).toMatchObject({ name: "inventory-service" });
    expect(after("IF-ORDER-API-ORDER-SERVICE")).toMatchObject({
      type: "rest",
      description: "3 endpoint: GET /api/v1/orders/{id}, POST /api/v1/orders, PUT /api/v1/orders/{id}/cancel.",
    });
    expect(after("IF-STOCK-API-INVENTORY-SERVICE").description).toContain("POST /api/v1/stock/reserve");
    expect(after("DE-ORDERS").attributes).toEqual([{ name: "id", role: "pk" }, { name: "customer_ref" }, { name: "status" }]);
    expect(after("DE-ORDER-LINES").attributes).toEqual([{ name: "id", role: "pk" }, { name: "order_id", role: "fk" }, { name: "sku" }, { name: "quantity" }]);
    expect(after("DE-STOCKITEM").attributes[0]).toEqual({ name: "sku", role: "pk" });
    expect(after("REL-ORDER-LINES-ORDERS")).toMatchObject({
      type: "relates-to",
      source: { id: "DE-ORDER-LINES" },
      target: { id: "DE-ORDERS" },
      attributes: { cardinality: "N:1" },
    });
  });

  it("records Feign calls as an observation, not a model change", () => {
    const calls = cs.evidence!.assertions.filter((a) => a.predicate === "calls-service");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.proposed_value).toMatchObject({ from: "order-service", name: "INVENTORY-SERVICE" });
    expect(cs.changes.some((c) => (c.after as M)?.type === "calls")).toBe(false);
  });

  it("passes checkChangeSet at draft", () => {
    const report = checkChangeSet(MODEL, cs, { profile: "draft" });
    expect(report.findings.filter((f) => f.severity === "ERROR")).toEqual([]);
    expect(report.passed).toBe(true);
  });
});
