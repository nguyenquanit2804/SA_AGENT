# R2 — Kiểu dữ liệu dùng chung

> Dùng lại toàn bộ kiểu của `../R1-IO/00-COMMON-TYPES.md` (`EntityRef`, `RelationshipRef`, `ValidationFinding`, `AuditRecord`, `ProjectRole`, `Permission`, `DataClassification`). File này chỉ thêm kiểu R2 dùng ở nhiều URD.

```typescript
// [baseline] EVIDENCE-SPECIFICATION.md §3 (field assessment của DiscoveryAssertion).
// Cross-URD R2 §3: AI phải phân biệt dữ kiện, inference, assumption và unknown.
type AiAssessment = "fact" | "inference" | "assumption" | "unknown";

// [đề xuất] Trạng thái review chung cho item do AI đề xuất (requirement phân rã, context item,
// finding). Giá trị lấy từ FR-08.10, FR-09.10, FR-12.09.
type ReviewState = "proposed" | "accepted" | "rejected" | "needs_clarification";

// [đề xuất] Ai tạo ra nội dung. FR-08 BR1, FR-12.15: phân biệt nội dung gốc, AI sinh, người nhập tay.
type Origin = "source" | "ai" | "manual";

// [đề xuất] Tham chiếu tới nguồn. Khi đi qua URD-02 thì có artifact_id/fragment_id.
type SourceRef = {
  artifact_id?: string;      // SourceArtifact.id (URD-02)
  fragment_id?: string;      // EvidenceFragment.id (URD-02)
  source_id?: string;        // ID trong hệ thống nguồn, ví dụ "JIRA-123", "REQ-07" (FR-08.03)
  locator?: string;          // dòng/ô/section trong nguồn
};

// [đề xuất] Liên kết truy vết có cấu trúc (Cross-URD R2 §1: không chỉ trong hội thoại AI).
type TraceLink = {
  from: { kind: string; id: string };
  to: { kind: string; id: string };
  relation: string;          // ví dụ "satisfies", "derived_from", "addresses"
};
```

## Permission

R2 không thêm `Permission` mới; ánh xạ như sau [đề xuất]:

| Thao tác | Permission |
|---|---|
| Đọc requirement, context, option, finding, deliverable | `model.read` |
| Ingest requirement | `source.ingest` |
| Sửa requirement, context item, option, data model | `model.edit` |
| Chạy AI phân tích/đề xuất/assessment | `change.propose` |
| Chấp nhận/từ chối item do AI đề xuất, xác nhận finding | `change.review` (chỉ human) |
| Ghi ArchitectureDecision accepted, approve deliverable | `baseline.approve` (chỉ human) |
