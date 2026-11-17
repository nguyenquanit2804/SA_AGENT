# CLAUDE.md

Context cho Claude Code khi làm việc trong repo này. Phần "Trạng thái và quyết định" được tổng hợp từ session trước "Solution Architect tool cho ngân hàng" (máy khác, 2026-10-27) và trang concept https://claude.ai/artifact/HhgxsSJngemEfdNzYaftDc.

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
- Không trả đường dẫn tuyệt đối của server; lỗi 500 chỉ log ra stderr. Chưa có xác thực nên chỉ bind 127.0.0.1. (Từ Phase 5, apply luôn cần change set đã duyệt, kể cả với model draft.)
- Chạy: `pnpm build && pnpm bff` (env `PORT`=4310, `HOST`, `ARCHI_WORKSPACES_DIR`=workspaces, `ARCHI_SOURCE_ROOTS` tuỳ chọn, phân tách bằng `;` trên Windows, `ARCHI_CORS_ORIGINS` mặc định localhost:5173). Test: `packages/bff/test/bff.test.ts` chạy vòng discover → check → apply → tài liệu đã cũ trên bản sao tạm.

**Phase 4b (cùng branch, 2026-11-03):** UI SA Workbench nối vào BFF, package `packages/web`.
- TS thuần + DOM, không bundler: `tsc` ra `dist/`, `copy-static.mjs` chép `index.html` và `styles.css` (layout 3 cột và CSS lấy từ prototype). `src/api.ts` là client `/api`, type khớp `bff/src/domain/dto.ts` (đổi DTO thì sửa cả hai). `src/app.ts` dựng state, render và xử lý thao tác.
- Có backend: bước 0 discover, bước 4 change set (check, rồi apply có `confirm`; Apply chỉ bật khi check qua) cùng view V01/V02/V05/V06, bước 5 validation theo profile, bước 6 trạng thái tài liệu và sinh lại. Các bước req, G1, ctx, opt, G2, G3, export hiện banner "chưa có backend", **không dùng mock data của prototype** (dữ liệu NAPAS trong đó là bịa).
- Mermaid tải từ jsDelivr, ghim đúng phiên bản `mermaid@11.4.1`, `securityLevel: strict`. Không có mạng thì báo không vẽ được, phần còn lại vẫn dùng được.
- BFF phục vụ `web/dist` cùng origin (`http/static.ts`, chỉ GET/HEAD, chặn thoát thư mục bằng realpath, có CSP trên HTML). Env `ARCHI_WEB_DIR`, mặc định `packages/web/dist`. Thư mục không có `index.html` thì không phục vụ UI.
- Chặn Host header để chống DNS rebinding: mặc định chỉ nhận `localhost`, `127.0.0.1`, `[::1]`, thêm host khác qua `ARCHI_ALLOWED_HOSTS`. Request cùng origin (`Origin` = `http://<Host>`) được phép; origin khác vẫn theo `ARCHI_CORS_ORIGINS`.
- Chạy: `pnpm build && pnpm bff`, rồi mở `http://localhost:4310/`. Đã thử trên trình duyệt với bản sao workspace và `fixtures/sources/shop-api`.

