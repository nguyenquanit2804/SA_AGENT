# DEMO-KBM — Chạy thử Hướng 1 (thủ công) trên 4 microservice KBM

## Đây là gì

Bản demo "làm bằng tay" quy trình R1 trên project thật `/Users/apple/Desktop/Work/msb/kbm-file-service` (4 repo). Mình đóng vai engine: đọc code, ghi evidence, sinh assertion, dựng `ArchitectureModel` v0.2, tự chạy validation theo `baseline/validation-rules.yaml`, rồi vẽ view theo `baseline/VIEW-SPECIFICATIONS.md`.

Mục đích là cho thấy **output của R1 trông như thế nào** khi input là code thật. Không phải baseline đã phê duyệt.

| Repo | Commit đã đọc | spring.application.name |
|---|---|---|
| kbm-file-service | `e709b8a` (dev) | FILE-SERVICE |
| kbm-iam-service | `ae0b062` (release/1.0.0) | IAM-SERVICE |
| kbm-integration-service | `4cfa244` (release/1.0.0) | RETRIEVAL-SERVICE |
| kbm-knowledge-service | `c3e03d0` (dev) | KNOWLEDGE-SERVICE |

Không sửa gì trong 4 repo. Không chép secret: config chỉ được tham chiếu theo tên key.

## Các file (theo thứ tự dòng chảy R1)

| File | Tương ứng URD | Nội dung |
|---|---|---|
| [01-project.yaml](01-project.yaml) | URD-01 | Project, scope, vai trò |
| [02-sources-evidence.yaml](02-sources-evidence.yaml) | URD-02 | `SourceArtifact[]` + `EvidenceFragment[]` (locator `code_location` = file:line) |
| [03-assertions.yaml](03-assertions.yaml) | URD-03 | `DiscoveryAssertion[]` phân loại fact / inference / assumption / unknown |
| [04-model.yaml](04-model.yaml) | URD-04 | `ArchitectureModel` v0.2, lifecycle `draft` |
| [05-validation-report.md](05-validation-report.md) | URD-04 | Kết quả chạy tay 61 rule, profile draft và dự báo cho review |
| [06-views.md](06-views.md) | URD-05 | V01–V06 bằng Mermaid |
| [07-findings.md](07-findings.md) | URD-03/06 | Gap, mâu thuẫn, rủi ro trong code + gap của chính baseline |

URD-06/07 (review, ChangeSet, publish) không làm: đó là việc của SA/Approver, AI không được tự phê duyệt (ADR-005).

## Quy ước đọc

- ID entity dạng `SVC-FILE`, `CAP-FILE-UPLOAD`, `DE-DOCUMENT`; relationship `REL-nnn`, comment `# R09` ghi mục catalogue tương ứng.
- Mỗi entity/relationship có `# ev:` trỏ về evidence hoặc `# as:` trỏ về assertion. Phần nào là inference/unknown đều ghi rõ.
- Bước condition dùng `outcomes[].transition_to` (field intrinsic); R22 chỉ dùng cho chuyển bước tuần tự, để không ghi trùng một transition hai lần. Đây là quy ước của demo, baseline chưa nói rõ (xem [07-findings.md](07-findings.md) mục B).

## Giới hạn

- Làm thủ công, chưa có engine: validation là tự kiểm, chưa có JSON Schema chạy máy.
- Chỉ đọc code + config + docs trong repo. Không có frontend, API Gateway, các AI engine (Retrieval/Ingestion/Analyst), hạ tầng thật, nên các phần đó là inference hoặc unknown.
- Line number đúng tại commit ở bảng trên; code đổi thì evidence cần ingest lại.
