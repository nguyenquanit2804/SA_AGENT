# AGENTS.md

Context cho Codex khi làm việc trong repo này. Phần "Trạng thái và quyết định" được tổng hợp từ session trước "Solution Architect tool cho ngân hàng" (máy khác, 2026-10-27) và trang concept https://claude.ai/artifact/HhgxsSJngemEfdNzYaftDc.

## Repo này là gì

Bộ tài liệu đặc tả (chưa có code) cho **Architecture Operating Platform**: nền tảng AI-native giúp Solution Architect (SA) ngân hàng khám phá kiến trúc hiện trạng, thiết kế kiến trúc đích, kiểm tra conformance và quản trị thay đổi.

- `architecture_ai/` — bản tiếng Anh, bản chính.
  - `baseline/` — PRODUCT, SCOPE, ARCHITECTURE, MODEL-SPECIFICATION, `relationships.yaml`, `validation-rules.yaml`, VIEW-SPECIFICATIONS, GOVERNANCE, DECISION-LOG (10 ADR), NFR, SECURITY-AND-DATA-GOVERNANCE, TEST-STRATEGY, ...
  - `urds/` — URD theo release: `r1/` (URD-01…07), `R2 — …/` (URD-08…12), `R3 — …/` (URD-13…16).
- `architecture_ai_vi/` — bản tiếng Việt; `THUAT-NGU.md` là từ điển thuật ngữ.

**Pilot:** Mobile Banking — NAPAS Interbank Transfer (Mobile Banking, ePayment, Core Banking, NAPAS).

## Nguyên tắc cốt lõi (từ baseline)

- **Model là nguồn sự thật.** Sơ đồ và tài liệu là view sinh ra từ model; khi model đổi, deliverable bị đánh dấu đã cũ.
- **AI đề xuất, engine tất định kiểm tra, người có thẩm quyền duyệt.** AI chỉ tạo `ProposedModelChange` (có `assertion_ids`, `evidence_ids`); thay đổi đi qua ChangeSet → validation → approval → baseline bất biến.
- **Mọi khẳng định có bằng chứng:** SourceArtifact → EvidenceFragment → DiscoveryAssertion (fact / inference / assumption / unknown). Không bịa tương tác/API cho pilot NAPAS — chưa có bằng chứng thì ghi là unknown hoặc inferred.
- 13 loại entity, 23 loại quan hệ (R01–R23), 6 view (V01–V06: Application, Integration, Capability, Deployment, Sequence, ERD). Validation có 3 profile: draft / review / approved.
- R1 không bắt buộc có DB trung tâm hay web UI; phải Git-friendly và dùng được với các coding agent phổ biến.

## Trạng thái và quyết định

Mục tiêu người dùng: **giúp SA thiết kế nhanh và ra tài liệu (SAD, sơ đồ, ERD, ADR, RTM) trước khi giao cho dev.** Phần này nằm chủ yếu ở R2 (URD-08…12) và cần nền R1.

Đã so sánh 4 concept triển khai:

| | Concept | Ghi chú |
|---|---|---|
| A | Architecture-as-Code: repo Git + CLI `archi` + AI skills | Khớp nhất với R1, MVP ~6–8 tuần |
| B | SA Design Studio (web app) | ~4–6 tháng, cần DB trung tâm |
| C | Multi-agent pipeline có cổng tất định | Tăng tốc nhiều nhất, rủi ro bịa cao nhất |
| **D** | **Hybrid theo giai đoạn — khuyến nghị** | Lõi A → thêm agent của C → sau cùng web review của B; engine viết một lần, dùng chung |

**Kế hoạch 8 tuần (lát cắt dọc NAPAS, BRD → SAD):**

1. Tuần 1–2 — Lõi model: JSON Schema từ MODEL-SPECIFICATION + `relationships.yaml`; validator chạy `validation-rules.yaml` (MOD-ID, MOD-REF, MOD-REL, REL-OWN); nhập tay baseline NAPAS.
2. Tuần 3–4 — View và tài liệu: Mermaid cho V01, V02, V05, V06; template SAD v0 (Markdown → DOCX qua Pandoc); RTM và đánh dấu deliverable đã cũ.
3. Tuần 5–6 — Skill AI R2: `req-analyze` (URD-08), `design-options` (URD-10), `data-model` (URD-11); đầu ra luôn là ProposedModelChange, áp dụng bằng `archi change apply` sau validate.
4. Tuần 7–8 — `assess` (URD-12) và pilot với 1 change request NAPAS thật, đo trước/sau.

