import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ModelLoadError, loadModel, validateModel } from "@sa-agent/engine";

const NAPAS = fileURLToPath(new URL("../../../workspaces/napas/model", import.meta.url));
const COMPLETE = fileURLToPath(new URL("../../../fixtures/models/complete.yaml", import.meta.url));

function workspace(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "archi-load-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

const ROOT = 'model_version: "0.2"\nmetadata: { id: m, name: M, lifecycle: draft }\n';

describe("loadModel", () => {
  it("reads a single YAML file", () => {
    expect(validateModel(loadModel(COMPLETE)).passed).toBe(true);
  });

  it("assembles the directory layout and fills empty collections", () => {
    const model = loadModel(NAPAS) as { entities: Record<string, unknown[]>; relationships: unknown[] };
    expect(model.entities.systems).toHaveLength(4);
    expect(model.entities.services).toEqual([]);
    expect(model.relationships).toHaveLength(1);
  });

  it("validates the NAPAS seed under draft with only the expected warning", () => {
    const result = validateModel(loadModel(NAPAS));
    expect(result.passed).toBe(true);
    expect(result.findings.map((f) => `${f.severity} ${f.rule_id}`)).toEqual(["WARNING UC-002"]);
  });

  it("reads JSON files", () => {
    const dir = workspace({ "m.json": JSON.stringify({ model_version: "0.2", metadata: { id: "m", name: "M", lifecycle: "draft" } }) });
    expect(validateModel(loadModel(join(dir, "m.json"))).passed).toBe(true);
  });

  it.each([
    ["a missing path", {}, "nope.yaml", /not found/],
    ["a directory without model.yaml", { "entities/systems.yaml": "[]" }, ".", /missing model\.yaml/],
    ["an unknown collection file", { "model.yaml": ROOT, "entities/widgets.yaml": "[]" }, ".", /unknown entity collection "widgets"/],
    [
      "a collection defined twice",
      { "model.yaml": ROOT + "entities:\n  systems: []\n", "entities/systems.yaml": "[]" },
      ".",
      /defined in both/,
    ],
    ["relationships defined twice", { "model.yaml": ROOT + "relationships: []\n", "relationships.yaml": "[]" }, ".", /defined in both/],
    ["malformed YAML", { "bad.yaml": "a: [1,\n" }, "bad.yaml", /bad\.yaml/],
    ["a non-mapping document", { "list.yaml": "- 1\n" }, "list.yaml", /expected a mapping/],
  ])("rejects %s", (_label, files, target, message) => {
    const dir = workspace(files as Record<string, string>);
    expect(() => loadModel(join(dir, target))).toThrow(ModelLoadError);
    expect(() => loadModel(join(dir, target))).toThrow(message);
  });
});
