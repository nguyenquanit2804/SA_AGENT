# SA Agent engine: JSON Schema v0.2, validator, view generator, thao tác model, quản trị baseline, review candidate, nạp nguồn/evidence và discovery

Bước 1–2 và 4 của Hướng 2 theo [ADR-023](../architecture_ai_vi/ADR-DE-XUAT.md):
- JSON Schema cho `ArchitectureModel` v0.2.
- View generator sinh V01–V06 dạng Mermaid theo style MSB, kèm `ViewArtifact` ([URD-05-IO](../architecture_ai_vi/R1-IO/URD-05-IO.md)).
- Validator TypeScript chạy đủ 61 rule trong [validation-rules.yaml](../architecture_ai_vi/baseline/validation-rules.yaml) theo profile `draft` / `review` / `approved`.

Fixture đầu tiên là [DEMO-KBM/04-model.yaml](../architecture_ai_vi/DEMO-KBM/04-model.yaml). Kết quả của validator khớp với report làm tay [05-validation-report.md](../architecture_ai_vi/DEMO-KBM/05-validation-report.md).

## Chạy

Cần Node 22.

```bash
cd engine
npm install
npm run validate -- --model ../architecture_ai_vi/DEMO-KBM/04-model.yaml --profile review
npm run validate -- --model <file> --profile approved --json          # in ValidationReport dạng JSON
npm run validate -- --model <file> --exceptions <file> --previous <file>
npm run validate -- --model <file> --views <dir>                        # kiểm thêm VIEW-001..004 trên view đã lưu
npm run views -- --model <file> --view all --out <dir>                  # sinh .mmd + .view.json
npm run views -- --model <file> --view V05 --flow FL-01                 # in một view ra stdout
npm run views -- --model <file> --check <dir>                           # chỉ kiểm VIEW-001..005
npm run views -- --model <file> --domain payments --status active --out <dir>   # FR-05.04 lọc view
npm run views -- --model <cũ> --compare <mới> [--json]                  # FR-05.12 so sánh view hai model
npm run views -- --store <dir> --from 1 --to 2 --actor <id> [--json]    # FR-05.12 so sánh hai version trong store
npm run model -- diff --from <file> --to <file>                        # FR-04.14
npm run model -- impact --model <file> --changes <changeset.yaml>      # FR-04.11
npm run model -- apply --model <file> --changes <changeset.yaml> --out <file>   # FR-04.05
npm run model -- import --model <file>                                 # FR-04.13
npm run model -- export --model <file> [--format json] [--out <file>]  # FR-04.13
npm run model -- find --model <file> --type Service --name iam --limit 20      # FR-04.03
npm run model -- neighbors --model <file> --id SVC-A                   # FR-04.04
npm run baseline -- init --store <dir> --project PRJ-X --grants <grants.yaml>   # URD-07
npm run baseline -- create --store <dir> --model <file> --actor arch            # FR-07.01
npm run baseline -- propose --store <dir> --changes <changeset.yaml> --actor arch   # FR-07.03/07.10
npm run baseline -- approve --store <dir> --version 2 --decision accept --actor appr  # FR-07.09
npm run baseline -- gate --store <dir> --version 2 [--views <dir>]             # FR-07.08, chỉ kiểm
npm run baseline -- publish --store <dir> --version 2 --actor appr             # FR-07.08/07.15
npm run baseline -- migrate --model <v0.1.yaml> --out <file>                   # FR-07.14
npm run review -- open --store <dir> --package <candidate.yaml> --actor arch     # URD-06
npm run review -- items --store <dir> --candidate CAND-1 --group entities --actor rev   # FR-06.01/06.08
npm run review -- decide --store <dir> --candidate CAND-1 --item PC-1 --decision accept --actor rev   # FR-06.05
npm run review -- validate --store <dir> --candidate CAND-1 --actor arch          # FR-06.07
npm run review -- changeset --store <dir> --candidate CAND-1 --id CS-1 --changes PC-1,PC-2 --actor arch   # FR-06.11
npm run review -- ready --store <dir> --candidate CAND-1 --change-set CS-1 --actor arch   # FR-06.13
npm run review -- serve --store <dir> --port 4317 [--render svg]   # giao diện review URD-06, mở http://127.0.0.1:4317/
npm run source -- ingest --store <dir> --path <file|dir> --classification internal --actor arch   # URD-02
npm run source -- fragments --store <dir> --artifact SA-1 --actor rev            # FR-02.03/02.04
npm run source -- show --store <dir> --fragment EV-1-ab12cd34 --source --actor rev   # FR-02.07
npm run source -- flag --store <dir> --fragment EV-1-ab12cd34 --flag outdated --actor arch   # FR-02.10
npm run source -- impacts --store <dir> --artifact SA-1 --actor rev              # FR-02.08
npm run source -- provide --store <dir> --out <bundle.json> --actor ai.discovery --actor-kind ai_workflow   # FR-02.12
npm run discover -- empty-model --id M-KBM --name KBM --out m.json              # model rỗng cho version đầu
npm run discover -- run --store <dir> --actor ai.discovery --actor-kind ai_workflow [--artifacts SA-1,SA-2] [--no-llm]   # URD-03
npm run discover -- list --store <dir>                                          # FR-03.12
npm run discover -- show --store <dir> --run DR-0001                            # lỗi, cảnh báo, mục bị loại, việc cần người xử lý
npm run project -- create --store <dir> --id PRJ-1 --name … --domain payments --system "Mobile Banking" --member arch:architect --actor po   # URD-01
npm run project -- summary --store <dir> --actor po                             # FR-01.05
npm run project -- status --store <dir> --to on-hold --rationale … --actor po   # FR-01.07
npm run requirement -- ingest --store <dir> --set REQSET-KBM --file ../architecture_ai_vi/DEMO-KBM/r2/requirements.md --name KBM --domain "Knowledge Base" --actor sa   # URD-08
npm run requirement -- analyze --store <dir> --set REQSET-KBM --actor ai.req --actor-kind ai_workflow [--no-llm]   # FR-08.05..08.09
npm run requirement -- export --store <dir> --set REQSET-KBM --what rtm-csv --out rtm.csv --actor sa   # FR-08.14
npm test
npm run typecheck
```

Các tham số:
- `--profile`: nếu bỏ trống thì lấy `metadata.lifecycle` của model, nếu model cũng không có thì dùng `draft`.
- `--exceptions`: file YAML chứa danh sách `GovernanceException`, hoặc một object có key `exceptions`.
- `--previous`: model version trước, dùng cho MOD-ID-003.
- `--views`: thư mục chứa `<tên>.mmd` và `<tên>.view.json` (nếu có).
- `--baseline`: thư mục baseline. Mặc định là `../architecture_ai_vi/baseline`.

Exit code:
- `0`: report pass, tức là không còn ERROR nào chưa có exception active.
- `1`: report fail.
- `2`: sai tham số.

