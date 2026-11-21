# SA Agent engine: JSON Schema v0.2 và validator

Bước 1–2 của Hướng 2 theo [ADR-023](../architecture_ai_vi/ADR-DE-XUAT.md):
- JSON Schema cho `ArchitectureModel` v0.2.
- Validator TypeScript chạy 61 rule trong [validation-rules.yaml](../architecture_ai_vi/baseline/validation-rules.yaml) theo profile `draft` / `review` / `approved`.

Fixture đầu tiên là [DEMO-KBM/04-model.yaml](../architecture_ai_vi/DEMO-KBM/04-model.yaml). Kết quả của validator khớp với report làm tay [05-validation-report.md](../architecture_ai_vi/DEMO-KBM/05-validation-report.md).

## Chạy

Cần Node 22.

```bash
cd engine
npm install
npm run validate -- --model ../architecture_ai_vi/DEMO-KBM/04-model.yaml --profile review
npm run validate -- --model <file> --profile approved --json          # in ValidationReport dạng JSON
npm run validate -- --model <file> --exceptions <file> --previous <file>
npm test
npm run typecheck
```

Các tham số:
- `--profile`: nếu bỏ trống thì lấy `metadata.lifecycle` của model, nếu model cũng không có thì dùng `draft`.
- `--exceptions`: file YAML chứa danh sách `GovernanceException`, hoặc một object có key `exceptions`.
- `--previous`: model version trước, dùng cho MOD-ID-003.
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

## Rule chưa đánh giá

- VIEW-001..005 cần view input (URD-05), chỉ có model thì chưa kiểm được.
- MOD-ID-003 chỉ chạy khi có `--previous`.

CLI luôn in ra danh sách rule chưa đánh giá để người đọc không hiểu nhầm là các rule đó đã pass.

## Heuristic cần Model Steward chốt

File rule chỉ mô tả các rule dưới đây bằng lời, nên engine phải tự chọn cách hiểu. Cách hiểu hiện tại khớp với report làm tay. Nếu muốn đổi, ghi lại bằng ADR.

- **DATA-004**: một attribute `role: fk` được coi là đã có quan hệ khi DataEntity đó có ít nhất một quan hệ R23 (`relates-to`) mà `relation_name` hoặc tên entity đích khớp với tên cột. Trên KBM rule này ra 4 finding: `DE-AGENT-KB.id_version`, `DE-KNOWLEDGE-BASE.id_owner_manage`, `DE-ACCESS-LOG.user_id`, `DE-CHUNK.kb_id`.
- **DATA-005**: sinh 1 finding cho mỗi DataStore có từ 2 service trở lên `accesses`, và 1 finding cho mỗi service có `accesses` một DataStore nhưng không `owns` DataEntity nào.
- **FLOW-011**: gộp thành 1 finding liệt kê mọi step `condition`. `affected_refs` là các Flow chứa những step đó.

## Ràng buộc

- Validator chỉ đọc model và sinh report. Nó không sửa model và không phê duyệt gì (ADR-005).
- Fixture không được chứa secret, host hay dữ liệu thật.
- Tên type, field, enum và rule ID giữ nguyên tiếng Anh, khớp với `baseline/`.
