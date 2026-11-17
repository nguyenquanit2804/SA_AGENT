import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { run, runAsync } from "../src/index.js";

const fixture = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const COMPLETE = fixture("fixtures/models/complete.yaml");
const NAPAS = fixture("workspaces/napas/model");

function archi(...argv: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = run(argv, { out: (s) => out.push(s), err: (s) => err.push(s) });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

describe("archi validate", () => {
  it("exits 0 on a passing model", () => {
    const r = archi("validate", COMPLETE);
    expect(r.code).toBe(0);
    expect(r.out).toContain("PASS");
  });

  it("exits 1 when a stricter profile turns warnings into errors", () => {
    expect(archi("validate", NAPAS).code).toBe(0);
    const r = archi("validate", NAPAS, "--profile", "review");
    expect(r.code).toBe(1);
    expect(r.out).toContain("ERROR   UC-002");
  });

  it("emits the ValidationResult as JSON", () => {
    const r = archi("validate", NAPAS, "--format", "json");
    const result = JSON.parse(r.out);
    expect(result.profile).toBe("draft");
    expect(result.findings[0]).toMatchObject({ id: "F-0001", rule_id: "UC-002", severity: "WARNING" });
  });

  it.each([
    [["validate"]],
    [["validate", COMPLETE, "--profile", "final"]],
    [["validate", COMPLETE, "--format", "xml"]],
    [["validate", COMPLETE, "--bogus"]],
    [["validate", "does-not-exist.yaml"]],
    [["frobnicate"]],
    [[]],
  ])("exits 2 on usage or load errors: %j", (argv) => {
    expect(archi(...argv).code).toBe(2);
  });
});

describe("archi schema", () => {
  it("writes a JSON Schema", () => {
    const out = join(mkdtempSync(join(tmpdir(), "archi-schema-")), "schema.json");
    expect(archi("schema", "--out", out).code).toBe(0);
    const schema = JSON.parse(readFileSync(out, "utf8"));
    expect(schema.properties.entities.properties).toHaveProperty("flow_steps");
  });
});

describe("archi rules", () => {
  it("accounts for every rule", () => {
    const r = archi("rules");
    expect(r.code).toBe(0);
    expect(r.out.split("\n")).toHaveLength(61);
    expect(r.out).not.toContain("MISSING");
  });
});

describe("archi view / doc / status", () => {
  it("prints one view as Mermaid", () => {
    const r = archi("view", COMPLETE, "--view", "V06");
    expect(r.code).toBe(0);
    expect(r.out.startsWith("erDiagram")).toBe(true);
  });

  it("prints a single flow's sequence diagram", () => {
    const r = archi("view", COMPLETE, "--view", "V05", "--flow", "FLOW-A");
    expect(r.code).toBe(0);
    expect(r.out.startsWith("sequenceDiagram")).toBe(true);
  });

  it.each([
    [["view", COMPLETE]],
    [["view", COMPLETE, "--view", "V09"]],
    [["view", COMPLETE, "--view", "V05", "--flow", "NOPE"]],
    [["doc", COMPLETE]],
    [["status", COMPLETE]],
  ])("exits 2 on bad usage %#", (argv) => {
    expect(archi(...argv).code).toBe(2);
  });

  it("writes deliverables, then reports them stale after the model changes", () => {
    const out = mkdtempSync(join(tmpdir(), "archi-doc-"));
    expect(archi("status", COMPLETE, "--out", out).code).toBe(2);
    const r = archi("doc", COMPLETE, "--out", out);
    expect(r.code).toBe(0);
    expect(readFileSync(join(out, "SAD.md"), "utf8")).toContain("# Tài liệu Kiến trúc Giải pháp (SAD)");
    expect(archi("status", COMPLETE, "--out", out).code).toBe(0);
    const s = archi("status", NAPAS, "--out", out);
    expect(s.code).toBe(1);
    expect(s.out).toContain("ĐÃ CŨ");
  });

  it("refuses to generate from a model with schema errors", () => {
    const dir = mkdtempSync(join(tmpdir(), "archi-bad-"));
    const bad = join(dir, "bad.yaml");
    writeFileSync(bad, readFileSync(COMPLETE, "utf8").replace("type: internal", "type: bogus"));
    const r = archi("doc", bad, "--out", join(dir, "out"));
    expect(r.code).toBe(1);
    expect(r.err).toContain("Model chưa đúng schema");
  });
});

describe("archi change", () => {
  const CS = fixture("fixtures/changesets/cancel-order.yaml");
  function copies() {
    const dir = mkdtempSync(join(tmpdir(), "archi-change-"));
    writeFileSync(join(dir, "model.yaml"), readFileSync(COMPLETE, "utf8"));
    writeFileSync(join(dir, "cs.yaml"), readFileSync(CS, "utf8"));
    return { dir, model: join(dir, "model.yaml"), cs: join(dir, "cs.yaml") };
  }

  it("validates without writing, as text or JSON", () => {
    const r = archi("change", "validate", COMPLETE, CS);
    expect(r.code).toBe(0);
    expect(r.out).toContain("KẾT QUẢ: áp dụng được.");
    const j = JSON.parse(archi("change", "validate", COMPLETE, CS, "--format", "json").out);
    expect(j.passed).toBe(true);
    expect(j.diffs).toHaveLength(4);
  });

  it("applies once, then refuses the applied change set", () => {
    const w = copies();
    const r = archi("change", "apply", w.model, w.cs);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Đã áp dụng; model mới @");
    expect(archi("validate", w.model, "--profile", "approved").code).toBe(0);
    expect(readFileSync(w.cs, "utf8")).toMatch(/^status: applied\r?$/m);
    expect(archi("change", "validate", w.model, w.cs).code).toBe(1);
    const again = archi("change", "apply", w.model, w.cs);
    expect(again.code).toBe(1);
    expect(again.out).toContain("CHG-STATUS");
    expect(again.out).toContain("Không ghi gì vào model.");
  });

  it("rejects bad usage with exit 2", () => {
    expect(archi("change", "merge", COMPLETE, CS).code).toBe(2);
    expect(archi("change", "validate", COMPLETE).code).toBe(2);
    expect(archi("change", "validate", COMPLETE, CS, "--profile", "final").code).toBe(2);
    expect(archi("change", "validate", COMPLETE, join(tmpdir(), "no-such-cs.yaml")).code).toBe(2);
  });

  it("prints the change-set JSON Schema", () => {
    const r = archi("schema", "--changeset");
    expect(r.code).toBe(0);
    expect(Object.keys(JSON.parse(r.out).properties)).toContain("base_version");
  });
});

describe("archi discover", () => {
  const SHOP = fixture("fixtures/sources/shop-api");

  it("writes a proposed change set that change apply accepts, then has nothing new to propose", () => {
    const dir = mkdtempSync(join(tmpdir(), "archi-discover-"));
    cpSync(NAPAS, join(dir, "model"), { recursive: true });
    const model = join(dir, "model");
    const out = join(dir, "cs.yaml");
    const r = archi("discover", model, SHOP, "--out", out, "--id", "CS-DISC-1");
    expect(r.code).toBe(0);
    expect(r.out).toContain("Đề xuất 5 thay đổi");
    expect(r.out).toContain("calls-host payments.shop-partner.test");
    expect(readFileSync(out, "utf8")).toContain("status: proposed");
    expect(archi("change", "apply", model, out).code).toBe(1);
    writeFileSync(join(dir, "governance.yaml"), "approvers: [sa.lead]\n");
    expect(archi("change", "approve", model, out, "--actor", "archi:discover", "--rationale", "x").code).toBe(1);
    expect(archi("change", "approve", model, out, "--actor", "sa.lead", "--rationale", "Đã đối chiếu với source").code).toBe(0);
    expect(archi("change", "apply", model, out, "--actor", "sa.lead").code).toBe(0);

    const again = archi("discover", model, SHOP, "--out", join(dir, "cs2.yaml"));
    expect(again.code).toBe(0);
    expect(again.out).toContain("Không có đề xuất mới");
    expect(existsSync(join(dir, "cs2.yaml"))).toBe(false);
  });

  it("proposes AI suggestions only when asked, grounded against the sources", async () => {
    const dir = mkdtempSync(join(tmpdir(), "archi-ai-cli-"));
    cpSync(NAPAS, join(dir, "model"), { recursive: true });
    const model = join(dir, "model");
    const cite = { file: "root#0:src/clients/payments.js", line: 3, quote: 'const PAYMENTS_URL = "https://payments.shop-partner.test/v1";' };
    const answer = {
      elements: [
        { type: "System", name: "Payments Partner", fields: { type: "external", category: "business", status: "active" }, assessment: "inference", confidence: 0.7, rationale: "Gọi URL đối tác.", evidence: [cite] },
        { type: "System", name: "Ledger", fields: { type: "external", category: "business", status: "active" }, assessment: "inference", confidence: 0.7, rationale: "x", evidence: [{ ...cite, quote: "không có trong file nguồn" }] },
      ],
      open_questions: ["Đối tác thanh toán là ai?"],
    };
    const replay = join(dir, "answer.json");
    writeFileSync(replay, JSON.stringify(answer));
    const out = join(dir, "cs.yaml");

    const r = await runAsync(["discover", model, SHOP, "--out", out, "--id", "CS-AI-1", "--ai-replay", replay], { out: () => {}, err: () => {} });
    expect(r).toBe(0);
    const text = readFileSync(out, "utf8");
    expect(text).toContain("created_by: ai:replay");
    expect(text).toContain("SYS-PAYMENTS-PARTNER");
    expect(text).not.toContain("Ledger");

    // An external command receives the request JSON on stdin and answers on stdout.
    const script = join(dir, "fake-llm.mjs");
    writeFileSync(script, `let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{const r=JSON.parse(s);if(!r.user.includes("payments.js"))process.exit(3);process.stdout.write(${JSON.stringify(JSON.stringify(answer))});});`);
    const lines: string[] = [];
    const c = await runAsync(["discover", model, SHOP, "--out", join(dir, "cs2.yaml"), "--ai-command", process.execPath, "--ai-arg", script], { out: (s) => lines.push(s), err: (s) => lines.push(s) });
    expect(c).toBe(0);
    expect(lines.join("\n")).toContain("Bỏ: elements[1]");
    expect(readFileSync(join(dir, "cs2.yaml"), "utf8")).toMatch(/created_by: ai:command-/);

    const bad = join(dir, "bad.mjs");
    writeFileSync(bad, `process.stdout.write("xin chào");`);
    expect(await runAsync(["discover", model, SHOP, "--out", join(dir, "cs3.yaml"), "--ai-command", process.execPath, "--ai-arg", bad], { out: () => {}, err: () => {} })).toBe(1);
    expect(existsSync(join(dir, "cs3.yaml"))).toBe(false);
    expect(await runAsync(["discover", model, SHOP, "--out", out, "--ai-replay", replay, "--ai-command", "x"], { out: () => {}, err: () => {} })).toBe(2);
    expect(await runAsync(["discover", model, SHOP, "--out", out, "--ai", "gemini"], { out: () => {}, err: () => {} })).toBe(2);

    // --ai openai against a local OpenAI-compatible endpoint; the key comes from an env var.
    const { createServer } = await import("node:http");
    let auth = "";
    const server = createServer((req, res) => {
      auth = String(req.headers.authorization ?? "");
      req.resume().on("end", () => {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(answer) } }] }));
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as { port: number }).port;
    process.env.ARCHI_TEST_KEY = "sk-test-cli";
    try {
      const h = await runAsync(
        ["discover", model, SHOP, "--out", join(dir, "cs4.yaml"), "--ai", "openai", "--ai-model", "m1", "--ai-base-url", `http://127.0.0.1:${port}/v1`, "--ai-key-env", "ARCHI_TEST_KEY"],
        { out: () => {}, err: () => {} },
      );
      expect(h).toBe(0);
      expect(auth).toBe("Bearer sk-test-cli");
      const cs4 = readFileSync(join(dir, "cs4.yaml"), "utf8");
      expect(cs4).toContain("created_by: ai:openai-m1");
      expect(cs4).not.toContain("sk-test-cli");
    } finally {
      delete process.env.ARCHI_TEST_KEY;
      server.close();
    }
  });

  it("exits 2 without --out or a source directory", () => {
    expect(archi("discover", NAPAS, SHOP).code).toBe(2);
    expect(archi("discover", NAPAS, "--out", "x.yaml").code).toBe(2);
  });
});