Kết quả trên KBM:

| Profile | ERROR | WARNING | INFO | Kết quả |
|---|---|---|---|---|
| draft | 0 | 3 | 7 | PASS |
| review | 1 | 6 | 3 | FAIL |
| approved | 3 | 4 | 3 | FAIL |

## Cấu trúc

| File | Nội dung |
|---|---|
| `schema/architecture-model.schema.json` | JSON Schema draft 2020-12, `$id` `https://sa-agent.local/schema/architecture-model/0.2`, `additionalProperties: false`. File này được sinh ra, không sửa tay |
| `scripts/gen-schema.ts` | Script sinh schema theo `baseline/MODEL-SPECIFICATION.md`. Sinh lại bằng `npx tsx scripts/gen-schema.ts` |
| `src/types.ts` | Type theo [R1-IO/00-COMMON-TYPES.md](../architecture_ai_vi/R1-IO/00-COMMON-TYPES.md) |
| `src/load.ts` | Đọc YAML, catalogue R01–R23, file rule, exception |
| `src/schema.ts` | Kiểm schema bằng ajv và đổi lỗi ajv sang rule ID |
| `src/rules.ts` | Phần cài đặt của từng rule |
| `src/report.ts` | Dựng `ValidationReport`: gán `VF-xxx`, lấy severity theo profile, áp exception, tính `passed` |
| `src/cli.ts` | CLI `sa-validate` |
| `src/views.ts` | Sinh V01–V06 và `ViewArtifact` |
| `src/view-check.ts` | Kiểm VIEW-001..005 trên view đã lưu |
| `src/views-cli.ts` | CLI `sa-views` |
| `src/model-ops.ts` | Diff, áp dụng change operation, impact, import/export, tìm entity, quan hệ vào/ra (URD-04) |
| `src/model-cli.ts` | CLI `sa-model` |
| `src/baseline-ops.ts` | Version, ChangeSet, phê duyệt, cổng publish, exception, ADR, rollback, audit, migration, lưu store (URD-07) |
| `src/baseline-cli.ts` | CLI `sa-baseline` (danh sách lệnh ở đầu file) |
| `src/review-ops.ts` | Review candidate do AI đề xuất: danh sách, diff, evidence, quyết định, comment, sửa đề xuất, validation lại, mục mở, ChangeSet nháp, gửi review (URD-06) |
| `src/review-cli.ts` | CLI `sa-review` (danh sách lệnh ở đầu file) |
| `src/review-server.ts` | Giao diện review: JSON API bọc `review-ops.ts`/`baseline-ops.ts` trên `node:http`, chỉ bind 127.0.0.1 (`sa-review serve`) |
| `src/evidence-ops.ts` | Nạp nguồn, trích fragment + locator, IngestionJob, trùng checksum, revision nguồn và evidence bị ảnh hưởng, cờ evidence, che secret, gói evidence cho discovery (URD-02) |
| `src/source-cli.ts` | CLI `sa-source` (danh sách lệnh ở đầu file) |
| `src/llm-config.ts`, `src/llm-provider.ts` | Cấu hình mô hình AI (env `SA_LLM_*` + `<store>/llm-config.json`), client Claude API và OpenAI-compatible (model local) |
| `src/discovery-ops.ts` | Discovery: extractor tất định + mô hình AI tuỳ chọn → candidate `ProposedModelChange`/`DiscoveryAssertion`/`DiscoveryIssue` (URD-03) |
| `src/discover-cli.ts` | CLI `sa-discover` (danh sách lệnh ở đầu file) |
| `src/project-ops.ts` | Project, scope, thành viên, trạng thái, template, workspace summary, kiểm liên kết (URD-01) |
| `src/project-cli.ts` | CLI `sa-project` (danh sách lệnh ở đầu file) |
| `src/requirement-ops.ts` | Requirement set: nạp Markdown/CSV/JSON, phân loại, NFR, issue, câu hỏi, review, liên kết, version/diff, catalogue, RTM (URD-08) |
| `src/requirement-cli.ts` | CLI `sa-requirement` (danh sách lệnh ở đầu file) |
| `src/context-ops.ts` | Architecture Context Package: tìm kiếm, khớp requirement với baseline approved, reusable, trùng chức năng, constraint, gap, element chịu tác động, review, stale/rerun (URD-09) |
| `src/context-cli.ts` | CLI `sa-context` (danh sách lệnh ở đầu file) |
| `src/design-ops.ts` | Design workspace: driver, solution option (reuse/extend/create), chấm điểm có trọng số, khả thi, chọn/loại option, ADR, kiểm nhất quán `DES-*`, validate, view, diff, submit thành ReviewCandidate, stale (URD-10) |
| `src/design-cli.ts` | CLI `sa-design` (danh sách lệnh ở đầu file) |
| `src/datamodel-ops.ts` | Data model workspace: entity reuse/extend/new, attribute pk/fk/important, quan hệ R23, issue `DMI-*`, ERD V06 + bố cục, kiểm ERD lệch model, mapping vật lý tuỳ chọn, ADR, diff revision, export, AI đề xuất có kiểm, validate, submit thành ReviewCandidate, stale (URD-11) |
| `src/datamodel-cli.ts` | CLI `sa-datamodel` (danh sách lệnh ở đầu file) |
| `src/assessment-ops.ts` | Assessment run trên version/candidate: coverage requirement, finding rule `ASM-*` + rule R1, AI finding có kiểm, review finding, remediation gắn ProposedModelChange, stale/rerun; deliverable SAD/diagrams/RTM/decision log/ERD theo template, section thủ công, regenerate, submit/approve, export md/mmd/csv (URD-12) |
| `src/assessment-cli.ts` | CLI `sa-assessment` (danh sách lệnh ở đầu file) |
| `src/review-ui.html` | Trang web của giao diện review, chỉ gọi JSON API |
| `examples/kbm-review/` | Demo trên fixture KBM: `grants.yaml`, `candidate.yaml`, `setup.sh` |
| `tests/` | Test regression trên KBM và fixture tổng hợp `fixtures/minimal.yaml` |

## Đổi lỗi schema sang rule ID

| Lỗi ajv | Rule |
|---|---|
| Entity thiếu `id` hoặc `name`, hoặc `id` rỗng | MOD-ID-002 |
| Sai enum ở `attributes[].role` của DataEntity | DATA-001 |
| Sai enum hoặc const ở chỗ khác | MOD-SCH-002 |
| Mọi lỗi còn lại (thiếu field, sai kiểu, có field lạ) | MOD-SCH-001 |

Attribute của relationship được kiểm theo catalogue trong `rules.ts`:
- Thiếu attribute bắt buộc hoặc có key lạ: MOD-SCH-001.
- Giá trị nằm ngoài enum: MOD-SCH-002.

## Exception

Một `GovernanceException` che được một finding khi đủ các điều kiện sau:
- Exception có `status: active` và chưa quá `expires_at`.
- `rule_id` của exception trùng với rule của finding.
- Mọi EntityRef của finding nằm trong `scope` của exception.

