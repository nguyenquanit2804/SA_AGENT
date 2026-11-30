# URD-02 — Architecture Source Ingestion & Evidence Management: Input / Output

> Tương ứng `../R1-CHI-TIET.md` §4 (URD-02) và `../baseline/EVIDENCE-SPECIFICATION.md`.

## 1. Input

| Input | Người/khâu cung cấp | Bắt buộc | Quyền cần | FR |
|---|---|---|---|---|
| File / repo / URI nguồn (document, diagram, spreadsheet, source code, configuration, API spec, database schema, log, other) | Architect | Có | `source.ingest` | FR-02.01 |
| Metadata nguồn: tên, loại, URI, version | Architect hoặc tự nhận diện | Tên + loại bắt buộc | `source.ingest` | FR-02.02 |
| Classification | Architect / chính sách | Có theo chính sách ngân hàng | `source.ingest` | FR-02.02, FR-02.11 |
| `project_id` + `ProjectScope` | URD-01 | Có | — | FR-01.06 |
| Đánh dấu evidence (không liên quan, lỗi thời, mâu thuẫn, cần xác minh) | Architect / Reviewer | Không | `source.ingest` | FR-02.10 |
| Yêu cầu đọc evidence từ discovery | URD-03 | — | `source.read` | FR-02.12 |
| Xem nội dung đã trích xuất, mở lại nguồn của evidence | Architect, Reviewer | — | `source.read` | FR-02.07 |

## 2. Output

| Output | Khâu dùng tiếp | FR |
|---|---|---|
| `SourceArtifact[]` | URD-03, URD-06 (mở nguồn) | FR-02.02, FR-02.08 |
| `EvidenceFragment[]` | URD-03 (`evidence_ids`), URD-06 | FR-02.03, FR-02.04 |
| `IngestionJob` | Workspace (URD-01), Architect | FR-02.05, FR-02.09 |
| `DuplicateFinding[]` | Architect | FR-02.06 |
| `SourceChangeImpact` (evidence bị ảnh hưởng khi nguồn đổi) | URD-03 chạy lại discovery (FR-03.11) | FR-02.08 |
| `EvidenceFlag[]` | URD-03 (loại khỏi input), URD-06 | FR-02.10 |
| `AuditRecord[]` | Audit | FR-02.11 |

## 3. Kiểu dữ liệu

```typescript
// [baseline] EVIDENCE-SPECIFICATION.md §3
type SourceArtifact = {
  id: string;
  project_id: string;
  name: string;
  source_type:
    | "document" | "diagram" | "spreadsheet" | "source_code" | "configuration"
    | "api_specification" | "database_schema" | "log" | "other";
  uri?: string;
  checksum?: string;
  version?: string;
  ingested_at: string;
  classification?: DataClassification;
  metadata?: Record<string, unknown>;
};

// [baseline] EVIDENCE-SPECIFICATION.md §3
type EvidenceFragment = {
  id: string;                    // ổn định (FR-02.04)
  artifact_id: string;
  locator: {
    type: "page" | "section" | "sheet_range" | "code_location"
        | "diagram_region" | "json_path" | "text_span" | "other";
    value: string;
  };
  excerpt?: string;
  content_hash?: string;
};

// [từ FR] FR-02.05 + FR-02.09
type IngestStatus = "queued" | "processing" | "completed" | "failed" | "partially-completed";

type IngestionJob = {
  id: string;
  project_id: string;
  artifact_ids: string[];
  status: IngestStatus;
  errors: ExtractionError[];
  started_at?: string;
  finished_at?: string;
};

type ExtractionError = {
  artifact_id: string;
  kind: "ocr" | "parse" | "extraction" | "unreadable_region";   // FR-02.09
  locator?: EvidenceFragment["locator"];
  message: string;
};

// [từ FR] FR-02.06
type DuplicateFinding = {
  artifact_id: string;
  duplicate_of: string;
  basis: "checksum" | "content_hash" | "other";
};

// [từ FR] FR-02.08
type SourceChangeImpact = {
  artifact_id: string;
  previous_version?: string;
  new_version?: string;
  affected_fragment_ids: string[];
};

// [từ FR] FR-02.10
type EvidenceFlag = {
  fragment_id: string;
  flag: "irrelevant" | "outdated" | "conflicting" | "needs_verification";
  flagged_by: string;
  flagged_at: string;
  note?: string;
};

// [đề xuất] một lần ingest có nội dung khác của một artifact (FR-02.08). Cần Model Steward chốt.
type SourceRevision = {
  artifact_id: string;
  version: string;
  checksum: string;
  ingested_at: string;
  job_id: string;
  fragment_hashes: Record<string, string>;   // fragment id → content_hash, để biết evidence nào đổi
};

// [đề xuất] nội dung <store>/evidence.json (engine `evidence-ops.ts`), tách khỏi model và baseline. Cần Model Steward chốt.
type EvidenceStore = {
  project_id: string;
  artifacts: SourceArtifact[];
  revisions: SourceRevision[];
  fragments: EvidenceFragment[];   // fragment cũ không bị xoá
  jobs: IngestionJob[];
  flags: EvidenceFlag[];           // chỉ ghi thêm
  duplicates: DuplicateFinding[];
  impacts: SourceChangeImpact[];
};
```

## 4. Trạng thái

- `IngestionJob.status`: `queued` → `processing` → `completed` | `failed` | `partially-completed`. `partially-completed` khi còn `ExtractionError` nhưng đã sinh được một phần fragment.
- `SourceArtifact` và `EvidenceFragment` không có field status trong baseline. Đánh dấu evidence đi qua `EvidenceFlag`, không sửa fragment.

## 5. Ràng buộc I/O

- Mỗi fragment phải có `artifact_id` hợp lệ và `locator`; không có locator chính xác thì dùng `type: "other"` và ghi rõ (EVIDENCE-SPECIFICATION §4).
- Classification của fragment, nội dung trích xuất kế thừa từ artifact; không hạ classification khi chưa có đánh giá ủy quyền (SECURITY §4).
- Không lưu secret/credential vào excerpt (SECURITY §8).
- URD-03 chỉ đọc evidence qua interface có kiểm soát, theo `source.read` (FR-02.12).
- Evidence tách biệt khỏi canonical model: URD-02 không ghi vào `ArchitectureModel`.

## 6. Ví dụ pilot NAPAS

```yaml
source_artifact:
  id: SA-EPAY-REPO
  project_id: PRJ-NAPAS-TRANSFER
  name: epayment-service
  source_type: source_code
  uri: git://bank/epayment@a1b2c3
  version: a1b2c3
  ingested_at: "2026-10-02T10:00:00Z"
  classification: confidential
evidence_fragment:
  id: EF-EPAY-0001
  artifact_id: SA-EPAY-REPO
  locator: { type: code_location, value: "PaymentController.java:42-60" }
  excerpt: "@PostMapping(\"/transfers/interbank\") ..."
ingestion_job: { id: IJ-01, project_id: PRJ-NAPAS-TRANSFER, artifact_ids: [SA-EPAY-REPO], status: completed, errors: [] }
```