**Phase 5 (cùng branch, 2026-11-14):** duyệt change set, baseline bất biến, audit log. Logic nằm ở `packages/engine/src/governance/`.
- File của workspace: `<ws>/governance.yaml` (`approvers` tối thiểu 1, `project_owner?`, `allow_self_approval` mặc định false), `<ws>/audit.jsonl` (mỗi dòng một JSON, `prev` = sha256 dòng trước; `readAudit` báo dòng sai schema hoặc đứt chuỗi), `<ws>/baselines/<n>.json` (`{record, model}`, ghi bằng flag `wx`, không bao giờ ghi đè; rollback là version mới).
- `reviewChangeSet`: submit (proposed → in_review), approve (proposed/in_review → approved), reject (→ rejected), request_changes (→ proposed). reject/request_changes xoá `approved_by`. Actor khớp `NON_HUMAN_ACTOR` (`archi:`, `skill:`, `ai:`, `agent:`, `bot:`, `llm:`) chỉ được submit. Approve/reject cần lý do, cần governance.yaml và actor nằm trong `approvers`; không tự duyệt change set mình lập trừ khi cho phép; approve chạy `checkChangeSet` và từ chối nếu không qua. Mỗi quyết định thêm `ReviewRecord` (`REV-n`, `content_hash`, `model_version`) vào `reviews` của change set, ghi audit.
- CHG-APPROVAL áp dụng cho mọi apply bất kể lifecycle: cần `status: approved`, `approved_by` là người trong `approvers`, có review approve của người đó và `content_hash` khớp `changeSetContentHash` hiện tại (sửa change set sau khi duyệt là mất duyệt).
- `publishBaseline`: chỉ approver là người, có lý do, model qua profile approved, fingerprint khác baseline trước; record ghi checksum, fingerprint, change set đã apply kể từ baseline trước, version catalogue. `verifyBaseline` kiểm checksum/fingerprint/tên file và so với model hiện tại.
- CLI: `archi change submit|approve|reject|request-changes <model> <cs> --actor <id> [--rationale]`, `archi change apply … [--actor]`, `archi baseline publish|list|verify`, `archi audit <model>`; file governance mặc định nằm cạnh thư mục model, đổi bằng `--governance`, `--audit`, `--baselines`, `--changes`.
- BFF: `POST …/changesets/:id/review` (`{action, actor, rationale?, profile?}`), apply nhận `actor`; `GET …/governance`, `GET|POST …/baselines` (201), `GET …/baselines/:version/verify`, `GET …/audit`. GovernanceError → 403 (FORBIDDEN, NO_GOVERNANCE) / 409 (INVALID_STATE) / 400 (RATIONALE_REQUIRED) / 422 (CHECK_FAILED, kèm report hoặc validation trong `details.code`). `ChangeSetDto` có thêm `reviews`, `approvalValid`.
- UI: bước 4 có ô actor + lý do, nút gửi duyệt / duyệt / yêu cầu sửa / loại, lịch sử review; Apply chỉ bật khi đã duyệt hợp lệ và check qua. G3 hiện approvers, danh sách baseline, publish, verify và audit log.
- Actor là danh tính tự khai (chưa có SSO), đủ cho máy local, chưa đủ cho môi trường nhiều người. Workspace NAPAS chưa có `governance.yaml` và còn lỗi ở profile approved nên chưa publish baseline được. Chưa làm: Git tag có ký cho baseline.

**Phase 6 (cùng branch, 2026-11-14):** ADR. Logic ở `packages/engine/src/governance/decision.ts` và `docs/adr.ts`. Chi tiết và tiến độ từng bước trong `handoff.md`.
- ADR không phải entity thứ 14: mỗi ADR là file `<ws>/decisions/<ADR-id>.yaml` ngoài model, để duyệt ADR không đổi fingerprint. Schema theo DECISION-LOG.md + GOVERNANCE.md §7 (options_considered, affected_elements, evidence_ids, change_set_ids, reviews).
- Vòng đời `proposed → accepted | rejected`; `accepted → superseded` khi ADR mới có `supersedes` được accept. Quyền như change set: AI/công cụ chỉ propose; accept/reject cần approver, lý do, không tự duyệt; accept lưu `decisionContentHash`, sửa sau khi duyệt là mất hiệu lực. Rule DEC-SCHEMA, -DUP, -REF, -RATIONALE, -SUPERSEDE, -APPROVAL. Audit `decision.propose|accept|reject|supersede`.
- SAD: mục 9 "Quyết định kiến trúc (ADR)" (validation thành 10, gaps thành 11); thêm `ADR.md`; manifest key `Decision:<id>` nên tài liệu bị đánh dấu cũ khi ADR đổi. ADR proposed/không hợp lệ đi vào "Điểm chưa có bằng chứng". Baseline ghi `decision_ids`, publish từ chối khi log ADR còn lỗi.
- CLI: `archi decision new <model> --file <draft.yaml> --actor`, `accept|reject <model> <id> --actor --rationale`, `list|check <model>`, `--decisions <dir>`.
- BFF: `GET|POST /api/workspaces/:ws/decisions`, `GET …/decisions/:id`, `POST …/decisions/:id/decide`. UI bước 3 "Phương án & ADR": danh sách, chi tiết, form đề xuất, chấp nhận/từ chối. Phương án do SA nhập tay; skill `design-options` vẫn chưa có.