**Tech stack đề xuất:** TypeScript (MODEL-SPECIFICATION đã dùng type TS), Zod/JSON Schema, YAML; một thư viện engine dùng chung cho CLI `archi` và MCP server; Mermaid + mermaid-cli; Pandoc; GitLab/GitHub với protected branch, CODEOWNERS, signed tag cho baseline, CI chạy `archi validate --profile review`. Giữ engine là thư viện độc lập, không để logic rò vào skill hay UI.

Thời gian, điểm số và chỉ số mục tiêu ở trên là ước lượng để thảo luận, chưa đo trên dự án thật.

**Phase 0–1 (branch `feat/model-engine`, 2026-10-28):** monorepo pnpm + TypeScript.
- `packages/engine`: Zod schema (13 entity) → `schema/architecture.schema.json`; nạp catalogue từ `architecture_ai/baseline/*.yaml`; validator 2 tầng (schema → rule ngữ nghĩa), finding tất định. `RULE_COVERAGE` ghi trạng thái của cả 61 rule (implemented / covered-by / not-applicable).
- `packages/cli`: `archi validate <path> [--profile] [--format text|json]`, `archi schema`, `archi rules`. Exit 0/1/2.
- `fixtures/models/complete.yaml`: model tổng hợp sạch ở profile approved; test đột biến mỗi rule × 3 profile.
- `workspaces/napas/model`: seed NAPAS chỉ có 4 System + actor + use case; còn lại là unknown (xem README ở đó).
- Lệnh: `pnpm build`, `pnpm test`, `pnpm perf` (5k entity / 20k quan hệ, P95 ≤ 5 s), `pnpm archi ...`.

**Phase 2 (cùng branch, 2026-10-28):** view và tài liệu, đầu ra tiếng Việt.
- `packages/engine/src/views`: chiếu tất định V01, V02, V05 (mỗi flow một sequence), V06 sang Mermaid. Thiếu bằng chứng thì vẽ "chưa rõ", không bịa.
- `packages/engine/src/docs`: SAD từ template `packages/engine/templates/sad.vi.md` (thay bằng `--template`), RTM, manifest `.archi-manifest.json` lưu hash từng phần tử để đánh dấu tài liệu đã cũ theo đúng phần bị đổi.
- CLI: `archi view <model> --view V01|V02|V05|V06 [--flow <id>]`, `archi doc <model> --out <dir> [--template]`, `archi status <model> --out <dir>` (exit 0 khớp / 1 đã cũ / 2 chưa sinh).
- Chưa có Pandoc và mermaid-cli trên máy dev nên mới ra Markdown + Mermaid, chưa ra DOCX/PNG.
- Input dự kiến của tầng discovery sau này: source code các dự án + URD (tùy chọn) → evidence → ProposedModelChange.

**Phase 3a (cùng branch, 2026-10-28):** ChangeSet + evidence.
- `packages/engine/src/change/schema.ts`: Zod cho SourceArtifact, EvidenceFragment, DiscoveryAssertion, ArchitectureChange (`before`/`after` toàn phần tử), ChangeSet (kèm bundle evidence mới).
- `checkChangeSet` chạy thử thuần (không đọc/ghi file): rule CHG-SCHEMA, -PROJECT, -STATUS, -APPROVAL (model approved cần change set approved + approved_by), -BASE (cảnh báo), -EVIDENCE, -DUP, -NO-EVIDENCE, -ASSERTION (inference/assumption là cảnh báo; rejected hoặc toàn unknown là lỗi), -SHAPE, -TARGET, -CONFLICT (so `before` với model hiện tại); validate trước/sau, finding mới phát sinh/được gỡ, tài liệu sẽ đổi.
- `applyChangeSet`: chỉ ghi khi report qua; chèn/sửa/xoá đúng bản ghi trong YAML (`change/yaml-edit.ts`), các dòng khác giữ nguyên từng byte; đọc lại model phải khớp kết quả chạy thử, lỗi thì khôi phục mọi file. Evidence mới ghi vào `<thư mục model>/evidence/{artifacts,fragments,assertions}.yaml`, không ghi đè; change set được đánh `status: applied` + `applied_version`.
- CLI: `archi change validate|apply <model> <changeset> [--profile] [--evidence <dir>] [--format text|json]`, `archi schema --changeset`.
- Fixture tổng hợp: `fixtures/changesets/cancel-order.yaml` + `fixtures/sources/orders-openapi.yaml` (không dùng NAPAS).