describe("archi change review / baseline / audit", () => {
  function ws() {
    const dir = mkdtempSync(join(tmpdir(), "archi-gov-"));
    cpSync(COMPLETE, join(dir, "model", "model.yaml"));
    const cs = readFileSync(fixture("fixtures/changesets/cancel-order.yaml"), "utf8")
      .replace(/^status: approved\r?$/m, "status: proposed")
      .replace(/^approved_by: .*\r?\n/m, "")
      .replace(/^reviewed_by: .*\r?\n/m, "")
      .replace(/^reviews:[\s\S]*?(?=^changes:)/m, "");
    writeFileSync(join(dir, "cs.yaml"), cs);
    writeFileSync(join(dir, "governance.yaml"), "approvers: [sa.lead]\n");
    return { dir, model: join(dir, "model"), cs: join(dir, "cs.yaml") };
  }

  it("submits, approves, applies, publishes and verifies, with an audit trail", () => {
    const w = ws();
    expect(archi("change", "apply", w.model, w.cs).code).toBe(1);
    expect(archi("change", "submit", w.model, w.cs, "--actor", "skill:req-analyze").code).toBe(0);
    expect(archi("change", "approve", w.model, w.cs, "--actor", "sa.other", "--rationale", "x").code).toBe(1);
    expect(archi("change", "approve", w.model, w.cs, "--actor", "sa.lead").code).toBe(1);
    expect(archi("change", "approve", w.model, w.cs, "--actor", "sa.lead", "--rationale", "OK").code).toBe(0);
    expect(archi("change", "apply", w.model, w.cs, "--actor", "sa.lead").code).toBe(0);

    expect(archi("baseline", "publish", w.model, "--actor", "ai:bot", "--rationale", "x").code).toBe(1);
    const pub = archi("baseline", "publish", w.model, "--actor", "sa.lead", "--rationale", "Baseline đầu tiên", "--changes", w.dir);
    expect(pub.code).toBe(0);
    expect(existsSync(join(w.dir, "baselines", "1.json"))).toBe(true);
    expect(archi("baseline", "publish", w.model, "--actor", "sa.lead", "--rationale", "lại").code).toBe(1);
    expect(archi("baseline", "list", w.model).out).toContain("CS-0001");
    expect(archi("baseline", "verify", w.model).code).toBe(0);

    const a = archi("audit", w.model);
    expect(a.code).toBe(0);
    for (const act of ["changeset.submit", "changeset.approve", "changeset.apply", "baseline.publish"]) expect(a.out).toContain(act);

    const file = join(w.dir, "baselines", "1.json");
    writeFileSync(file, readFileSync(file, "utf8").replace("Cancel order", "Cancel orders"));
    expect(archi("baseline", "verify", w.model).code).toBe(1);
  });

  it("records per-change verdicts; clarify blocks approval until answered", () => {
    const w = ws();
    expect(archi("change", "item", w.model, w.cs, "CHG-1", "--verdict", "accept", "--actor", "ai:bot").code).toBe(1);
    expect(archi("change", "item", w.model, w.cs, "CHG-1", "--verdict", "maybe", "--actor", "sa.lead").code).toBe(2);
    expect(archi("change", "item", w.model, w.cs, "CHG-1", "--verdict", "clarify", "--actor", "sa.lead").code).toBe(1);
    expect(archi("change", "item", w.model, w.cs, "CHG-1", "--verdict", "clarify", "--actor", "sa.lead", "--rationale", "Nguồn nào?").code).toBe(0);
    expect(archi("change", "items", w.model, w.cs).out).toContain("CHG-1      clarify");
    expect(archi("change", "approve", w.model, w.cs, "--actor", "sa.lead", "--rationale", "OK").code).toBe(1);
    expect(archi("change", "item", w.model, w.cs, "CHG-1", "--verdict", "accept", "--actor", "sa.lead").code).toBe(0);
    expect(archi("change", "approve", w.model, w.cs, "--actor", "sa.lead", "--rationale", "OK").code).toBe(0);
    expect(archi("change", "apply", w.model, w.cs, "--actor", "sa.lead").code).toBe(0);
    const a = archi("audit", w.model).out;
    expect(a).toContain("changeset.item.clarify");
    expect(a).toContain("changeset.item.accept");
  });
});

