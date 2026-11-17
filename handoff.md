# Handoff

Nhật ký làm việc, cập nhật sau mỗi bước. Mục mới nhất ở trên cùng. Bối cảnh chung và các quyết định lớn nằm trong `CLAUDE.md`; file này ghi chi tiết đang làm dở, cách kiểm tra, và việc kế tiếp.

Danh sách việc để đóng R1 (thứ tự đã thống nhất, 2026-11-14):

1. ✅ Duyệt change set và publish baseline (Phase 5).
2. ✅ ADR: Decision record, CLI/API, đưa vào SAD (Phase 6).
3. ✅ Review từng mục trong change set (accept/reject/clarify), giữ mục bị từ chối (Phase 7).
4. ✅ Xác thực và phân quyền tối thiểu theo vai trò (SA / Approver / Steward) (Phase 8).
5. ✅ View V03, V04; so sánh hai phiên bản model (Phase 9).
6. ✅ Project metadata (owner, scope, trạng thái) (Phase 10).
7. ✅ Bước AI cho discovery, không phụ thuộc nhà cung cấp LLM, tắt mặc định (Phase 11).
8. ✅ Hai cách chạy LLM: HTTP (API key cloud / cliproxy / router local) và agent local (claude / codex); nối vào CLI, BFF, UI (Phase 12).

---

## 2026-11-14 — Mục 8: Hai cách chạy LLM (xong)

### Quyết định thiết kế

- Người dùng chốt hai cách chạy, đều trên máy SA:
  1. **HTTP**: OpenAI-compatible (`/chat/completions`, dùng cho API key cloud, cliproxy, router local) hoặc Anthropic Messages (`/v1/messages`). Gọi bằng `fetch`, không dùng SDK, để code không gắn nhà cung cấp.
  2. **Agent local**: `claude -p` (Claude Code) hoặc `codex exec`, dùng phiên đăng nhập sẵn có của CLI.
- Mọi provider chỉ trả văn bản; grounding vẫn tất định trong `ai.ts` như mục 7. Không đổi gì ở quyền: change set AI vẫn `proposed`, `created_by: ai:<provider>`.
- Key chỉ đọc từ biến môi trường (tên biến cấu hình được, mặc định `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`). Không ghi key vào file, log, change set; lỗi HTTP được che key trước khi trả về.
- Base URL: https bất kỳ; http chỉ tới loopback (`localhost`, `127.0.0.1`, `[::1]`); từ chối URL có user/password.
- Agent chạy trong thư mục tạm rỗng, xoá sau khi xong: claude `--tools ""` (tắt tool), `--no-session-persistence`; codex `--sandbox read-only --skip-git-repo-check --ephemeral -C <tmp> -o <file> -`. Mọi thứ agent được đọc đều nằm trong prompt.
- AI tắt mặc định. BFF chỉ bật khi đặt `ARCHI_AI_PROVIDER`; cấu hình sai thì BFF dừng khi khởi động.

### Code

- `packages/engine/src/discover/ai-providers.ts`: `AI_PROVIDER_KINDS` (openai, anthropic, claude-code, codex, command), `createAiProvider`, `aiProviderConfigFromEnv` (`ARCHI_AI_PROVIDER`, `_BASE_URL`, `_MODEL`, `_API_KEY_ENV`, `_COMMAND`, `_ARGS`, `_TIMEOUT_MS`), `describeAiProvider` (chỉ kind, model, host endpoint), `checkAiBaseUrl`, `agentInvocation`, `commandProvider` (chuyển từ `ai.ts` sang).
  - openai cần model; anthropic mặc định `claude-opus-5-5`. `finish_reason: length` / `stop_reason: max_tokens|refusal` là lỗi rõ ràng.
- CLI: `archi discover … --ai openai|anthropic|claude-code|codex [--ai-model] [--ai-base-url] [--ai-key-env] [--ai-bin] [--max-tokens] [--ai-timeout] [--max-chars]`. Chỉ được chọn một trong `--ai`, `--ai-command`, `--ai-replay`.
- BFF:
  - `GET /api/ai` → `{enabled, kind?, model?, endpoint?}` (không có key).
  - `POST …/discover` nhận `ai: true`. AI chưa cấu hình → 403 `AI_DISABLED`; provider lỗi → 502 `AI_FAILED` (`BadGatewayError` mới).
  - `DiscoveryDto.ai`: provider, dropped, questions, files, truncated. Đã mirror trong `web/src/api.ts`.
