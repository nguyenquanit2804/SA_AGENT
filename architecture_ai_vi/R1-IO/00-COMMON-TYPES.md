# Kiểu dữ liệu dùng chung cho I/O của R1

> Các URD đều tham chiếu những kiểu dưới đây. Kiểu của entity (System, Service, FlowStep…) không chép lại, xem `../baseline/MODEL-SPECIFICATION.md` §3–§7.

## 1. Tham chiếu

```typescript
// [baseline] MODEL-SPECIFICATION.md §3
type EntityId = string;
type RelationshipId = string;
type ModelVersion = string;

type EntityRef = {
  type: EntityType;   // 1 trong 13 loại
  id: EntityId;
};

// [đề xuất] Baseline nhắc tên nhưng chưa định nghĩa.
// Relationship được định danh bằng ID duy nhất trong Relationship[] (MODEL-SPECIFICATION §8),
// nên tham chiếu chỉ cần ID; catalogue_id giúp đọc nhanh R01–R23.
type RelationshipRef = {
  id: RelationshipId;
  catalogue_id?: string; // "R01" … "R23"
};
```

## 2. Kết quả validation

```typescript
// [từ FR] Trường lấy đúng từ validation-rules.yaml → validation_output.fields
// và FR-04.09 (rule ID, severity, message, entity/relationship bị ảnh hưởng).
type Severity = "ERROR" | "WARNING" | "INFO";        // validation-rules.yaml → severity
type LifecycleProfile = "draft" | "review" | "approved";

type ValidationFinding = {
  id: string;
  rule_id: string;                       // ví dụ "FLOW-006", ID ổn định
  severity: Severity;                    // theo profile đang chạy
  message: string;
  affected_refs: (EntityRef | RelationshipRef)[];
  lifecycle: LifecycleProfile;           // profile đã dùng khi sinh finding
  exception_id?: string;                 // nếu bị bao bởi GovernanceException
  evidence_ids?: string[];
};

// [đề xuất] Gói kết quả 1 lần chạy, để ghi audit (GOVERNANCE §8: "các lần chạy validation và kết quả")
// và để tái lập (ARCHITECTURE §3: cùng input, rule, cấu hình → cùng kết quả).
type ValidationReport = {
  id: string;
  project_id: string;
  model_ref: { model_version?: ModelVersion; change_set_id?: string; model_checksum?: string };
  profile: LifecycleProfile;
  schema_version: string;                // "0.2"
  rules_version: string;                 // validation-rules.yaml → version
  findings: ValidationFinding[];
  passed: boolean;                       // false nếu còn ERROR chưa có exception hợp lệ
  executed_at: string;
  executed_by: string;                   // người hoặc workflow
};
```

**Quy tắc `passed`** (validation-rules.yaml → principles): INFO không làm fail; ERROR làm fail trừ khi có `GovernanceException` `active` khớp `rule_id` và phạm vi; exception không bao được lỗi schema/ID/dangling reference (GOVERNANCE §6).

## 3. Audit

```typescript
// [từ FR] GOVERNANCE §8: "xác định được người thực hiện, hành động, thời điểm, đối tượng và version liên quan".
type AuditRecord = {
  id: string;
  project_id: string;
  actor_id: string;                      // người hoặc AI workflow
  actor_kind: "human" | "ai_workflow" | "system";   // [đề xuất] để chứng minh AI không phê duyệt
  action: string;                        // ví dụ "baseline.publish", "change.review"
  target: { kind: string; id: string };
  related_version?: string;
  rationale?: string;
  occurred_at: string;
};
```

Mọi URD ghi `AuditRecord` khi có thao tác quản trị, quyết định, thay đổi model hoặc baseline (Cross-URD §1).

## 4. Phân quyền

```typescript
// [baseline] SECURITY-AND-DATA-GOVERNANCE.md
type ProjectRole = "project_owner" | "architect" | "reviewer" | "approver" | "model_steward" | "viewer";
type Permission =
  | "source.read" | "source.ingest"
  | "model.read" | "model.edit" | "model.validate"
  | "change.propose" | "change.review"
  | "baseline.approve" | "baseline.publish"
  | "audit.read";
type DataClassification = "public" | "internal" | "confidential" | "restricted";
```

Mỗi bảng Input trong các file URD có cột **Quyền cần**, dùng đúng các giá trị `Permission` trên.