**Phase 7 (cùng branch, 2026-11-14):** review từng mục trong change set. `item_reviews` (IREV-n, verdict accept/reject/clarify, gắn `change_hash`; sửa change là mất phán quyết). Mục reject giữ trong file nhưng check/apply bỏ qua (`report.skipped`); clarify là lỗi CHG-ITEM chặn approve; reject/clarify sau khi duyệt làm mất duyệt (vào `changeSetContentHash`). CLI `archi change item|items`, BFF `POST …/changesets/:id/items`, UI bước 4. Chi tiết trong `handoff.md`.

**Phase 8 (cùng branch, 2026-11-14):** xác thực và phân quyền theo vai trò. Logic ở `packages/engine/src/governance/access.ts`.
- `governance.yaml` thêm `members: [{id, roles, permissions?, expires_at?, granted_by?}]` (ProjectRole/Permission theo MODEL-SPECIFICATION; `architect` là vai trò SA). Có `members` thì mặc định từ chối; không có thì như cũ (chỉ kiểm tra approvers). `approvers` cũ vẫn được tính là vai trò approver. Cần ít nhất một approver; công cụ/AI trong members chỉ được vai trò viewer và không bao giờ có quá `TOOL_PERMISSIONS` (đọc, validate, đề xuất).
- Mọi kiểm tra approver (review, item, baseline, ADR, CHG-APPROVAL) dùng `isApprover`; grant hết hạn thì mất quyền.
- BFF: mỗi route khai `permission`; server gọi `accessProblem` → 403 kèm `details.permission`. Token tuỳ chọn: `ARCHI_TOKENS_FILE` (mỗi dòng `<actor> <sha256-hex>`, không lưu token gốc); bật thì mọi `/api` trừ `/health` cần `Authorization: Bearer`, actor lấy từ token, body khai actor khác bị 403. Không bật token thì actor tự khai qua body hoặc header `X-Archi-Actor`. `GET …/governance` trả `rbac`, `members`, `me {roles, permissions}`, `authenticated`.
- CLI: `archi access <model> [--actor]`, `archi token new <actor>` (in token một lần và dòng hash). UI: ô token (sessionStorage) cạnh ô actor, hiển thị vai trò/quyền của người đang thao tác.
- Vẫn chưa phải SSO: token là secret dùng chung cục bộ, chưa có hết hạn token.

**Phase 9 (cùng branch, 2026-11-14):** view V03 (service/capability theo domain) và V04 (triển khai theo prod/DR và topology node), cả hai vào SAD; so sánh model `diffModels` (`packages/engine/src/diff/`, khoá giống `elementHashes`, trạng thái tính lúc so, không ghi vào entity). CLI `archi diff <model> [--baseline n | --with <model>]`, BFF `GET …/diff[?baseline=n]`, UI G3 nút "So sánh". Chi tiết trong `handoff.md`.