Exception không che được các rule sau (GOVERNANCE §6, gate FR-07.08): MOD-ID-*, MOD-SCH-*, MOD-REF-001, EVT-003, DEP-001, DEP-003, DEP-005, FLOW-010.

Finding đã bị che vẫn nằm trong report, kèm `exception_id`.

## View generator

| View | Kiểu Mermaid | Style | Lấy từ model |
|---|---|---|---|
| V01 Application | flowchart TB | msb-architecture-diagrams | System/Application/Component/Service/DataStore theo R01–R04, cạnh R05, R11 |
| V02 Component Integration | flowchart LR | msb-integration-diagrams | R05, R09 (sync nét liền, async nét đứt), R13, R14 |

V02 sinh một bản tổng và một bản `V02-<FlowID>` cho mỗi Flow (cùng số với V05). Bản theo flow chỉ gồm thành phần tham gia flow (source của step, service cung cấp capability qua R18→R07, event R19, entity tham chiếu của actor) và quan hệ R05/R09/R13/R14 giữa chúng.
| V03 Service Capability | flowchart TB | msb-architecture-diagrams | Service gom theo `domain`, capability theo R07, 3 capability/hàng |
| V04 Deployment | flowchart TB | msb-architecture-diagrams | `deployment_topology` lồng theo `parent`, service/data store theo `deployment.targets` |
| V05 Sequence | sequenceDiagram, 1 file/Flow | msb-sequence-diagrams | FlowStep theo R22, condition thành `alt/else`, R18/R19/R20/R21 |
| V06 Logical ERD | erDiagram | màu của msb-architecture-diagrams | DataEntity, attribute pk/fk/important, R23 theo cardinality |

Nguyên tắc:
- Tất định: cùng model cho ra cùng Mermaid. Chỉ dùng relationship hợp lệ, không bịa cạnh. Phần tử không vẽ được sinh cảnh báo VIEW-004.
- Cuối mỗi `.mmd` có bảng `%% @view` / `%% @ref <mermaid id> <Type>:<id>` / `%% @aux`. Bảng này dùng để kiểm view, không sửa tay.
- `model_fingerprint` là sha256 của model sau khi sắp key, nên không phụ thuộc thứ tự key trong file.
- `sync_status`: `synchronized` khi không có cảnh báo, `needs-review` khi có VIEW-004.

Trên KBM: 9 view (V05 có 4 flow). Chỉ V05-FL-02 có 1 cảnh báo VIEW-004 vì FS-02-03 là `invoke` nhưng không có R18.

## Kiểm VIEW-001..005

| Rule | Cách kiểm |
|---|---|
| VIEW-001 | Mọi `@ref` và `element_refs` phải tồn tại trong model, đúng type |
| VIEW-002 | `model_fingerprint` khác model hiện tại, hoặc phần thân khác bản sinh lại |
| VIEW-003 | Sửa tay làm thêm/bớt node, cạnh, message, quan hệ hay attribute so với bản sinh lại (so theo `Type:id`, không theo mermaid id) |
| VIEW-004 | Phần tử Mermaid không có trong bảng ánh xạ, thiếu `@view`, loại diagram lạ, hoặc cảnh báo của generator |
| VIEW-005 | Entity/relationship có field kiểu `diff_status`, `change_kind`; view có class `added/removed/modified`; artifact lưu `ViewDiff` |

Phần model của VIEW-005 luôn chạy. VIEW-001..004 chỉ chạy khi có `--views`.

### Lọc và so sánh view (FR-05.04, FR-05.12)

Bộ lọc: `--domain`, `--system SYS-…`, `--application APP-…`, `--filter-flow FL-…`, `--status active|planned|deprecated`. Mỗi option lặp được (OR trong một chiều, AND giữa các chiều). Lọc chạy trên bản sao model (`src/view-filter.ts`), model gốc không đổi. Giá trị không có trong model thì báo lỗi, exit 2.

So sánh (`src/view-compare.ts`) trả về `ViewComparison { from_version, to_version, filters?, views: ViewDiff[], summary }`. Mỗi view có `status` added/removed/changed/unchanged và từng phần tử có `kind` added/removed/modified/unchanged. Kết quả chỉ in ra, không ghi file view (VIEW-005). Bản `--store` cần quyền `model.read`.

## Thao tác model (URD-04)

| FR | Hàm | Cách làm |
|---|---|---|
| FR-04.14 | `diffModels` | So theo `Type:id` cho entity, `id` cho relationship và topology node, `from->to:type` cho connection, cộng `metadata`. Ra `create`/`update`/`delete` kèm `changed_fields`, và số `unchanged`. Diff chỉ nằm trong bộ nhớ, không ghi lên entity (VIEW-005) |
| FR-04.05 | `applyChanges` | Áp dụng `ArchitectureChange` trên bản sao, theo kiểu tất cả hoặc không có gì. Chặn: create trùng ID, update/delete không thấy target, `before` khác giá trị hiện tại (conflict, VERSIONING §8), đổi ID, thiếu `rationale`/`assertion_ids`/`evidence_ids`, xoá entity hay node mà vẫn còn chỗ trỏ tới (không cascade-delete, VERSIONING §6) |
| FR-04.11 | `analyzeImpact` | Áp dụng thử rồi validate trước và sau. Ra entity và relationship bị ảnh hưởng (gồm cả láng giềng, relationship có `catalogue_id`), view sẽ outdated (view sinh lại có nội dung khác), finding mới, finding được giải |
| FR-04.13 | `importModel` / `exportModel` | Import: chỉ nhận `model_version` có trong `SUPPORTED_SCHEMA_VERSIONS` (hiện là `0.2`), liệt kê field không hỗ trợ theo JSON path, không âm thầm bỏ. Export: YAML/JSON tất định, từ chối model sai schema |
| FR-04.03 | `findEntities` | Lọc theo id/tên (chuỗi con, không phân biệt hoa thường), type, domain, status. Phân trang `offset`/`limit` (mặc định 50) |
| FR-04.04 | `neighborhood` | Quan hệ vào/ra của một entity |

Với `update`, `after` là bản đầy đủ của object, không phải patch. Field nào không có trong `after` sẽ bị bỏ. `sa-model apply` không bao giờ ghi đè file model đầu vào, và cảnh báo khi ChangeSet chưa `approved`. Kết quả apply chỉ là candidate. Publish baseline thuộc URD-07 và cần người phê duyệt (ADR-005).

## Quản trị baseline (URD-07)

Mọi hàm chạy trên một `BaselineStore`. Vi phạm quy tắc thì ném `GovernanceError` (`forbidden`, `not_human`, `invalid_state`, `not_found`, `invalid`, `conflict`, `gate_failed`), CLI trả exit 1.