- UI bước 0: nút "Discover bằng AI" chỉ hiện khi `/api/ai` báo bật; hiển thị provider, số file gửi, gợi ý bị engine bỏ (kèm lý do), câu hỏi mở, file không gửi do quá giới hạn.

### Kiểm tra

- `packages/engine/test/ai-providers.test.ts`: mock server `node:http` cho hai shape HTTP, key không lộ trong lỗi, `checkAiBaseUrl`, `agentInvocation`, `aiProviderConfigFromEnv`.
- `packages/cli/test/cli.test.ts`: `--ai openai` qua mock server.
- `packages/bff/test/bff-ai.test.ts`: `/api/ai` tắt/bật, 403 khi chưa cấu hình, discover AI lưu change set `ai:`.
- `pnpm build && pnpm test`: 350/350 test, 17 file.
- Chưa chạy thật với claude/codex hay endpoint thật (tốn tiền và cần dữ liệu được phép đưa ra); chỉ kiểm tra command line và shape HTTP bằng mock.

### Ví dụ chạy

```
# Cách 1: router/cliproxy local
ARCHI_AI_PROVIDER=openai ARCHI_AI_BASE_URL=http://127.0.0.1:8317/v1 ARCHI_AI_MODEL=<model> pnpm bff
# Cách 1: Anthropic, key trong ANTHROPIC_API_KEY
ARCHI_AI_PROVIDER=anthropic pnpm bff
# Cách 2: agent local
ARCHI_AI_PROVIDER=claude-code pnpm bff
pnpm archi discover workspaces/x/model ../src --out cs.yaml --ai codex
```

### Kế tiếp

- Thử thật với một agent local trên source tổng hợp (shop-api) trước khi dùng source ngân hàng.
- Dữ liệu ngân hàng chỉ đi tới endpoint đã được phê duyệt; câu hỏi mở 1 trong CLAUDE.md vẫn là quyết định của ngân hàng.

---

## 2026-11-14 — Mục 7: Bước AI cho discovery (xong)

### Quyết định thiết kế

- Chưa chốt LLM chạy ở đâu nên engine không gọi mạng và không gắn với nhà cung cấp nào. Provider là một trong hai loại:
  - `commandProvider(cmd, args)`: chạy một chương trình ngoài (`shell: false`), gửi JSON `{system, user, schema}` qua stdin và đọc câu trả lời từ stdout. Ngân hàng tự viết wrapper gọi endpoint đã được phép (private endpoint, on-prem, ...).
  - `replayProvider(text)`: phát lại câu trả lời đã lưu, dùng khi LLM được chạy ở chỗ khác.
- AI chỉ gợi ý. Câu trả lời phải theo schema `AiProposal` (elements, relationships, open_questions). Mỗi gợi ý có `assessment` là inference hoặc assumption (không được là fact), có `confidence`, `rationale` và ít nhất một trích dẫn `{file, line, end_line?, quote}`.
- Engine kiểm tra tất định (`groundAiProposal`) và bỏ, kèm lý do, những gợi ý sau:
  - trích dẫn file không có trong prompt;
  - dòng sai hoặc khoảng dòng dài quá 40 dòng;
  - quote trông như secret;
  - quote không có nguyên văn trong khoảng dòng (đã gộp khoảng trắng);
  - phần tử trùng nhau, sai schema entity, hoặc đặt id/name trong fields;
  - quan hệ không trỏ được tới phần tử nào hoặc đã có.
- Phần tử đã có trong model (so theo tên) được liệt kê vào `existing` và không đề xuất lại.
- Id phần tử do engine sinh theo dạng `PREFIX-slug`, không lấy id do AI đặt.
- Đầu ra là change set thường: `status: proposed`, `created_by: ai:<provider>`, kèm evidence, fragment theo dòng code, và assertion inference/assumption.
  - Assumption hoặc confidence < 0.5 thì assertion có trạng thái `needs_clarification`.
  - `open_questions` thành assertion `unknown`.
  - Change set đi qua `checkChangeSet` rồi review/approve như mọi change set khác. Actor `ai:` chỉ được submit.
- Prompt chỉ chứa file được scan cho phép (doc/api/code/infra/db/config/model, không bị chặn). Dòng khớp `SECRET_RE` được thay bằng "[đã ẩn]". Có giới hạn ký tự (`maxChars`, mặc định 200 000); file vượt giới hạn ghi vào `truncated`.
- Không bật thì không có gì thay đổi: `archi discover` vẫn tất định như Phase 3b.

### Code