**Phase 10 (cùng branch, 2026-11-14):** project metadata `<ws>/project.yaml` (ngoài model, không đổi fingerprint), logic ở `packages/engine/src/governance/project.ts`: id, name, owner (phải là người), objectives, status `active|on-hold|completed|archived`, scope (systems/applications/flows/environments/constraints), template. Rule PRJ-ID, PRJ-OWNER (lỗi), PRJ-SCOPE (cảnh báo). Chỉ owner, vai trò project_owner hoặc approver được sửa; đổi status/owner cần lý do; audit `project.create|update`. Project `completed`/`archived` từ chối mọi quyền ghi (`projectStatusProblem`, gọi trong `authorize` của BFF), owner mở lại được. CLI `archi project show|init|set`, BFF `GET|POST …/project`, `POST …/project/update`, UI panel project ở bước 0. Chi tiết trong `handoff.md`.

**Phase 11 (cùng branch, 2026-11-14):** bước AI cho discovery, tắt mặc định, không gắn nhà cung cấp LLM nào (logic ở `packages/engine/src/discover/ai.ts`). Engine không có code mạng: `AiProvider` là lệnh ngoài (`commandProvider`, `shell: false`, request JSON qua stdin, câu trả lời qua stdout) hoặc câu trả lời đã lưu (`replayProvider`). Prompt chỉ gồm file đã quét, không bị chặn, có đánh số dòng; dòng khớp `SECRET_RE` bị che. Câu trả lời theo schema `AiProposal` (assessment chỉ là inference/assumption, mỗi mục cần trích dẫn `{file, line, quote}`). `groundAiProposal` tất định: bỏ trích dẫn không nằm trong file đã gửi, quote không có ở đúng dòng, mục sai schema entity, trùng lặp; phần tử đã có thì liệt kê ở `existing`; id theo PREFIX-slug; assertion confidence < 0.5 hoặc assumption là `needs_clarification`; câu hỏi mở thành assertion unknown. Kết quả là change set `proposed`, `created_by: ai:<provider>`, đi qua check → duyệt → apply như mọi change set. CLI `archi discover … --ai-command <exe> [--ai-arg]… [--ai-timeout] [--max-chars]` hoặc `--ai-replay <answer.json>` (chạy qua `runAsync`).

**Phase 12 (cùng branch, 2026-11-14):** hai cách chạy LLM trên máy SA, logic ở `packages/engine/src/discover/ai-providers.ts` (mạng và tiến trình chỉ nằm ở đây; `ai.ts` vẫn thuần). Chi tiết trong `handoff.md`.
- Cách 1, HTTP không SDK: `openai` (OpenAI-compatible `…/chat/completions`, dùng cho cloud API key, cliproxy, router trên máy) và `anthropic` (`/v1/messages`, model mặc định `claude-opus-5-5`). Key đọc từ biến môi trường do config chỉ định (mặc định `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`), không ghi vào file/log; lỗi HTTP che key. `checkAiBaseUrl`: https bất kỳ, http chỉ tới loopback, cấm credential trong URL. Báo lỗi khi bị cắt `max_tokens` hoặc model từ chối.
- Cách 2, agent CLI trên máy: `claude-code` (`claude -p --output-format text --tools "" --no-session-persistence`) và `codex` (`codex exec --sandbox read-only --skip-git-repo-check --ephemeral -o <file> -`), chạy trong thư mục tạm rỗng, prompt qua stdin, dùng đăng nhập sẵn của CLI. Vẫn giữ `command` (chương trình bất kỳ) và replay.
- CLI: `archi discover … --ai openai|anthropic|claude-code|codex [--ai-model] [--ai-base-url] [--ai-key-env] [--ai-bin] [--max-tokens] [--ai-timeout]`; chỉ được chọn một trong `--ai`, `--ai-command`, `--ai-replay`.
- BFF: tắt mặc định, bật bằng env `ARCHI_AI_PROVIDER` (+ `ARCHI_AI_BASE_URL`, `_MODEL`, `_API_KEY_ENV`, `_COMMAND`, `_ARGS`, `_TIMEOUT_MS`). `GET /api/ai` trả `{enabled, kind, model, endpoint}` (chỉ scheme+host, không key). `POST …/discover` nhận `ai: true`; chưa cấu hình → 403 `AI_DISABLED`, provider lỗi → 502 `AI_FAILED` (`BadGatewayError`). `DiscoveryDto.ai` gồm provider, dropped, questions, files, truncated.
- UI bước 0: nút "Discover bằng AI" chỉ hiện khi `/api/ai` bật, kèm provider; hiện mục bị engine bỏ (lý do), câu hỏi mở và file không gửi.
- Test: mock server `node:http` cho cả hai shape HTTP, args agent, config từ env, key không lộ trong lỗi; CLI `--ai openai` với mock; BFF `bff-ai.test.ts`. Chưa chạy với LLM thật trong test.

