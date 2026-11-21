# URD-04 — ValidationReport cho MDL-KBM (profile draft)

Chạy tay 61 rule trong `baseline/validation-rules.yaml` trên [04-model.yaml](04-model.yaml). Chưa có JSON Schema chạy máy, nên MOD-SCH-001 là đối chiếu bằng mắt với `baseline/architecture.schema.md`.

## Tóm tắt

| Profile | ERROR | WARNING | INFO | Kết luận |
|---|---|---|---|---|
| draft (đang áp dụng) | 0 | 3 | 7 | Pass. Lưu được ở lifecycle draft. |
| review (dự báo) | 1 | 6 | 3 | Fail. Chưa đưa vào review được. |
| approved (dự báo) | 3 | 4 | 3 | Fail. |

Quy mô model (cập nhật 2026-11-21, thêm EVT-REVIEW-QUALITY + REL-205): 122 entity, 205 relationship, 8 topology node, 5 topology connection. Không có ID trùng, không có dangling reference.

## ValidationFinding[] (draft)

```yaml
validation_report:
  model_id: MDL-KBM
  lifecycle: draft
  passed: true
  findings:
    - { id: VF-001, rule_id: FLOW-002, severity: WARNING, lifecycle: draft,
        message: "FlowStep invoke FS-02-03 không có quan hệ R18.",
        affected_refs: [{ type: FlowStep, id: FS-02-03 }], evidence_ids: [EV-051], exception_id: null }
        # Cố ý: FILE-SERVICE chưa có endpoint /api/v1/internal/* (AS-008). Không bịa capability.
    - { id: VF-002, rule_id: REL-OWN-006, severity: WARNING, lifecycle: draft,
        message: "DataEntity DE-ROLE chưa có owner.",
        affected_refs: [{ type: DataEntity, id: DE-ROLE }], evidence_ids: [EV-024, EV-055], exception_id: null }
    - { id: VF-003, rule_id: REL-OWN-006, severity: WARNING, lifecycle: draft,
        message: "DataEntity DE-CHUNK chưa có owner. Chunk nằm phía Retrieval engine (System), R10 không cho System làm owner.",
        affected_refs: [{ type: DataEntity, id: DE-CHUNK }], evidence_ids: [EV-042, EV-044], exception_id: null }
    - { id: VF-004, rule_id: DATA-004, severity: INFO, lifecycle: draft,
        message: "DE-AGENT-KB.id_version là fk nhưng không có R23 từ DE-KB-VERSION.",
        affected_refs: [{ type: DataEntity, id: DE-AGENT-KB }], evidence_ids: [EV-024], exception_id: null }
    - { id: VF-005, rule_id: DATA-004, severity: INFO, lifecycle: draft,
        message: "DE-ACCESS-LOG.user_id là fk nhưng không có R23 từ DE-USER.",
        affected_refs: [{ type: DataEntity, id: DE-ACCESS-LOG }], evidence_ids: [EV-036], exception_id: null }
    - { id: VF-006, rule_id: DATA-004, severity: INFO, lifecycle: draft,
        message: "DE-CHUNK.kb_id là fk nhưng không có R23 từ DE-KNOWLEDGE-BASE.",
        affected_refs: [{ type: DataEntity, id: DE-CHUNK }], evidence_ids: [EV-042], exception_id: null }
    - { id: VF-007, rule_id: DATA-004, severity: INFO, lifecycle: draft,
        message: "DE-KNOWLEDGE-BASE.id_owner_manage là fk nhưng không có R23 từ DE-USER (users thuộc IAM, KB thuộc KN).",
        affected_refs: [{ type: DataEntity, id: DE-KNOWLEDGE-BASE }], evidence_ids: [EV-055], exception_id: null }
    - { id: VF-008, rule_id: DATA-005, severity: INFO, lifecycle: draft,
        message: "4 service cùng accesses DS-KBM-POSTGRES; bảng trùng tên giữa service. Owner (R10), nơi lưu (R12) và quyền truy cập (R11) đang khác nhau, cần SA xác nhận.",
        affected_refs: [{ type: DataStore, id: DS-KBM-POSTGRES }, { type: DataEntity, id: DE-KNOWLEDGE-BASE }, { type: DataEntity, id: DE-DOCUMENT }],
        evidence_ids: [EV-024, EV-047, EV-055], exception_id: null }
    - { id: VF-009, rule_id: DATA-005, severity: INFO, lifecycle: draft,
        message: "SVC-INT accesses DS-KBM-POSTGRES (access_mode unknown) và map bảng DOCUMENTS/KNOWLEDGE_* nhưng không own entity nào.",
        affected_refs: [{ type: Service, id: SVC-INT }], evidence_ids: [EV-047], exception_id: null }
    - { id: VF-010, rule_id: FLOW-011, severity: INFO, lifecycle: draft,
        message: "5 condition (FS-01-05, FS-01-09, FS-01-11, FS-03-02, FS-03-04) lưu như mô tả, không được thực thi.",
        affected_refs: [{ type: Flow, id: FL-01 }, { type: Flow, id: FL-03 }], evidence_ids: [], exception_id: null }
```

## Kết quả từng rule (draft)

Ký hiệu: ✓ pass · ⚠ có finding · – không áp dụng (model không có phần tử loại đó).