| FR | Hàm | Cách làm |
|---|---|---|
| FR-07.01/07.02 | `createVersion`, `versionModel` | Version tăng dần `1`, `2`, …, lưu snapshot và `model_checksum`. Không sửa version đã có; `versionModel` trả bản sao |
| FR-07.03/07.05/07.07 | `submitChangeSet`, `reviewChangeSet`, `submitVersion` | ChangeSet áp dụng lên `base_version` → version mới `in_review`. Trạng thái từng change giữ ở `proposal_status` (`in_review` → `accepted`/`rejected` → `applied`) |
| FR-07.04 | `diffModels` (URD-04) | `sa-baseline diff --from --to` |
| FR-07.08 | `publishGate`, `publish` | Validate profile `approved` trên đúng model sẽ publish. Chặn khi: version không `in_review`, ChangeSet chưa `approved`, `parent_version` khác baseline hiện tại, còn ERROR chưa có exception hợp lệ, thiếu accept hoặc còn reject/request_changes, view bắt buộc không `synchronized`. Assertion `assumption`/`unknown` chỉ hiển thị |
| FR-07.09 | `recordApproval` | Chỉ người (`kind: human`) giữ `baseline.approve`. Reject/request_changes cần rationale. Approval của người đã mất quyền không được tính |
| FR-07.10 | `checkConflict` | `base_version` khác baseline approved → `ConflictReport` với ref trùng phần đã đổi. Không tự merge |
| FR-07.11 | `rollback` | Tạo version draft mới mang nội dung version cũ, phải review và publish lại |
| FR-07.12 | `addException`, `revokeException`, `expireExceptions` | Chặn rule trong `NON_EXCEPTABLE`, thiếu scope/rationale/risk_assessment/owner |
| FR-07.06 | `addDecision`, `setDecisionStatus` | `proposed` → `accepted`/`rejected`; accept ADR có `supersedes` thì ADR cũ `superseded` |
| FR-07.13 | `listAudit` | Mọi thao tác ghi `AuditRecord`; đọc cần `audit.read`. `saveStore` chỉ append `audit.jsonl` |
| FR-07.14 | `migrateV01` | Ra `MigrationReport`; model sau migration luôn `lifecycle: draft` |
| FR-07.15 | `publish` | Ghi `BaselineLink` (version, report, ADR accepted, approval) |

Store trên đĩa: `store.json`, `versions/<n>.yaml`, `audit.jsonl`. `saveStore` từ chối ghi đè snapshot của version `approved`/`superseded` và từ chối sửa audit cũ.

Điểm [đề xuất] cần Model Steward chốt: `ROLE_PERMISSIONS` (quyền mặc định theo role), view bắt buộc (mặc định V01–V06, V05 chỉ khi có Flow), định dạng v0.1 cho migration (ghi ở đầu `migrateV01`), vị trí và định dạng store.

## Review workspace (URD-06)

Candidate là một `CandidatePackage` [đề xuất]: `{ id, project_id, base_version, run_id?, assertions, proposed_changes, artifacts?, fragments?, issues? }`. Gói này do `sa-discover run` sinh (`<store>/discovery/candidates/<CAND-id>.json`), hoặc soạn tay dạng YAML/JSON; cả hai mở bằng `sa-review open --package`. Candidate lưu ở `<store>/reviews/<id>.json` cạnh store của `sa-baseline`.

| FR | Hàm | Lệnh `sa-review` | Cách làm |
|---|---|---|---|
| FR-06.01/06.08 | `listItems` | `items [--group] [--status]` | Nhóm theo target: entities, relationships, data, flows, interfaces, topology. Kèm assertion, comment, cờ đã sửa |
| FR-06.02 | `candidateDiff`, `candidateModel` | `diff` | Base version + mọi change chưa `rejected`/`superseded`, so bằng `diffModels` |
| FR-06.03/06.04 | `openEvidence` | `evidence --item` | Fragment + artifact, assessment, confidence (chỉ tham khảo), rationale, issue `conflicting_sources`; báo `evidence_ids` không mở được. Cần `source.read`, ghi audit `evidence.open` |
| FR-06.05 | `decide` | `decide` | Change: accept→`accepted`, reject→`rejected`, request_changes→giữ `in_review`. Assertion: request_changes→`needs_clarification`. Reject/request_changes cần rationale. Chỉ người giữ `change.review` |
| FR-06.06 | `editChange`, `addChange` | `edit --file`, `add --file` | Lưu `ProposalEdit` (bản trước/sau). Change về `in_review`, validation cũ hết hiệu lực. Cần `model.edit` |
| FR-06.07 | `revalidate`, `validationFresh` | `validate [--profile]` | Mặc định profile `review`, tính exception active. Finding gắn vào `validation_findings` của change liên quan. Fresh khi fingerprint model khớp |
| FR-06.09 | `comment` | `comment` | `comment` hoặc `question` trên assertion, change, finding, ChangeSet |
| FR-06.10 | `openItems` | `open-items` | finding, issue, chưa quyết, cần làm rõ, lỗi áp dụng, evidence thiếu, base cũ, validation cũ |
| FR-06.11 | `createChangeSet`, `updateChangeSet` | `changeset [--update]` | Chỉ change `accepted`, mỗi change thuộc tối đa một ChangeSet. Chép nguyên `assertion_ids`/`evidence_ids`/`rationale`. Status `proposed` |
| FR-06.12 | audit của store | `sa-baseline audit` | Action `review.open`, `review.decide`, `review.comment`, `review.question`, `review.edit`, `review.add_change`, `review.validate`, `review.changeset_create`, `review.changeset_update`, `review.ready`, `review.request_discovery`, `evidence.open` |
| FR-06.13 | `markReady`, `requestDiscovery` | `ready [--acknowledge]`, `request-discovery` | Chặn khi ChangeSet lệch change hiện tại, validation cũ, hoặc còn mục mở chưa `--acknowledge`. Gửi qua `submitChangeSet` → ChangeSet và version `in_review`. Không approve, không publish |
| FR-06.14 | `requirePermission` | mọi lệnh | review `change.review`, sửa `model.edit`, ChangeSet `change.propose`. AI workflow không ghi quyết định, không sửa |

Sau khi gửi, status của change do URD-07 quyết (`proposal_status`); `decide`/`edit` trên change đó bị chặn. `saveCandidate` từ chối xoá assertion, proposed change hoặc rút ngắn lịch sử (quyết định, comment, lần sửa, yêu cầu discovery).

Điểm [đề xuất] cần Model Steward chốt: `CandidatePackage`, `ProposalEdit`, `DiscoveryRequest`, `CandidateStatus` (`in_review` / `ready_for_review` / `needs_discovery`), vị trí `reviews/<id>.json`, tên action audit `review.*`.

### Giao diện review (`sa-review serve`)

Chạy demo KBM:

```bash
D=$(mktemp -d)/store
bash examples/kbm-review/setup.sh "$D"         # tạo store (version 1 từ DEMO-KBM, draft) + mở CAND-KBM-1
npm run review -- serve --store "$D" --port 4317
# mở http://127.0.0.1:4317/ rồi chọn vai: sa.rev (reviewer), sa.arch (architect), sa.appr (approver), ai.discovery (AI), guest (viewer)
```

Server không có logic nghiệp vụ riêng. Quyền, validation, trạng thái đều do engine quyết. Lỗi `GovernanceError` đổi sang HTTP: `forbidden`/`not_human` 403, `not_found` 404, `invalid` 400, `invalid_state`/`conflict` 409, `gate_failed` 422. Mỗi request đọc store và candidate từ đĩa rồi lưu lại, giống CLI.

| Method | Route | Việc | FR |
|---|---|---|---|
| GET | `/api/session` | Vai đang chọn, quyền, danh sách principal, nhóm review (trang dùng để khoá nút) | FR-06.14 |
| GET | `/api/candidates`, `/api/c/<id>` | Danh sách candidate; tóm tắt: số change theo status, validation còn mới không, ChangeSet và version | FR-06.01, 06.13 |
| GET | `/api/c/<id>/items?group=` | Change kèm lần sửa, assertion kèm quyết định và comment | FR-06.01, 06.08 |
| GET | `/api/c/<id>/diff`, `/open-items`, `/views` | Diff, mục mở, V01–V06 của model candidate | FR-06.02, 06.10, 06.01 |
| GET | `/api/audit?target=` | Audit project (cần `audit.read`) | FR-06.12 |
| POST | `/api/c/<id>/evidence`, `decide`, `comment`, `edit`, `validate`, `changeset`, `ready`, `request-discovery` | Gọi đúng hàm cùng tên trong `review-ops.ts` | FR-06.03..06.13 |

Danh tính lấy từ header `X-Actor` và `X-Actor-Kind` (`human` | `ai_workflow` | `system`). Đây là chọn vai khi chạy local, không phải xác thực. Bảo vệ: chỉ bind 127.0.0.1, từ chối Host khác `127.0.0.1`/`localhost` (chống DNS rebinding), POST bắt buộc `application/json` (415 nếu khác), body tối đa 1 MB, header `nosniff`, `X-Frame-Options: DENY`, `no-store`.

Sơ đồ: mặc định render bằng mermaid JS trong trình duyệt (pin version); tải không được thì hiện mã `.mmd`. `--render svg` dùng `mmdc` nếu máy đã cài và ghi SVG vào `<store>/reviews/<id>-views/`; chưa cài thì báo và bỏ qua.

## Nguồn và evidence (URD-02)

Evidence lưu ở `<store>/evidence.json` (`EvidenceStore` [đề xuất]), cạnh store của `sa-baseline`, tách khỏi model và baseline. `evidence-ops.ts` không đọc hay ghi `ArchitectureModel`.

| FR | Hàm | Lệnh `sa-source` | Cách làm |
|---|---|---|---|
| 02.01 | `ingest`, `inferSourceType` | `ingest --path` | File hoặc thư mục (mỗi file một artifact, bỏ `.git`, `node_modules`, symlink; tối đa 2000 file, 5 MB/file). Chỉ định dạng text. PDF, ảnh, Office ghi `ExtractionError` (`ocr`/`extraction`), R1 chưa hỗ trợ |
| 02.02 | `ingest` | `ingest`, `list` | `SourceArtifact` đủ id, project, tên, `source_type`, uri, version, checksum `sha256:`, `ingested_at`, classification |
| 02.03 | `extract` | `fragments` | Markdown: `section` theo đường heading `A > B`; YAML/JSON: `json_path` tới cấp 2; CSV/TSV: `sheet_range` 50 dòng; SQL: `code_location` mỗi câu lệnh; code/log: `code_location`/`text_span` theo khối dòng |
| 02.04 | `fragmentId` | | `EV-<artifact>-<sha8 của locator>`: nạp lại cùng vị trí giữ nguyên ID |
| 02.05, 02.09 | `ingest` | `jobs` | `IngestionJob` queued → processing → completed / partially-completed / failed, kèm `errors` |
| 02.06 | `ingest` | `ingest` | Trùng checksum với artifact khác hoặc trùng đoạn nội dung → `DuplicateFinding`. Checksum trùng không có nghĩa nội dung đúng |
| 02.07 | `readFragment` | `show [--source]` | Cần `source.read`, ghi audit `evidence.read`; `--source` đọc lại file theo uri và báo nếu checksum đã khác |
| 02.08 | `ingest`, `artifactImpacts`, `referencingItems` | `impacts` | Cùng checksum → không tạo revision. Khác → `SourceRevision` mới + `SourceChangeImpact` liệt kê fragment đổi/mất, và assertion/change trong `reviews/` đang dùng chúng |
| 02.10 | `flagEvidence` | `flag` | Cờ chỉ ghi thêm, không sửa fragment; cần `source.ingest` |
| 02.11 | `ingest`, `saveEvidence` | | Quyền `source.ingest`/`source.read`, classification không hạ được khi nạp lại, `retention_policy_id` trong metadata, audit mọi thao tác. `saveEvidence` từ chối sửa/xoá lịch sử |
| 02.12 | `provideEvidence` | `provide --out` | Cần `source.read`; mặc định bỏ fragment cũ, fragment cờ `irrelevant`/`outdated`, fragment trên `confidential`; gói kèm `UNTRUSTED_NOTICE` và ghi audit |

Nội dung nguồn là dữ liệu không tin cậy. Câu giống chỉ thị cho AI chỉ được gắn cờ `needs_verification`, không làm đổi gì. Secret (password/token/key, private key PEM, credential trong URL, AWS key) bị che trong excerpt; tham chiếu `${VAR}` giữ nguyên.

## Discovery (URD-03)

`runDiscovery` đọc evidence qua `provideEvidence` (URD-02), không ghi model hay baseline. Kết quả là một `CandidatePackage` mở được bằng `sa-review open` (URD-06). Run lưu ở `<store>/discovery/<run id>.json`, candidate ở `<store>/discovery/candidates/<CAND-id>.json` [đề xuất].