describe("archi decision", () => {
  it("proposes, accepts, lists and puts accepted decisions into the SAD and baseline", () => {
    const dir = mkdtempSync(join(tmpdir(), "archi-adr-"));
    cpSync(COMPLETE, join(dir, "model", "model.yaml"));
    writeFileSync(join(dir, "governance.yaml"), "approvers: [sa.lead]\n");
    const draft = join(dir, "draft.yaml");
    writeFileSync(
      draft,
      ["title: Dùng REST cho Orders API", "context: Cần giao diện đồng bộ.", "decision: Expose Orders API qua REST.", "rationale: [Đội đã quen REST.]", "affected_elements: [SVC-A]", ""].join("\n"),
    );
    const model = join(dir, "model");

    expect(archi("decision", "new", model, "--file", draft).code).toBe(2);
    const created = archi("decision", "new", model, "--file", draft, "--actor", "skill:design-options");
    expect(created.code).toBe(0);
    expect(created.out).toContain("ADR-001");
    expect(archi("decision", "accept", model, "ADR-001", "--actor", "ai:bot", "--rationale", "x").code).toBe(1);
    expect(archi("decision", "accept", model, "ADR-001", "--actor", "sa.lead").code).toBe(1);
    expect(archi("decision", "accept", model, "ADR-001", "--actor", "sa.lead", "--rationale", "Đã thống nhất").code).toBe(0);
    expect(archi("decision", "list", model).out).toMatch(/ADR-001\s+accepted/);
    expect(archi("decision", "check", model).code).toBe(0);

    const out = join(dir, "docs");
    expect(archi("doc", model, "--out", out).code).toBe(0);
    expect(readFileSync(join(out, "SAD.md"), "utf8")).toContain("ADR-001 — Dùng REST cho Orders API");
    expect(existsSync(join(out, "ADR.md"))).toBe(true);
    expect(archi("status", model, "--out", out).code).toBe(0);

    expect(archi("baseline", "publish", model, "--actor", "sa.lead", "--rationale", "v1").code).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, "baselines", "1.json"), "utf8")).record.decision_ids).toEqual(["ADR-001"]);

    const file = join(dir, "decisions", "ADR-001.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("qua REST.", "qua GraphQL."));
    expect(archi("decision", "check", model).code).toBe(1);
    expect(archi("status", model, "--out", out).code).toBe(1);
    expect(archi("decision", "bogus", model).code).toBe(2);
  });
});