**Phase 13 (cùng branch, 2026-11-15):** đọc nguồn chia phần + Spring/JPA + giải thích sơ đồ trống.
- `discover/spring.ts` (tất định): `@Entity` → DataEntity (pk/fk, quan hệ N:1 theo `@ManyToOne`/`@JoinColumn`), `@RestController` → Interface kèm danh sách endpoint, `@FeignClient` → assertion `calls-service` (không đổi model). Fixture tổng hợp `fixtures/sources/spring-shop`.
- `discover/ai.ts`: `planAiPrompts` gom file theo module, xếp ưu tiên (manifest → api → db → config → code quan trọng → …), đóng gói theo `maxChars` (mặc định 120000/lượt, tối đa 24 lượt); mỗi file đọc được nằm trong đúng một phần, file quá dài hoặc vượt số lượt được ghi vào `skipped` kèm lý do. `runAiDiscovery` gọi song song (`concurrency` 4), mỗi phần chỉ được trích dẫn file của chính nó, `mergeProposals` gộp trùng giữa các phần; phần lỗi được báo trong `coverage`, chỉ ném lỗi khi mọi phần đều lỗi. `discoverWithAi` chạy bộ đọc tất định trước, cho AI thấy kết quả đó, rồi gộp cả hai vào một change set.
- View rỗng có `guidance` (tiếng Việt, nói rõ model còn thiếu gì và cách bổ sung); `Generated.views` / `PreviewDto.views`.
- UI `index.html` / `simple.ts`: thanh bước Dự án → Nguồn → Phân tích → Kết quả → Duyệt, chỉ dẫn từng bước, bảng độ phủ (từng phần đọc, file bỏ qua và lý do), tab sơ đồ hiện tên view và hướng dẫn khi trống.
- Chạy AI qua cliproxy: `ARCHI_AI_PROVIDER=openai`, `ARCHI_AI_BASE_URL=http://127.0.0.1:8317/v1`, `ARCHI_AI_MODEL=claude-opus-5.5`, `ARCHI_AI_API_KEY_ENV=CLIPROXY_API_KEY`.

**Phase 14 (cùng branch, 2026-11-16):** Quick RE, chạy một mạch không duyệt. Logic ở `packages/engine/src/discover/quick.ts` (`quickReverseEngineer`, `keepPassing`, `quickReport`): quét → bộ đọc tất định (+ AI nếu bật) → `checkChangeSet` → bỏ mục có lỗi ERROR hoặc làm hỏng schema (lặp tới khi ổn định, ghi lý do) → `generateDeliverables` từ model kết quả. Mọi file .md có banner "do công cụ và AI tự sinh, CHƯA có người duyệt", .mmd có dòng chú thích; thêm `model.yaml`, `changeset.yaml`, `QUICK-RE.md` (tóm tắt, mục bị loại, câu hỏi mở, độ phủ AI, file bị chặn/chưa phân tích). BFF `POST /api/workspaces/:ws/quick-re` (`{sources, ai?}`, quyền `source.ingest`, 201) ghi vào `<ws>/quick-re/<run-id>/` bằng `saveQuickRun` (flag `wx`, chặn tên file thoát thư mục); không đụng model, changes, evidence, docs, baselines, audit. UI trang chính: nút "Quick RE: chạy một mạch, không duyệt" cạnh "Bắt đầu phân tích". Mỗi lần chạy có `run.json` (`quickRunSummary`: số liệu, view, `reviewed: false`). Xem lại: `GET /api/workspaces/:ws/quick-re` (danh sách), `GET …/quick-re/:run` (mọi file .md/.mmd/.yaml/.json ≤ 4MB, bỏ symlink; `run.json` trả ở `summary`), quyền `model.read`; trang `quick-re.html#<ws>/<run>` chỉ đọc, tab báo cáo / SAD / sơ đồ / RTM / ADR / model / change set. Test `engine/test/quick-re.test.ts`, `bff/test/quick-re.test.ts`.