| FR | Cách làm |
|---|---|
| 03.01, 03.13 | Phạm vi: toàn project, `--artifacts`, hoặc lọc theo `--refs`. Mô hình AI theo `llm-config` (provider `none` = chỉ tất định) |
| 03.02–03.04 | Extractor tất định: docker-compose → Service/DataStore + R11 `accesses`; SQL → DataEntity + R23 `relates-to`; OpenAPI → Interface. Mô hình AI đề xuất thêm entity/relationship từ tài liệu, kể cả UseCase/Flow/FlowStep |
| 03.05–03.07 | Mỗi assertion có `evidence_ids`; không có evidence → `unknown`/`assumption`, status `needs_clarification`. Tên không có trong evidence trích dẫn → hạ `fact` xuống `inference`. `confidence` chỉ là thông tin phụ |
| 03.08, 03.09 | `DiscoveryIssue`: `conflicting_sources` (khác model hiện tại → change `update`), `duplicate_description`, `unclear_relationship`, `missing_owner`, `unclear_endpoint`, `missing_flow_step`, `missing_interface_info` |
| 03.10 | Output chỉ là `ProposedModelChange` status `proposed`; `s.versions` không đổi |
| 03.11 | Chạy lại: change trùng run trước bị bỏ (`skipped_previous`), entity đã có trong model không đổi bị bỏ (`skipped_existing`), change cùng target khác giá trị → bản cũ `superseded` |
| 03.12 | `DiscoveryRun.status` queued/running/completed/failed/needs_human_input, `progress`, `errors`, `warnings`, `human_actions_required` |
| 03.14 | `reproducibility`: schema `$id`, rules version, catalogue version, `ai_config` (workflow, model, tham số, `policy_sha256`; không có key) |

Kiểm output của mô hình AI: entity/relationship sai loại, sai endpoint R01–R23, thiếu thuộc tính bắt buộc, sai enum, sai schema, evidence không nằm trong gói đã gửi đều bị loại và ghi vào `rejected_items`. Interface/Event không có tên trong evidence bị loại; `protocol` không có trong evidence bị bỏ. Policy cố định, evidence bọc trong `<evidence>` và đánh dấu không tin cậy; câu giống chỉ thị → cảnh báo và run `needs_human_input`. Fragment trên `max_classification` của cấu hình không được gửi cho mô hình. Mô hình lỗi → giữ kết quả tất định, run `needs_human_input`. Candidate qua structural validation trước khi vào review.

## Project và workspace (URD-01)

`createProject` tạo store mới cùng `<store>/project.json` [đề xuất] (thông tin project + scope). Thành viên là `ProjectAccessGrant` trong `store.json`, dùng chung `ROLE_PERMISSIONS` của URD-07. Quản trị project (update, member-*, status) cần người có grant `project_owner` [đề xuất, cần ADR vì baseline chưa có permission quản trị project].

| FR | Cách làm |
|---|---|
| 01.01, 01.02 | `create` / `show` / `update`; ID khớp `[A-Za-z0-9][A-Za-z0-9._-]*`, cần name, domain, owner; AI không tạo được project |
| 01.03 | `scope`: systems, applications, business_flows, environments, limits; cần ít nhất một ranh giới ngoài `limits`; tên chỉ là ranh giới, không sinh entity |
| 01.04 | `member-add` / `member-revoke` / `members`; thu hồi đặt `expires_at`, giữ grant; luôn còn một `project_owner`; AI không nhận `baseline.approve`/`publish` |
| 01.05, 01.06 | `summary` tổng hợp lúc đọc từ evidence, discovery, version, review, baseline; `links` báo tài nguyên mang `project_id` khác |
| 01.07 | `status`: active ↔ on-hold, active → completed → archived; archived chỉ còn đọc; không đụng version/approval |
| 01.08 | audit `project.create`, `project.update`, `project.scope.update`, `project.member.add`/`revoke`, `project.status` |
| 01.09 | `template-export` ghi template từ project; `create --template` lấy giá trị thiếu từ template |

## Requirement (URD-08)

Requirement set lưu ở `<store>/requirements/<set-id>.json` [đề xuất]; audit ghi vào `store.json` như R1. Quyền: đọc `model.read`, nạp `source.ingest`, sửa/thêm `model.edit`, chạy AI `change.propose`, review `change.review` (chỉ human).

| FR | Cách làm |
|---|---|
| 08.01..08.04 | `ingest`: Markdown (`- ID: [tag] [priority: X] [owner: Y] text`, heading `##` là domain), CSV (`--map key=cột`), JSON; giữ `SourceRef` tới file/dòng |
| 08.05..08.09 | `analyze`: phân loại, tách NFR có số đo, issue (ambiguous/incomplete/conflict/duplicate/unverifiable), quan hệ, câu hỏi CQ/AQ. Phần tất định luôn chạy; AI tuỳ chọn, item AI `proposed`, output AI sai schema bị loại |
| 08.10 | `review` / `edit` / `add` / `issue-*` / `answer`; NFR chưa định lượng không đặt `commitment` được (BR5) |
| 08.11 | `link` tới evidence, use case, element (kiểm có trong baseline approved), decision, tiêu chí kiểm |
| 08.12 | `commit` tạo version; nạp lại tạo version mới kèm diff và liên kết bị ảnh hưởng; không sửa version cũ |
| 08.13 | `query` lọc theo type, priority, domain, status, completeness, origin, NFR category, text |
| 08.14 | `export --what catalogue|rtm-csv|rtm-md`, không ghi đè file có sẵn |

## Context (URD-09)

Package lưu ở `<store>/context/<id>.json` [đề xuất]; audit ghi vào `audit.jsonl` của store chính. Chỉ đọc baseline approved của các project mà actor có `model.read` (store chính và các `--source <dir>`); project không đọc được bị bỏ qua, không hiện trong kết quả, kể cả số lượng. Không ghi gì vào store nguồn. Quyền: dựng package `change.propose` (thêm `model.edit` khi nạp constraint cấu hình), review/thêm/confirm `change.review` (chỉ human).

| FR | Cách làm |
|---|---|
| 09.01 | `build --req/--domain-scope/--use-case/--system`; scope rỗng bị từ chối; requirement `rejected` không vào scope |
| 09.02 | `search --text [--type] [--project]`: entity, relationship, view |
| 09.03, BR3 | `confirmed` qua `UseCase.requirement_refs` hoặc `RequirementLink` (đi theo use case → flow → step → service/capability/data); `inferred` theo tên hoặc quan hệ provides/exposed-by; `search_hit` khi chỉ khớp từ khoá |
| 09.04, BR4 | item giữ `ref.id` và `source_project_id`; element deprecated/retired/planned có `reusable: false` |
| 09.05 | `overlap_with` khi cùng requirement nhưng khác project hoặc khác service cung cấp; `calls/publishes/subscribes` thành integration, `accesses` thành dependency |
| 09.06, BR7 | constraint từ ADR accepted (bắt buộc), ADR proposed (gợi ý), exception active, requirement `constraint`, `--constraints <file.json>` |
| 09.07, BR2 | gap `not_found` ghi "chưa tìm thấy", `needs_verification`, `unmapped_capability`, `unclear_dependency` |
| 09.08, 09.09 | `show`: requirement set version, baseline version, `model_checksum`, `via`, `confidence`, hạn chế |
| 09.10 | `review --items --to`, `add --ref|--rel` (item tay `accepted`), `confirm` (không còn item proposed) |
| 09.11 | element được chọn và element gọi tới/subscribe chúng |
| 09.12 | `check` đánh dấu `stale` khi requirement set hoặc baseline đổi; `rerun` dựng package mới, giữ item tay và quyết định reject |