describe("archi access / token", () => {
  it("shows roles and permissions from governance.yaml members", () => {
    const dir = mkdtempSync(join(tmpdir(), "archi-access-"));
    cpSync(COMPLETE, join(dir, "model", "model.yaml"));
    const model = join(dir, "model");
    expect(archi("access", model).out).toContain("Chưa có governance.yaml");
    writeFileSync(
      join(dir, "governance.yaml"),
      ["members:", "  - { id: an.sa, roles: [architect] }", "  - { id: binh.approver, roles: [approver] }", ""].join("\n"),
    );
    const json = JSON.parse(archi("access", model, "--actor", "an.sa", "--format", "json").out);
    expect(json.rbac).toBe(true);
    expect(json.approvers).toEqual(["binh.approver"]);
    expect(json.me.permissions).toContain("change.propose");
    expect(json.me.permissions).not.toContain("baseline.publish");
    expect(JSON.parse(archi("access", model, "--actor", "lạ", "--format", "json").out).me.permissions).toEqual([]);
  });

  it("issues a token and prints only its hash for the tokens file", () => {
    const r = archi("token", "new", "an.sa");
    expect(r.code).toBe(0);
    const token = /: (\S+)$/m.exec(r.out.split("\n")[0]!)![1]!;
    const line = r.out.split("\n")[1]!.split(": ")[1]!;
    expect(line).toMatch(/^an\.sa [0-9a-f]{64}$/);
    expect(line).not.toContain(token);
    expect(archi("token", "new", "bad actor").code).toBe(2);
  });
});