**Docker (cùng branch, 2026-11-16):** `Dockerfile` (multi-stage node:22-slim, pnpm 9.6.0, runtime có git + openssh-client, chạy user `node`, healthcheck `/api/health`), `.dockerignore` (bỏ workspaces, sources, urds có dấu `:`, bản tiếng Việt, fixtures, test), `docker-compose.yml` (service `archi`). Cổng chỉ publish trên `127.0.0.1:${ARCHI_PORT:-4310}`; trong container `HOST=0.0.0.0`. `./workspaces` mount vào `/data/workspaces`; `${ARCHI_SOURCES_DIR:-./sources}` mount read-only vào `/sources` (= `ARCHI_SOURCE_ROOTS`; trong UI nhập đường dẫn tương đối so với thư mục này). AI tắt trừ khi shell đặt `ARCHI_AI_PROVIDER`; mặc định trỏ tới cliproxy trên host `http://host.docker.internal:8317/v1`, key lấy từ biến shell `CLIPROXY_API_KEY`. Engine thêm `allowHttpHosts` / env `ARCHI_AI_ALLOW_HTTP_HOSTS` (opt-in, mặc định vẫn chỉ loopback) để cho phép http tới host đó. Container không có credential Git của máy host, nên clone repo private trong container chưa chạy được nếu không mount SSH key.

**Việc tiếp theo:** chọn provider cụ thể cho dữ liệu ngân hàng và thử AI discovery trên source được phép; chạy `archi discover` trên source thật của NAPAS (khi được phép đưa vào) để bổ sung model; backend cho các bước R2 (skill `req-analyze`, `design-options`); xác thực (SSO) để actor không còn là tự khai; signed tag cho baseline; MCP server dùng chung services; xuất DOCX qua Pandoc khi có template SAD của ngân hàng.

## Câu hỏi còn mở

1. LLM chạy ở đâu với dữ liệu ngân hàng — đã chốt cách chạy (HTTP qua API key/cliproxy/router, hoặc agent CLI claude/codex trên máy SA); còn mở: endpoint/hợp đồng nào được phép nhận source của ngân hàng.
2. Template SAD chuẩn của ngân hàng (hiện dùng template trung lập `sad.vi.md`).
3. Nguồn baseline ban đầu (CMDB, EA tool, API catalog, Confluence).
4. Nền tảng Git, CODEOWNERS theo domain, CI có chạy validator được không.
5. ~~Ngôn ngữ đầu ra~~ — đã chốt: tiếng Việt.

## Lưu ý về repo

- `architecture_ai/README.md` tham chiếu `architecture.schema.json`, nhưng file thực tế là `baseline/architecture.schema.md`.
- Hai file URD R1 có hậu tố "copy" / "copy 2" (URD-01, URD-07).
- Chưa có URD cho R4, R5 (URD-17…20). Các thư mục `model/`, `engine/`, `skills/`, `views/` mới ở mức kế hoạch.
- Trên Windows: 4 file `architecture_ai/urds/R3 — …/URD-13:` … `URD-16:` có dấu `:` trong tên nên không checkout được (bản clone này dùng sparse-checkout để bỏ qua). Nội dung tương ứng có trong `architecture_ai_vi/urds/R3/`. Nên đổi `:` thành `—` trong repo.