Khớp theo tên (cặp âm tiết + từ dài, có danh sách từ dừng) là heuristic [đề xuất], cần Model Steward chốt.

## Design (URD-10)

Workspace lưu ở `<store>/design/<id>.json` [đề xuất]; audit ghi vào `audit.jsonl` của store chính. Không ghi baseline: option là change trên bản sao model, chỉ vào baseline khi qua review (URD-06) và approval/publish (URD-07). Chỉ human được chọn/loại option, xác nhận điểm, ghi khả thi, submit; AI workflow bị chặn `not_human`.

| FR | Cách làm |
|---|---|
| 10.01 | `create --set --context`: cần requirement set và context `confirmed`; base là baseline approved (không có thì greenfield) |
| 10.02 | driver tự rút từ requirement, NFR, constraint, gap, dependency (`proposed`); `driver --items --to` để review, `driver --kind --text` thêm tay |
| 10.03, BR9 | `propose`: option tất định (reuse context item) + AI tuỳ chọn (`--no-llm` để tắt); output AI sai schema bị loại; nếu chỉ ra một option thì ghi hạn chế |
| 10.04..10.07, 10.09 | `add --file option.json`: element có `disposition` reuse/extend/create, requirement, rationale, `after`; assumptions, unresolved, dependencies, pros/cons/risks |
| 10.08, BR4 | `criteria` đặt tiêu chí + trọng số (tổng 1); `score` (AI chỉ là gợi ý), `confirm-score` (human); tổng có trọng số kèm độ phủ |
| BR3 | `feasibility --level unproven|analysed|evidenced` |
| 10.10, BR5 | `decision`: ghi ADR `proposed` vào decision log R1 (`addDecision`); accept là việc của approver |
| 10.11, 10.15 | change của option chạy qua `applyChanges` + validate profile `draft`; ERROR chặn lưu |
| 10.12 | `views --out`: sinh V01–V06 từ model của option, không ghi đè file có sẵn |
| 10.13 | `validate`: rule `DES-REUSE-001` (trùng asset reusable), `DES-BASE-001` (sửa element baseline, kèm impact) và các `DES-*` khác |
| 10.14 | `edit` tạo revision mới, giữ lịch sử; `diff --left OPT@rev --right OPT@rev` |
| 10.16 | `submit`: option `selected` đã validate → `ReviewCandidate` `RC-<ws>-<opt>-R<rev>` ở `reviews/`; workspace `submitted`, không sửa được nữa |
| BR7 | `check` đánh dấu `stale` khi requirement set, context hoặc baseline đổi |

Rule `DES-*`, trọng số mặc định và luật tính điểm là [đề xuất], cần Model Steward chốt.

## Data model (URD-11)

Workspace lưu ở `<store>/datamodel/<id>.json` [đề xuất]; audit ghi vào `audit.jsonl` của store chính. Không ghi baseline: entity/quan hệ là change trên bản sao model, chỉ vào baseline khi qua review (URD-06) và approval/publish (URD-07). AI chỉ tạo item `origin: ai`, `status: proposed`; review item cần human có `change.review`.

| FR | Cách làm |
|---|---|
| 11.01, 11.02 | `create --set --context [--design DW-… --option OPT-…] [--concepts "a|b"]`: option phải `selected`; DataEntity trong context khớp scope và có trong base → entity `mode: reuse` (giữ ID, BR8) |
| 11.03..11.05 | `propose`: concept chưa khớp → entity tối thiểu (tất định) + AI tuỳ chọn (`--no-llm` để tắt); output AI sai shape bị loại, trùng tên chỉ cảnh báo; output không phải JSON → `bad_response`. `entity add`, `relation add` thêm tay |
| 11.06, 11.09 | `issues`: `duplicate_attribute` (DATA-002), `invalid_role` (DATA-001), `missing_pk`, `fk_unresolved` (DATA-004), `relation_incomplete`, `self_relation`, `same_name_attribute`, `duplicate_entity` |
| 11.07 | `erd [--entities a,b] [--workspace-only] [--out f.mmd]`: V06 từ model của workspace, không ghi đè file |
| 11.08 | `entity edit/remove`, `relation edit/remove` (human, tạo revision mới; sửa entity reuse → `extend`); `layout --file` chỉ đổi bố cục, không đổi revision |
| 11.09 | `sync --file erd.mmd`: so ERD với model, lệch → issue `model_mismatch` |
| 11.10, 11.11 | `physical --to on` (human) rồi `mapping --file`: entity → DataStore có sẵn; field vật lý (column type, index, partition…) bị từ chối (BR5) |
| 11.12 | rationale, assumptions, evidence trên từng item; `decision` ghi ADR `proposed` |
| 11.13 | `diff --from base|N --to N` |
| 11.14 | `export [--scope accepted] [--out f.json]`: data entity, data store, relationship + ERD |
| 11.15 | `start-review` (người có `model.edit`), `review --items --to` (người có `change.review`, loại cần `--note`), `validate` (profile `review` trên phần accepted), `submit` → `RC-<ws>-R<rev>` ở `reviews/`. Gate: validation đúng revision + fingerprint, không còn issue ERROR hay `MOD-SCH/ID/REF` ERROR |
| stale | `check`: requirement set, context, baseline approved hoặc option đổi → `stale` |

Id `DM-NNN`, `REL-<ws>-NNN`, `PM-NNN`, `DMI-NNN` và các field `owner_service`, `history`, `validation`, `candidate_id`, `scope_requirement_ids` là [đề xuất], cần Model Steward chốt.

## Assessment & Deliverable (URD-12)

Lưu ở `<store>/assessment/ASM-NNN.json`, `<store>/deliverables/DLV-NNN.json`, tiêu chí ở `<store>/assessment-criteria.json` [đề xuất]; audit ghi vào `audit.jsonl`. Assessment không sửa model, không ghi baseline. AI chỉ tạo finding `origin: ai`, `status: proposed`; review finding cần human có `change.review`, duyệt deliverable cần human có `baseline.approve`.