describe("archi diff", () => {
  it("compares with another model and with a published baseline", () => {
    const dir = mkdtempSync(join(tmpdir(), "archi-diff-"));
    const other = join(dir, "other.yaml");
    writeFileSync(other, readFileSync(COMPLETE, "utf8").replace("name: Place order }", "name: Đặt hàng }"));
    expect(archi("diff", COMPLETE, "--with", COMPLETE).code).toBe(0);
    const r = archi("diff", other, "--with", COMPLETE, "--format", "json");
    expect(r.code).toBe(1);
    const d = JSON.parse(r.out);
    expect(d.counts.changed).toBe(1);
    expect(d.elements[0]).toMatchObject({ key: "CAP-A", status: "changed", fields: [{ field: "name", before: "Place order", after: "Đặt hàng" }] });
    expect(archi("diff", other, "--with", COMPLETE).out).toContain("| Sửa | ServiceCapability | CAP-A |");

    cpSync(COMPLETE, join(dir, "ws", "model", "model.yaml"));
    const model = join(dir, "ws", "model");
    expect(archi("diff", model).code).toBe(2);
    writeFileSync(join(dir, "ws", "governance.yaml"), "approvers: [sa.lead]\n");
    expect(archi("baseline", "publish", model, "--actor", "sa.lead", "--rationale", "v1").code).toBe(0);
    expect(archi("diff", model).code).toBe(0);
    cpSync(other, join(model, "model.yaml"));
    const b = archi("diff", model, "--baseline", "1");
    expect(b.code).toBe(1);
    expect(b.out).toContain("baseline v1 → hiện tại");
    expect(archi("diff", model, "--baseline", "9").code).toBe(2);
  });
});