- `packages/engine/src/discover/ai.ts`: `AiProvider`, `commandProvider`, `replayProvider`, `AiProposal`, `buildAiPrompt`, `parseAiProposal` (chấp nhận khối ```json), `groundAiProposal`, `runAiDiscovery`, `formatAiDiscovery`, `AiResponseError`.
- CLI:
  - `archi discover <model> <src>... --out <cs.yaml> --ai-command <exe> [--ai-arg <a>]... [--ai-timeout <ms>] [--max-chars <n>]` hoặc `--ai-replay <answer.json>`.
  - Đường AI chạy qua `runAsync` (entry point của bin); `run` vẫn đồng bộ cho mọi lệnh khác.
  - Lỗi provider hoặc câu trả lời sai định dạng cho exit 1, sai cú pháp exit 2.
- Test:
  - `packages/engine/test/ai-discover.test.ts` (4): prompt không chứa secret/.env, bị cắt khi vượt giới hạn; chỉ giữ gợi ý có căn cứ, change set qua check; từ chối trích dẫn file không gửi và câu trả lời sai schema; cùng câu trả lời cho cùng kết quả.
  - `packages/cli/test/cli.test.ts`: replay và command provider (script node nhỏ).
- `pnpm build && pnpm test`: 339/339 test, 15 file.

### Còn hạn chế

- Chưa có endpoint BFF/UI cho AI discovery. Nên thêm sau khi chốt nơi chạy LLM, ví dụ chỉ bật khi đặt env `ARCHI_AI_COMMAND`.
- Chưa có wrapper mẫu cho nhà cung cấp LLM cụ thể, để tránh mặc định đẩy dữ liệu ngân hàng ra ngoài.
- Grounding chỉ chứng minh quote có trong source. Nó không chứng minh suy luận đúng; người duyệt vẫn phải kiểm tra từng mục (review từng mục ở Phase 7).

### Kế tiếp

- Đã xong 7 mục để đóng R1. Việc tiếp theo nằm trong mục "Việc tiếp theo" của `CLAUDE.md`.

---

## 2026-11-14 — Mục 6: Project metadata (xong)

### Quyết định thiết kế

- Thông tin project nằm ở `<ws>/project.yaml`, ngoài model. URD-01 yêu cầu trạng thái project tách khỏi lifecycle của model, và sửa thông tin project không được đổi fingerprint (nếu đổi thì mọi change set đang chờ đều mất hiệu lực).
- Schema `Project` (strict) gồm:
  - id (phải trùng `metadata.id` của model), name, description, business_domain.
  - owner: đúng một người.
  - objectives.
  - status: `active | on-hold | completed | archived`, mặc định active.
  - scope: systems, applications, flows, environments, constraints.
  - template, created/updated by/at.
- Rule kiểm tra:
  - PRJ-ID: lỗi khi id khác `metadata.id` của model.
  - PRJ-OWNER: lỗi khi owner là công cụ hoặc AI.
  - PRJ-SCOPE: chỉ là cảnh báo khi ID trong scope chưa có trong model, vì scope có thể đi trước discovery.
- Ai được tạo:
  - Không có governance: bất kỳ người nào, trừ công cụ và AI.
  - Có governance: approver, người giữ vai trò `project_owner`, hoặc người tự khai là owner.
  - Đã có file thì từ chối (409).
- Ai được sửa: owner trong project.yaml, vai trò `project_owner`, hoặc approver. Đổi status hoặc owner cần lý do. Không có gì đổi thì không ghi file.
- Project ở trạng thái `completed` hoặc `archived` thành chỉ đọc. `projectStatusProblem` từ chối các quyền source.ingest, model.edit, change.propose, change.review, baseline.approve, baseline.publish.
  - BFF gọi hàm này đầu `GovernanceService.authorize`, nên chặn cả khi governance không khai members.
  - Route sửa project dùng quyền `model.read`, để owner vẫn mở lại được project đã đóng. Engine tự kiểm quyền quản lý.
- Audit ghi `project.create` và `project.update`; `project.update` kèm danh sách trường đổi và giá trị from→to của status/owner.
- Lỗi đã sửa: `ProjectPatch` kế thừa `.default()` của scope/objectives/status, nên patch chỉ đổi status vẫn ghi đè scope về rỗng. Giờ patch được dựng từ shape không có default.

### Code

- Engine:
  - `governance/project.ts`: `loadProject`, `checkProject`, `createProject`, `updateProject`, `projectStatusProblem`.
  - `governance/audit.ts`: thêm action `project.*` và target type `Project`.
- CLI:
  - `archi project show <model>`: exit 1 khi có lỗi PRJ-*.
  - `archi project init <model> --file <draft.yaml> [--template <project.yaml>] --actor`.
  - `archi project set <model> --actor [--status --owner --name --description --domain --rationale]`.
  - Mặc định file nằm cạnh thư mục model, đổi bằng `--project`.
- BFF:
  - `GET /api/workspaces/:ws/project` trả `{project?, findings}`.
  - `POST …/project` tạo mới (201).
  - `POST …/project/update` trả thêm `changed`. Router chỉ có GET/POST.
  - File: `controllers/project-controller.ts`, `services/project-service.ts`, schema `CreateProjectBody`/`UpdateProjectBody`, `ProjectDto`, `toProjectDto`.
- UI: panel project ở đầu bước 0.
  - Xem: tên, trạng thái, owner, domain, mục tiêu, scope, finding.
  - Có form tạo/sửa. Mục tiêu và giới hạn nhập mỗi dòng một mục; ID nhập cách nhau bằng dấu phẩy hoặc khoảng trắng.
  - Project đã đóng thì có banner chỉ đọc.
- Test:
  - `engine/test/project.test.ts` 5/5.
  - BFF có test tạo → sửa → completed chặn publish (403) → mở lại → publish được.
  - CLI có test `archi project`.
  - `pnpm build && pnpm test`: 334/334 qua.

### Còn hạn chế

- Workspace NAPAS chưa có project.yaml. Owner thật chưa biết nên không tự tạo.
- Chưa có danh mục template dùng chung. `--template` chỉ trỏ tới một project.yaml khác.
- UI chưa thử trên trình duyệt.

### Kế tiếp

Mục 7: bước AI cho discovery.

---

## 2026-11-14 — Mục 5: View V03, V04 và so sánh phiên bản model (xong)

### Quyết định thiết kế

- V03 "Service và capability theo domain": mỗi `Service.domain` là một subgraph, trong đó mỗi service là subgraph chứa capability (`provides`), cạnh "qua" tới Interface (`exposed-by`, kèm type/version nếu có).
  - Service không có domain nằm dưới "Chưa rõ domain".
  - Service không có capability hiện "Chưa có bằng chứng về capability".
  - Capability không service nào cung cấp nằm trong nhóm "Chưa rõ service cung cấp".
- V04 "Triển khai (prod / DR)": chỉ vẽ những gì `deployment.targets` khai.
  - Subgraph theo môi trường, rồi theo target. Target có trong `deployment_topology` thì in "tên (ID)" và đưa `TopologyNode:<id>` vào refs (tài liệu cũ khi node đổi); không có thì in "(chưa có trong topology)".
  - Replicas (`×n`) và version chỉ in khi model có.
  - Application/Service/DataStore không có deployment được liệt kê trong một node "Chưa có thông tin triển khai", không đoán vị trí.
- SAD: V03 nằm sau bảng Service (mục 3), V04 ở đầu mục 7 "Triển khai". SAD giờ có 6 sơ đồ.
- So sánh model là hàm thuần `diffModels(from, to)` (`packages/engine/src/diff/index.ts`):
  - Khoá phần tử giống `elementHashes` (ID entity/quan hệ, `Model`, `TopologyNode:<id>`, `TopologyConnection:…`), nên "đổi" nghĩa là đúng cái mà staleness coi là đổi.
  - Trạng thái added/changed/removed/unchanged tính lúc so, không ghi vào entity (theo VIEW-SPECIFICATIONS).
  - `changed` kèm danh sách trường cấp một với giá trị trước/sau. Kết quả sắp theo loại rồi theo khoá, tất định.
  - `renderDiff` ra Markdown tiếng Việt.
- Nguồn để so: baseline đã publish (mặc định bản mới nhất) với model hiện tại, hoặc hai model bất kỳ ở CLI. `baselineModel(dir, version)` kiểm checksum trước khi dùng, baseline bị sửa tay thì từ chối.

### Code

- Engine: `views/index.ts` (V03, V04 trong `VIEW_IDS`, `projectViews` theo thứ tự V01…V06), `docs/sad.ts`, `diff/index.ts` (`diffModels`, `renderDiff`, `parseModelForDiff`, type `ModelElementDiff` vì `ElementDiff` đã có trong changeset.ts), `governance/baseline.ts` `baselineModel`.
- CLI: `archi view --view V03|V04`; `archi diff <model> [--baseline <n> | --with <model>] [--baselines <dir>] [--all] [--format json]`, exit 0 giống nhau / 1 khác / 2 sai cú pháp hoặc chưa có baseline.
- BFF: `GET /api/workspaces/:ws/diff[?baseline=n]` (quyền `model.read`; chưa có baseline → 404). Repository `baselineModel`, `ModelService.diff`, `DiffDto`, mapper `toDiffDto`.
- UI: tab V03, V04 ở bước 4; G3 có nút "So sánh" mỗi baseline, hiện bảng thay đổi so với model hiện tại.
- Test: `engine/test/diff.test.ts` 3/3; `docs.test.ts` thêm test V03, V04 và tra view theo key thay vì vị trí; BFF thêm assert diff trong test baseline; CLI 33/33. `pnpm build && pnpm test` 326 + CLI qua.

### Còn hạn chế

- Diff chỉ so trường cấp một (ví dụ cả mảng `attributes` của DataEntity hiện là một trường đổi).
- Chưa có diff view dạng sơ đồ (tô màu thêm/sửa/xoá trên Mermaid); mới là bảng.
- UI chưa thử trên trình duyệt.

### Kế tiếp

Mục 6: project metadata (owner, scope, trạng thái).

---

## 2026-11-14 — Mục 4: Xác thực và phân quyền theo vai trò (xong)

### Quyết định thiết kế

- Vai trò và quyền lấy đúng tên trong MODEL-SPECIFICATION: `ProjectRole` (project_owner, architect = SA, reviewer, approver, model_steward, viewer), `Permission` (source.read … audit.read), `ProjectAccessGrant` → `members[]` trong `governance.yaml` (`id`, `roles`, `permissions?` bổ sung, `expires_at?`, `granted_by?`).
- Hai chế độ để không phá workspace cũ:
  - Không có `members`: chế độ cũ. Ai cũng đọc, đề xuất, apply được; chỉ approver mới duyệt hoặc publish.
  - Có `members`: RBAC, mặc định từ chối. Người không có trong danh sách, hoặc có quyền đã hết hạn, không làm được gì.
- Bảng quyền (`ROLE_PERMISSIONS` trong `governance/access.ts`):
  - architect và model_steward: ingest, edit, propose; không duyệt.
  - reviewer: change.review.
  - approver: review, baseline.approve, baseline.publish.
  - project_owner: đọc, validate, audit.
  - viewer: chỉ model.read.
- AI và công cụ (`NON_HUMAN_ACTOR`) chỉ có tối đa `TOOL_PERMISSIONS` (source.read, model.read, model.validate, change.propose), dù được khai vai trò gì. `governanceProblems` từ chối file khai cho chúng vai trò khác viewer, khai trùng member, `expires_at` hỏng, hoặc không có approver nào.
- `approvers` (danh sách cũ) vẫn tính là vai trò approver; `project_owner` tính là vai trò project_owner.
- Bốn chỗ kiểm `approvers.includes` trong engine (review, baseline, decision, CHG-APPROVAL) chuyển sang `isApprover`, nên grant hết hạn cũng mất quyền duyệt.
- Xác thực BFF bằng bearer token, tuỳ chọn:
  - File `ARCHI_TOKENS_FILE` chứa các dòng `<actor> <sha256-hex>`, tức là chỉ lưu hash, không lưu token gốc.
  - Khi bật: mọi `/api` trừ `/api/health` cần `Authorization: Bearer`. Actor lấy từ token và ghi đè `actor` trong body. Body khai actor khác token thì trả 403.
  - Khi không bật: actor vẫn là tự khai (lấy từ body hoặc header `X-Archi-Actor`). Gửi header Authorization thì trả 401.
- Mỗi route khai `permission` (hàm cho review: submit → change.propose, còn lại → change.review). `server.ts` gọi `authorize` → `GovernanceService.authorize` → `accessProblem` của engine, nên logic không nằm ở BFF. `GET /governance` không cần quyền để người dùng biết mình là ai.

### Code

- Engine: `governance/schema.ts` (ROLES, PERMISSIONS, Member, `approvers` default `[]`, `members?`), `governance/access.ts` (rbacEnabled, grantActive, rolesOf, permissionsOf, isApprover, approverIds, accessProblem, governanceProblems), `loadGovernance` gọi `governanceProblems`.
- CLI: `archi access <model> [--actor] [--format json]` (vai trò, quyền, approver), `archi token new <actor>` (in token một lần cùng dòng cho file tokens).
- BFF:
  - `http/router.ts`: `caller`, `permission`, `takesActor`.
  - `http/server.ts`: resolveCaller và authorize; thêm `Authorization` và `X-Archi-Actor` vào CORS Allow-Headers.
  - `http/tokens.ts`: parseTokens, loadTokens, hashToken.
  - Repository có `governance(ws)`. `GovernanceService.access/authorize`.
  - `GovernanceDto` thêm `rbac`, `members`, `me`, `authenticated`.
  - Env `ARCHI_TOKENS_FILE`.
- UI:
  - `api.setAuth` gửi token hoặc `X-Archi-Actor`. Token lưu trong sessionStorage, không lưu localStorage.
  - Ô "Token (nếu máy chủ bật)" nằm cạnh ô actor.
  - Có dòng hiển thị vai trò và quyền của người đang dùng.
- Test:
  - `engine/test/access.test.ts` 6/6.
  - `bff/test/auth.test.ts` 6/6 (RBAC deny-by-default, token, mismatch, hết hạn).
  - CLI 32/32.
  - `pnpm build && pnpm test` 321/321 qua.

### Còn hạn chế

- Token là cơ chế local, chưa phải SSO. Chưa có xoay vòng token hay thu hồi qua API; muốn thu hồi thì sửa file tokens và khởi động lại BFF.
- UI chưa thử trên trình duyệt, mới qua `tsc`.

### Kế tiếp

Mục 5: view V03, V04; so sánh hai phiên bản model.

---

## 2026-11-14 — Mục 3: Review từng mục trong change set (xong)

### Quyết định thiết kế

- Phán quyết từng mục nằm trong `item_reviews` của change set (tách khỏi `reviews` cấp change set). Bản ghi `IREV-n` gồm `change_id`, `verdict` (accept/reject/clarify), `actor`, `at`, `rationale?`, `change_hash`.
- `change_hash` = sha256 JSON chuẩn hoá của change. Sửa change thì phán quyết cũ hết hiệu lực, mục quay về "pending".
- Mục bị reject vẫn nằm trong file; check và apply bỏ qua nó (`report.skipped`). Mục clarify sinh lỗi CHG-ITEM nên chặn approve. Reject hết mọi mục cũng là lỗi CHG-ITEM.
- `changeSetContentHash` gồm các phán quyết reject/clarify (chỉ khi có), nên thêm reject/clarify sau khi duyệt là mất duyệt; change set cũ không có phán quyết giữ nguyên hash.
- Chỉ phán quyết khi change set `proposed` hoặc `in_review`; actor không phải người bị cấm; reject/clarify cần lý do. Audit `changeset.item.accept|reject|clarify`.

### Code

- Engine: `change/items.ts` (`changeHash`, `itemStatuses`, `rejectedChangeIds`, `blockingVerdicts`), `governance/review.ts` `reviewChangeItem`, schema `ChangeItemReview`, CHG-ITEM trong `change/changeset.ts`. `yaml-edit.ts` sửa lỗi render lại flow sequence thành `[ AS-1 ]`.
- CLI: `archi change item <model> <cs> <change-id> --verdict accept|reject|clarify --actor <id> [--rationale]`, `archi change items <model> <cs> [--format json]`.
- BFF: `POST /api/workspaces/:ws/changesets/:id/items` (`{changeId, verdict, actor, rationale?}` → `{review, previous, changeSet}`); `ChangeDto.item {state, review?}`, `ChangeSetDto.itemReviews`.
- UI bước 4: cột trạng thái từng mục, nút chấp nhận / loại / cần làm rõ trong inspector (dùng chung ô actor + lý do).
- Test: `engine/test/item-review.test.ts` 8/8, CLI 30/30, BFF 21/21. `pnpm build && pnpm test` 307/307 qua.

### Kế tiếp

Mục 4: xác thực và phân quyền tối thiểu theo vai trò.

---

## 2026-11-14 — Mục 2: ADR (xong)

### Quyết định thiết kế

- **ADR không phải entity thứ 14 trong model.** MODEL-SPECIFICATION chốt 13 entity, và nếu ADR nằm trong model thì duyệt ADR sẽ đổi fingerprint, làm mọi change set đang chờ lệch `base_version`. Mỗi ADR là một file `<ws>/decisions/<ADR-id>.yaml`.
- Schema theo `DECISION-LOG.md` (id, title, status, date, decision_maker, context, decision, rationale[], consequences[], supersedes[]), cộng thêm các trường GOVERNANCE.md §7 yêu cầu: options_considered, affected_elements, evidence_ids, change_set_ids, created_by/at, reviews[] như change set.
- Vòng đời: `proposed → accepted | rejected`; `accepted → superseded` chỉ xảy ra khi một ADR mới có `supersedes` được accept.
- Ai được làm gì: giống change set. AI/công cụ chỉ được tạo ADR `proposed`. Accept/reject cần approver trong `governance.yaml`, phải có lý do, không được tự duyệt. Lúc accept, hệ thống lưu content hash; ADR đã accepted mà bị sửa nội dung thì bị đánh dấu không còn hợp lệ.
- Audit: thêm `decision.propose`, `decision.accept`, `decision.reject`, `decision.supersede`.
- SAD: thêm phần "Quyết định kiến trúc", liệt kê ADR theo trạng thái. Manifest ghi hash từng ADR để tài liệu bị đánh dấu cũ khi ADR đổi.
- Baseline: record ghi thêm `decision_ids` (các ADR accepted tại thời điểm publish), đáp ứng FR-07.15.

### Tiến độ

- [x] Engine: schema, load/list, propose/review, kiểm tra tham chiếu, audit
  - `packages/engine/src/governance/decision.ts`: `Decision`, `DecisionDraft`, `decisionContentHash` (bỏ status/decision_maker/date/reviews), `loadDecisions(dir)` (báo file lỗi và tên file ≠ `<id>.yaml`), `checkDecisions(load, elementIds?)` với rule DEC-SCHEMA, DEC-DUP, DEC-REF (lỗi khi accepted/superseded, cảnh báo khi proposed), DEC-RATIONALE, DEC-SUPERSEDE, DEC-APPROVAL; `createDecision` (tự đánh số ADR-001…, ghi `wx`), `decideDecision` (accept/reject; lỗi NOT_FOUND, INVALID_STATE, FORBIDDEN, RATIONALE_REQUIRED, NO_GOVERNANCE, CHECK_FAILED kèm `findings`; lỗi thì khôi phục mọi file).
  - `GovernanceError` có thêm mã `NOT_FOUND`; BFF `toDomainError` ánh xạ sang 404 và chuyển `findings` vào `details`.
  - Test: `packages/engine/test/decision.test.ts`, 6/6 qua (`pnpm vitest run packages/engine/test/decision.test.ts`).
- [x] SAD + manifest
  - `packages/engine/src/docs/adr.ts`: `prepareDecisions` (sắp theo ID, chạy `checkDecisions` một lần), `decisionsSection` (SAD: ADR accepted in đầy đủ, còn lại một bảng; ADR proposed hoặc không hợp lệ được đưa vào "Điểm chưa có bằng chứng"), `renderAdrLog` (ADR.md), `decisionKey(id)` = `Decision:<id>`, `decisionHash` (hash toàn bản ghi, gồm status và reviews).
  - Template `sad.vi.md`: thêm mục 9 "Quyết định kiến trúc (ADR)" (`{{decisions}}`); validation thành mục 10, gaps thành mục 11.
  - `generateDeliverables(model, { decisions })`: có `decisions` thì sinh thêm `ADR.md`; hash ADR nằm trong manifest nên SAD và ADR.md bị đánh dấu cũ khi ADR đổi. Không truyền `decisions` thì như cũ (không có ADR.md).
  - ADR đã accepted nhưng bị sửa sau khi duyệt được in là "KHÔNG HỢP LỆ", không bao giờ in là đã chấp nhận.
  - Test: `packages/engine/test/adr-docs.test.ts` 5/5; engine 247/247.
- [x] Baseline `decision_ids`
  - `BaselineRecord.decision_ids?` (tùy chọn để baseline cũ vẫn đọc được). `publishBaseline(model, { decisionsDir })`: chạy `checkDecisions`, còn lỗi thì CHECK_FAILED kèm `findings`; qua thì ghi ID các ADR accepted, cả vào audit `baseline.publish`.
  - Test trong `decision.test.ts`, 7/7.
- [x] CLI `archi decision ...`
  - `archi decision new <model> --file <draft.yaml> --actor <id>`, `accept|reject <model> <ADR-id> --actor --rationale`, `list|check <model>` (`check` exit 1 khi có lỗi). Thư mục mặc định `<ws>/decisions`, đổi bằng `--decisions`.
  - `archi doc` / `archi status` đọc ADR khi có thư mục `decisions/` (không có thì như cũ); `archi baseline publish` truyền `decisionsDir`.
  - Lỗi GovernanceError có `findings` được in qua `formatDecisionFindings`.
  - Test: `packages/cli/test/cli.test.ts` mục "archi decision"; CLI 29/29.
- [x] BFF endpoint
  - `GET /api/workspaces/:ws/decisions` (`{decisions, findings}`), `GET …/decisions/:id`, `POST …/decisions` (201; body = draft + `actor`), `POST …/decisions/:id/decide` (`{action: accept|reject, actor, rationale?}` → `{decision, superseded}`).
  - Repository: `loadDecisions`, `decisionLog`, `createDecision`, `decideDecision` trên `<ws>/decisions`; `publishBaseline` truyền `decisionsDir`. `generate(model, profile, decisions)` và `DocService` truyền ADR vào SAD.
  - Code: `controllers/decision-controller.ts`, `services/decision-service.ts`, schema `ProposeDecisionBody`/`DecideBody`/`DecisionParams`, DTO `DecisionDto` (có `valid`, `findings`), `DecisionListDto`, `DecideOutcomeDto`; mapper `toDecisionDto`, `toDecisionListDto`.
  - Mã lỗi: FORBIDDEN/NO_GOVERNANCE → 403, INVALID_STATE → 409, RATIONALE_REQUIRED → 400, CHECK_FAILED → 422 (`details.findings`), NOT_FOUND → 404.
  - Test: `bff.test.ts` "proposes and accepts an ADR…" (workspace tổng hợp, không dùng NAPAS); BFF 20/20.
- [x] UI
  - `packages/web/src/api.ts`: type `DecisionDto`, `DecisionListDto`, `DecideOutcomeDto`, `ProposeDecisionBody` (snake_case như YAML), client `decisions`, `proposeDecision`, `decide`.
  - `app.ts`: bước 3 "Phương án & ADR" thay banner "chưa có backend" bằng `decisionsView()`: thống kê theo trạng thái, finding DEC-*, bảng ADR (chọn để xem `decisionPanel`), form đề xuất (tiêu đề, bối cảnh, phương án `tên: tóm tắt` mỗi dòng, quyết định, lý do, hệ quả, phần tử, thay thế). Chấp nhận/Từ chối dùng chung ô actor + lý do, chỉ bật khi ADR `proposed`. Banner nói rõ chưa có skill design-options, không dùng mock data.
  - Sau khi quyết định thì nạp lại ADR, governance (audit) và trạng thái tài liệu (SAD sẽ thành đã cũ).
  - Chưa thử trên trình duyệt; mới qua `tsc`.
- [x] Test: `pnpm build && pnpm test` 297/297 qua (9 file). CLAUDE.md đã thêm mục Phase 6.

### Kế tiếp

Mục 3: review từng mục trong change set (accept/reject/clarify), giữ mục bị từ chối.

---

## 2026-11-14 — Mục 1: Duyệt change set và publish baseline (xong)

Chi tiết trong `CLAUDE.md`, mục Phase 5. Tóm tắt:

- File của workspace: `governance.yaml` (approvers, project_owner, allow_self_approval), `audit.jsonl` (chuỗi hash, append-only), `baselines/<n>.json` (ghi bằng flag `wx`, không ghi đè).
- Apply bắt buộc change set đã `approved`, có review approve, content_hash khớp, và người duyệt là approver.
- CLI: `archi change submit|approve|reject|request-changes`, `archi baseline publish|list|verify`, `archi audit`.
- BFF: `POST …/changesets/:id/review`, `GET …/governance`, `GET|POST …/baselines`, `GET …/baselines/:n/verify`, `GET …/audit`.
- UI: các nút review ở bước 4, G3 có baseline và audit.
- `pnpm build && pnpm test`: 283/283 qua. Chưa commit.
- Còn hạn chế: actor là tên tự khai (chưa có SSO); NAPAS chưa có `governance.yaml` và chưa qua profile approved; chưa có Git tag có ký.

### Lưu ý kỹ thuật

- vitest alias `@sa-agent/engine` vào source, nhưng `tsc` của cli/bff đọc type trong `dist` của engine. Thêm export vào engine thì phải `pnpm --filter @sa-agent/engine build` trước khi type-check cli/bff.
- Sửa file TS thì dùng Edit/Write, không dùng heredoc Python có escape: `\n` bị biến thành xuống dòng thật.
- DTO ở `packages/bff/src/domain/dto.ts` và `packages/web/src/api.ts` phải sửa cùng nhau.