| FR | Cách làm |
|---|---|
| 12.01 | `run --set --target version:<V>\|candidate:<RC-…> [--context --design --datamodel --decisions] [--no-llm]` (cần `change.propose`) |
| 12.02, 12.03 | coverage từng requirement: `covered`/`not_covered`/`unknown` kèm nguồn (`use_case_refs`, `option_element`, link) và element; NFR, constraint, assumption từ context |
| 12.04, 12.06 | `criteria show\|set`: criterion `ASM-FUNC/TRACE/COMP/SEC/PERF/SCAL/OPS/DATA/INT-001`, kind `rule`/`checklist`; rule R1 chạy qua `validate()`. Dimension không có criterion (mặc định `resilience`) ghi vào `dimensions_skipped` và limitation "Chưa đánh giá" |
| 12.05, 12.07 | finding có `rule_id`, `dimension`, `severity`, `rationale`, `targets`, `requirement_ids`; gap, dependency chưa rõ, interface chưa xác định, mâu thuẫn `conflicts_with`. `finding add --file` thêm tay (dimension phải nằm trong `dimensions_checked`) |
| 12.08 | `remediation --finding --description [--changes CHG-…]`: change id phải có trong candidate |
| 12.09 | `finding review --action confirm\|adjust\|reject\|needs_expert` (reject cần `--note`) |
| 12.10..12.12 | `deliverable generate --kind sad\|diagrams\|rtm\|decision_log\|data_model --set --target [--run ASM-…]`: SAD có section scope, context, options, components, interactions, data, deployment, NFR; mỗi deliverable ghi model version/fingerprint, requirement set version, assessment, decisions. `--run` phải đánh giá cùng target |
| 12.13 | `check` (assessment) và `deliverable check`: model, requirement set hoặc assessment đổi → `stale` |
| 12.14 | `deliverable export --format md\|mmd\|csv [--out]`, không ghi đè file có sẵn |
| 12.15, 12.16 | `deliverable manual --section --file` đánh dấu section thủ công; `deliverable regenerate` giữ section thủ công, cảnh báo khi nguồn đã đổi; `rerun [--new-id]` chạy lại assessment |
| duyệt | `deliverable submit` (draft → in_review) → `deliverable approve` (human, `baseline.approve`) |

Id `ASM-NNN`, `AF-NNN`, `DLV-NNN`, template id `TPL-<KIND>-v1`, các field `stale_reasons`, `rerun_of`, `approved_by` là [đề xuất], cần Model Steward chốt.

## Luồng R1 đầu-cuối (Cross-URD)

Mọi lệnh dùng chung một thư mục store `$D`. Test [tests/e2e.test.ts](tests/e2e.test.ts) chạy đúng luồng này bằng API.

| Bước | Lệnh | Vai | Kết quả |
|---|---|---|---|
| 1. Project + scope (URD-01) | `npm run project -- create --store "$D" --id PRJ-1 … --member arch:architect --member rev:reviewer --member appr:approver --actor po` | project_owner | `project.json`, grant trong `store.json`, project `active` |
| 2. Nạp nguồn (URD-02) | `npm run source -- ingest --store "$D" --path <dir> --classification internal --actor arch` | architect | `SourceArtifact`, `EvidenceFragment`, `IngestionJob` `completed` |
| 3. Version đầu | `npm run discover -- empty-model --id M-1 --name … --out m.json` rồi `npm run baseline -- create --store "$D" --model m.json --actor arch` | architect | version 1 `draft` |
| 4. Discovery (URD-03) | `npm run discover -- run --store "$D" --actor ai.discovery --actor-kind ai_workflow` | AI workflow | `DiscoveryRun` `completed`, candidate `proposed` |
| 5. Review + sửa + validate (URD-06/04) | `npm run review -- open …`, `decide`, `add`, `edit`, `validate --profile approved` | reviewer, architect | `ReviewItemDecision`, không còn ERROR |
| 6. ChangeSet + gửi review | `npm run review -- changeset … --id CS-1 --changes …` rồi `ready --change-set CS-1` | architect | version mới `in_review`, candidate `ready_for_review` |
| 7. View (URD-05) | `npm run views -- --model <model> --view all --out <dir>` | architect | `.mmd` + `.view.json`, `sync_status` `synchronized` |
| 8. Review, approve, publish (URD-07) | `npm run baseline -- review --change-set CS-1 --decision approve --actor rev`, `approve --version 2 --decision accept --actor appr`, `publish --version 2 --actor appr` | reviewer, approver | version 2 `approved`, ChangeSet `applied`, `BaselineLink` |
| 9. Truy vết | `npm run trace -- --store "$D" --id <SA-…\|EV-…\|PC-…\|CS-…\|2\|SVC-…> --actor arch [--json]` | có `model.read` | chuỗi phía trước và phía sau |

`trace` ([src/trace-ops.ts](src/trace-ops.ts)) nhận id của mọi mắt xích, kể cả id entity/relationship trong model, và trả chuỗi Source Artifact → Evidence → Discovery Run/Assertion → ProposedModelChange → ReviewItemDecision → ChangeSet → Version → ApprovalRecord → BaselineLink. Chỉ đọc, ghi audit `trace.read`. Người không có `source.read` chỉ thấy id của artifact/fragment (`withheld`); excerpt không bao giờ được trả. Kiểu `TraceNode`/`TraceEdge`/`TraceResult` là [đề xuất].

Mỗi lifecycle có field trạng thái riêng, đổi một cái không kéo theo cái khác: `ProjectFile.project.status`, `IngestionJob.status`, `DiscoveryRun.status`, `DiscoveryAssertion.status`, `proposal_status[<PC id>]`, `ReviewCandidate.status`, `ChangeSet.status`, `ArchitectureBaselineVersion.status`, `ViewArtifact.sync_status`.

Baseline không đổi được khi không có thẩm quyền: AI workflow bị chặn ở decide/approve/publish (`not_human`); thiếu permission → `forbidden`; version chưa qua review → `gate_failed`; `saveStore` từ chối sửa snapshot approved/superseded hoặc sửa audit (`invalid_state`).

## Rule chưa đánh giá

- VIEW-001..004 khi không truyền `--views`.
- MOD-ID-003 khi không truyền `--previous`.

CLI luôn in ra danh sách rule chưa đánh giá để người đọc không hiểu nhầm là các rule đó đã pass.

## Heuristic cần Model Steward chốt

File rule chỉ mô tả các rule dưới đây bằng lời, nên engine phải tự chọn cách hiểu. Cách hiểu hiện tại khớp với report làm tay. Nếu muốn đổi, ghi lại bằng ADR.

- **DATA-004**: một attribute `role: fk` được coi là đã có quan hệ khi DataEntity đó có ít nhất một quan hệ R23 (`relates-to`) mà `relation_name` hoặc tên entity đích khớp với tên cột. Trên KBM rule này ra 4 finding: `DE-AGENT-KB.id_version`, `DE-KNOWLEDGE-BASE.id_owner_manage`, `DE-ACCESS-LOG.user_id`, `DE-CHUNK.kb_id`.
- **DATA-005**: sinh 1 finding cho mỗi DataStore có từ 2 service trở lên `accesses`, và 1 finding cho mỗi service có `accesses` một DataStore nhưng không `owns` DataEntity nào.
- **FLOW-011**: gộp thành 1 finding liệt kê mọi step `condition`. `affected_refs` là các Flow chứa những step đó.

## Ràng buộc

- Validator và view generator chỉ đọc model. `sa-model apply` chỉ ghi ra file candidate mới. Chỉ `sa-baseline approve/publish` với actor là người có quyền mới phê duyệt; AI workflow luôn bị chặn (ADR-005).
- Fixture không được chứa secret, host hay dữ liệu thật.
- Tên type, field, enum và rule ID giữ nguyên tiếng Anh, khớp với `baseline/`.