**Phase 3b (cùng branch, 2026-11-02):** `archi discover` tất định, không LLM (port logic bước 0 của prototype SA Workbench trong `UI-context.zip`).
- `packages/engine/src/discover/scan.ts`: duyệt cây nguồn theo thứ tự cố định, bỏ `node_modules/`, `.git/`, `dist/`… và file nhị phân / >2MB, phân loại doc/api/code/infra/db/model/config/test/secret. File `.env`, khoá, hoặc nội dung khớp `SECRET_RE` bị chặn: không giữ nội dung, không băm, không vào evidence.
- `discover/propose.ts` (thuần): manifest → Application (tên là fact, type theo framework là inference, status `active` là assumption cần làm rõ); OpenAPI/AsyncAPI/proto → Interface; SQL `CREATE TABLE` → DataEntity (pk/fk) + `relates-to` N:1 cho khoá ngoại. Workload k8s và URL host ngoài chỉ ghi assertion (`deployed-as`, `calls-host`), không đổi model. Không tự gán quan hệ sở hữu (System, ServiceCapability, Service); validator báo cảnh báo để SA quyết.
- Id evidence lấy theo hash nội dung; phần tử trùng tên, quan hệ trùng nguồn/đích, hoặc evidence đã có trong kho thì không đề xuất lại. Không có gì mới thì không ghi file.
- CLI: `archi discover <model> <source-dir>... --out <changeset.yaml> [--id] [--profile draft] [--evidence <dir>] [--format text|json]`. Chạy luôn `checkChangeSet`; exit 0 qua / 1 change set lỗi / 2 sai cú pháp.
- Fixture tổng hợp: `fixtures/sources/shop-api` (host `*.shop-partner.test`). Test tạo `node_modules`, `.env`, file mật khẩu giả trong thư mục tạm.
- Chưa làm: tài liệu (BRD/URD) chỉ được liệt kê cho `req-analyze`; Dockerfile, Prisma, DDL dialect khác chưa phân tích. Assertion quan sát chỉ được lưu khi có ít nhất một thay đổi.

**Phase 4a (cùng branch, 2026-11-03):** BFF `packages/bff` — HTTP mỏng trên `node:http`, gọi lại engine, không có logic nghiệp vụ riêng. Kiến trúc layered, phụ thuộc một chiều:
- `domain/` (lỗi AppError → mã HTTP, DTO theo shape state của prototype SA Workbench) → `repositories/` (duy nhất biết đường dẫn: `FsWorkspaceRepository` cho `<ws>/{model,evidence,changes,docs}`, `FsSourceRepository` quét thư mục bất kỳ hoặc repo GitHub/GitLab: `git-client.ts` clone `--depth 1` vào thư mục tạm rồi xoá, chỉ https/ssh, không prompt, từ chối URL có token; repo private dùng credential helper/SSH key của máy; evidence ghi URL repo (không chứa credential) hoặc tên thư mục, không lộ đường dẫn tuyệt đối. Đặt `ARCHI_SOURCE_ROOTS` thì thư mục local bị giới hạn trong các root đó, chặn `..`/symlink bằng realpath) → `services/` (điều phối engine, không đụng filesystem) → `mappers/ui-mapper.ts` (hàm thuần engine → DTO UI) → `controllers/` (zod parse params/body) → `http/` (router, CORS theo danh sách origin, JSON body, ánh xạ lỗi `{error:{code,message,details}}`) → `app.ts` (composition root, tiêm repository được) → `main.ts` (env).
- Endpoint dưới `/api`: `GET /health`, `GET /workspaces`, `GET /workspaces/:ws/model`, `POST …/validate`, `GET …/views/:viewId[?flow=]`, `POST …/discover` (201 khi lưu change set vào `changes/<id>.yaml`), `GET …/changesets`, `GET …/changesets/:id`, `POST …/changesets/:id/check`, `POST …/changesets/:id/apply` (bị từ chối thì `applied:false`), `GET …/docs/status`, `POST …/docs/generate`.
- Không trả đường dẫn tuyệt đối của server; lỗi 500 chỉ log ra stderr. Chưa có xác thực nên chỉ bind 127.0.0.1. Chưa có endpoint duyệt change set (model draft vẫn apply được change set `proposed`).
- Chạy: `pnpm build && pnpm bff` (env `PORT`=4310, `HOST`, `ARCHI_WORKSPACES_DIR`=workspaces, `ARCHI_SOURCE_ROOTS` tuỳ chọn, phân tách bằng `;` trên Windows, `ARCHI_CORS_ORIGINS` mặc định localhost:5173). Test: `packages/bff/test/bff.test.ts` chạy vòng discover → check → apply → tài liệu đã cũ trên bản sao tạm.