| Nhóm | Rule | Mức draft | Kết quả | Ghi chú |
|---|---|---|---|---|
| ID/schema | MOD-ID-001 | ERROR | ✓ | 122 entity + 205 relationship, không trùng |
| | MOD-ID-002 | ERROR | ✓ | |
| | MOD-ID-003 | ERROR | – | Version đầu, chưa có ID cũ để so |
| | MOD-SCH-001 | ERROR | ✓ | Đối chiếu tay; comment `# ev:` không phải field |
| | MOD-SCH-002 | ERROR | ✓ | Gồm topology `network/gateway/vm/database/storage/other`, connection `route/access` |
| | MOD-REF-001 | ERROR | ✓ | |
| | MOD-REL-001 | ERROR | ✓ | Chỉ dùng R01–R23 trừ R06 |
| | MOD-REL-002 | ERROR | ✓ | |
| | MOD-REL-003 | ERROR | ✓ | |
| Cardinality | REL-CARD-001 | ERROR | ✓ | Max: R10 mỗi DE ≤ 1 owner; R18/R19 mỗi step ≤ 1 |
| | REL-OWN-001 | WARNING | ✓ | APP-KBM-WEB ∈ SYS-KBM |
| | REL-OWN-002 | WARNING | ✓ | 4 service ∈ SYS-KBM |
| | REL-OWN-003 | WARNING | ✓ | 3 data store ∈ SYS-KBM (assumption) |
| | REL-OWN-004 | WARNING | ✓ | |
| | REL-OWN-005 | WARNING | ✓ | 23/23 capability có provider |
| | REL-OWN-006 | WARNING | ⚠ | VF-002, VF-003 |
| | REL-OWN-007 | WARNING | ✓ | |
| | REL-OWN-008 | WARNING | ✓ | 27/27 step có Flow |
| | REL-SELF-001 | ERROR | – | Không có R06 |
| | REL-SELF-002 | ERROR | ✓ | |
| | REL-CYCLE-001 | WARNING | – | Không có R06 |
| | REL-CAP-001 | INFO | ✓ | |
| Interface/dữ liệu | REL-INT-001 | WARNING | ✓ | 23/23 interface có đúng 1 capability |
| | REL-INT-002 | INFO | ✓ | Mọi capability đều có interface |
| | DATA-001 | ERROR | ✓ | |
| | DATA-002 | ERROR | ✓ | |
| | DATA-003 | INFO | ✓ | Không có PK ghép |
| | DATA-004 | INFO | ⚠ | VF-004..VF-007 |
| | DATA-005 | INFO | ⚠ | VF-008, VF-009 |
| Event | EVT-001 | WARNING | ✓ | Mỗi event 1 publisher (3 event) |
| | EVT-002 | ERROR | ✓ | REL-059/060/067/205 |
| | EVT-003 | ERROR | – | Không có wait_for |
| | EVT-004 | INFO | – | Không có step wait |
| Use case/flow | UC-001 | WARNING | ✓ | |
| | UC-002 | WARNING | ✓ | Mỗi UC 1 flow main |
| | UC-003 | WARNING | ✓ | |
| | UC-004 | ERROR | ✓ | ACT-GATEWAY, ACT-INGESTION-ENGINE → System, type system |
| | UC-005 | INFO | – | Chưa có requirement_refs |
| | FLOW-001 | WARNING | ✓ | FL-04 chỉ 1 step |
| | FLOW-002 | WARNING | ⚠ | VF-001 |
| | FLOW-003 | ERROR | ✓ | R18 chỉ trên FS-01-07, FS-02-05, FS-03-01 (invoke) |
| | FLOW-004 | INFO | ✓ | FS-01-06 có R19 |
| | FLOW-005 | WARNING | ✓ | 5 condition, mỗi cái 2 outcome |
| | FLOW-006 | ERROR | ✓ | |
| | FLOW-007 | WARNING | – | Không có parallel |
| | FLOW-008 | WARNING | – | Không có wait |
| | FLOW-009 | ERROR | ✓ | 16 R22 đều cùng flow |
| | FLOW-010 | ERROR | ✓ | |
| | FLOW-011 | INFO | ⚠ | VF-010 |
| Deployment | DEP-001 | ERROR | ✓ | TN-DOCKER-KBM, TN-PG, TN-MINIO, TN-REDIS |
| | DEP-002 | ERROR | – | Không khai replicas |
| | DEP-003 | ERROR | ✓ | |
| | DEP-004 | ERROR | ✓ | Cây sâu tối đa 3 |
| | DEP-005 | ERROR | ✓ | |
| | DEP-006 | ERROR | ✓ | |
| | DEP-007 | INFO | ✓ | Không System nào external (bản thân điều này là assumption AS-011) |
| View | VIEW-001 | ERROR | ✓ | Kiểm trên [06-views.md](06-views.md) |
| | VIEW-002 | WARNING | – | Chưa có chỉnh tay |
| | VIEW-003 | ERROR | ✓ | |
| | VIEW-004 | WARNING | ✓ | |
| | VIEW-005 | ERROR | ✓ | Không lưu trạng thái diff trên entity |

## Dự báo khi chuyển profile

**review**
- ERROR: FLOW-002 (FS-02-03). Gỡ bằng một trong hai: FILE-SERVICE có endpoint internal thật thì thêm capability + R18; hoặc SA xác nhận đây là action chứ không phải invoke.
- WARNING: REL-OWN-006 ×2 (giữ mức WARNING ở review), DATA-004 ×4 (INFO → WARNING).
- INFO: DATA-005, FLOW-011 giữ nguyên.

**approved**
- ERROR: FLOW-002, REL-OWN-006 ×2.
- Ngoài rule: các assertion `needs_clarification` (AS-008, 009, 018, 022, 023, 027; AS-005 và AS-024 đã giải khi kiểm lại 2026-11-21) phải được SA chốt; đặc biệt AS-022 (environment `prod` là assumption, confidence 0.3).

Rule không bắt được nhưng đáng lo: model qua được draft dù khá nhiều phần tử là inference/assumption (Gateway, Web, engine, topology). Validation chỉ kiểm cấu trúc, không kiểm độ tin cậy. Xem [07-findings.md](07-findings.md) mục B.