describe("archi project", () => {
  it("creates, shows and updates project.yaml beside the model", () => {
    const dir = mkdtempSync(join(tmpdir(), "archi-prj-"));
    cpSync(COMPLETE, join(dir, "ws", "model", "model.yaml"));
    const model = join(dir, "ws", "model");
    writeFileSync(join(dir, "ws", "governance.yaml"), "approvers: [sa.lead]\n");
    const draft = join(dir, "draft.yaml");
    writeFileSync(draft, "id: fixture-complete\nname: Order platform\nowner: sa.lead\nscope:\n  systems: [SYS-A]\n");

    expect(archi("project", "show", model).out).toContain("Chưa có project.yaml");
    expect(archi("project", "init", model, "--file", draft).code).toBe(2);
    expect(archi("project", "init", model, "--file", draft, "--actor", "sa.lead").code).toBe(0);
    const shown = archi("project", "show", model, "--format", "json");
    expect(shown.code).toBe(0);
    expect(JSON.parse(shown.out).project).toMatchObject({ id: "fixture-complete", status: "active", scope: { systems: ["SYS-A"] } });

    expect(archi("project", "set", model, "--actor", "sa.lead", "--status", "done").code).toBe(2);
    const set = archi("project", "set", model, "--actor", "sa.lead", "--status", "on-hold", "--rationale", "Chờ NAPAS");
    expect(set.code).toBe(0);
    expect(set.out).toContain("status");
    expect(archi("project", "show", model).out).toContain("trạng thái on-hold");
    expect(readFileSync(join(dir, "ws", "audit.jsonl"), "utf8")).toContain("project.update");
  });
});