**Phase 4b (cùng branch, 2026-11-03):** UI SA Workbench nối vào BFF, package `packages/web`.
- TS thuần + DOM, không bundler: `tsc` ra `dist/`, `copy-static.mjs` chép `index.html` và `styles.css` (layout 3 cột và CSS lấy từ prototype). `src/api.ts` là client `/api`, type khớp `bff/src/domain/dto.ts` (đổi DTO thì sửa cả hai). `src/app.ts` dựng state, render và xử lý thao tác.
- Có backend: bước 0 discover, bước 4 change set (check, rồi apply có `confirm`; Apply chỉ bật khi check qua) cùng view V01/V02/V05/V06, bước 5 validation theo profile, bước 6 trạng thái tài liệu và sinh lại. Các bước req, G1, ctx, opt, G2, G3, export hiện banner "chưa có backend", **không dùng mock data của prototype** (dữ liệu NAPAS trong đó là bịa).
- Mermaid tải từ jsDelivr, ghim đúng phiên bản `mermaid@11.4.1`, `securityLevel: strict`. Không có mạng thì báo không vẽ được, phần còn lại vẫn dùng được.
- BFF phục vụ `web/dist` cùng origin (`http/static.ts`, chỉ GET/HEAD, chặn thoát thư mục bằng realpath, có CSP trên HTML). Env `ARCHI_WEB_DIR`, mặc định `packages/web/dist`. Thư mục không có `index.html` thì không phục vụ UI.
- Chặn Host header để chống DNS rebinding: mặc định chỉ nhận `localhost`, `127.0.0.1`, `[::1]`, thêm host khác qua `ARCHI_ALLOWED_HOSTS`. Request cùng origin (`Origin` = `http://<Host>`) được phép; origin khác vẫn theo `ARCHI_CORS_ORIGINS`.
- Chạy: `pnpm build && pnpm bff`, rồi mở `http://localhost:4310/`. Đã thử trên trình duyệt với bản sao workspace và `fixtures/sources/shop-api`.

**Việc tiếp theo:** chạy `archi discover` trên source thật của NAPAS (khi được phép đưa vào) để bổ sung model; backend cho các bước R2 (skill `req-analyze`, `design-options`) và endpoint duyệt change set; MCP server dùng chung services; xuất DOCX qua Pandoc khi có template SAD của ngân hàng.

## Câu hỏi còn mở

1. LLM chạy ở đâu với dữ liệu ngân hàng (private endpoint / on-prem / cloud có hợp đồng) — quan trọng nhất.
2. Template SAD chuẩn của ngân hàng (hiện dùng template trung lập `sad.vi.md`).
3. Nguồn baseline ban đầu (CMDB, EA tool, API catalog, Confluence).
4. Nền tảng Git, CODEOWNERS theo domain, CI có chạy validator được không.
5. ~~Ngôn ngữ đầu ra~~ — đã chốt: tiếng Việt.

## Lưu ý về repo

- `architecture_ai/README.md` tham chiếu `architecture.schema.json`, nhưng file thực tế là `baseline/architecture.schema.md`.
- Hai file URD R1 có hậu tố "copy" / "copy 2" (URD-01, URD-07).
- Chưa có URD cho R4, R5 (URD-17…20). Các thư mục `model/`, `engine/`, `skills/`, `views/` mới ở mức kế hoạch.
- Trên Windows: 4 file `architecture_ai/urds/R3 — …/URD-13:` … `URD-16:` có dấu `:` trong tên nên không checkout được (bản clone này dùng sparse-checkout để bỏ qua). Nội dung tương ứng có trong `architecture_ai_vi/urds/R3/`. Nên đổi `:` thành `—` trong repo.
