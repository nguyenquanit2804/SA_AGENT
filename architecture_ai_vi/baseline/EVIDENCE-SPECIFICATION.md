# Đặc tả Evidence

## 1. Mục đích

Định nghĩa cách tài liệu nguồn kiến trúc được ingest, tham chiếu và chuyển thành các assertion kiến trúc có evidence hỗ trợ.

Architecture model là nguồn sự thật cho các fact kiến trúc đã được chấp nhận. Evidence hỗ trợ các fact đó nhưng không tự động làm chúng trở thành đúng.

## 2. Nguyên tắc cốt lõi

- Mỗi fact kiến trúc được khám phá nên tham chiếu evidence khi có evidence.
- Phân biệt fact từ nguồn, suy luận của AI và assumption chưa được giải quyết.
- Không bao giờ bịa ra API, event, callback, tương tác, chi tiết deployment hay quan hệ dữ liệu.
- Thiếu evidence thì phải ghi rõ là unknown.
- Evidence và discovery assertion tách biệt khỏi canonical architecture model.
- Chỉ các thay đổi đã được phê duyệt mới được cập nhật một baseline đã phê duyệt.

## 3. Các kiểu dữ liệu Evidence

```typescript
type SourceArtifact = {
  id: string;
  project_id: string;
  name: string;
  source_type:
    | "document"
    | "diagram"
    | "spreadsheet"
    | "source_code"
    | "configuration"
    | "api_specification"
    | "database_schema"
    | "log"
    | "other";
  uri?: string;
  checksum?: string;
  version?: string;
  ingested_at: string;
  classification?: string;
  metadata?: Record<string, string>;
};

type EvidenceFragment = {
  id: string;
  artifact_id: string;
  locator: {
    type:
      | "page"
      | "section"
      | "sheet_range"
      | "code_location"
      | "diagram_region"
      | "json_path"
      | "text_span"
      | "other";
    value: string;
  };
  excerpt?: string;
  content_hash?: string;
};

type DiscoveryAssertion = {
  id: string;
  project_id: string;
  subject?: EntityRef;
  predicate: string;
  proposed_value: unknown;
  evidence_ids: string[];
  assessment: "fact" | "inference" | "assumption" | "unknown";
  confidence?: number;
  status:
    | "proposed"
    | "accepted"
    | "rejected"
    | "needs_clarification";
  rationale?: string;
  created_at: string;
};
```

`EntityRef` được định nghĩa trong `MODEL-SPECIFICATION.md`.

## 4. Yêu cầu về Evidence

### 4.1 Ingest nguồn

Với mỗi artifact được ingest:

- Gán một artifact ID ổn định.
- Ghi nhận nguồn, version (nếu có), checksum (nếu áp dụng) và thời điểm ingest.
- Giữ artifact gốc hoặc một tham chiếu có quản trị tới nó.
- Áp dụng kiểm soát truy cập và phân loại dữ liệu.
- Phát hiện nội dung trùng lặp khi khả thi.

### 4.2 Vị trí evidence

Evidence nên chỉ ra vị trí nhỏ nhất khả thi trong nguồn hỗ trợ cho assertion, ví dụ một mục tài liệu, vị trí trong code, đường dẫn API, vùng spreadsheet hoặc vùng trên sơ đồ.

Chỉ lưu đoạn trích cần cho review. Tránh sao chép không cần thiết nội dung nhạy cảm từ nguồn.

### 4.3 Phân loại assertion

| Assessment | Ý nghĩa |
|---|---|
| `fact` | Được evidence trích dẫn hỗ trợ trực tiếp |
| `inference` | Suy ra từ evidence nhưng nguồn không nói rõ |
| `assumption` | Được đề xuất để lấp khoảng trống, cần xác nhận |
| `unknown` | Không đủ thông tin để xác định giá trị |

Confidence là tín hiệu để ưu tiên xử lý, không phải bằng chứng đúng hay sự phê duyệt.

### 4.4 Chấp nhận

Một assertion có thể được chấp nhận khi evidence và cách diễn giải của nó đã được review theo chính sách governance của project.

Chấp nhận một assertion không tự động phê duyệt một thay đổi architecture model.

## 5. Độ bao phủ evidence

Workflow discovery nên xác định:

- Entity và relationship của model có evidence hỗ trợ.
- Entity hoặc relationship có evidence chưa đầy đủ.
- Các assertion mâu thuẫn từ các nguồn khác nhau.
- Các inference và assumption cần SA review.
- Các tham chiếu chưa phân giải được và chi tiết không có căn cứ.

Evidence mâu thuẫn phải được đưa ra để giải quyết, không được âm thầm ghi đè.

## 6. Traceability

Mỗi thay đổi model đề xuất nên liên kết tới các assertion ID và evidence ID hỗ trợ nó.

Hệ thống nên hỗ trợ điều hướng:

`Phần tử model → Thay đổi đề xuất → Assertion → Evidence fragment → Source artifact`

Khi không có evidence, phần tử phải được đánh dấu rõ là inferred, assumed hoặc unresolved trong tầng discovery.

## 7. Lưu giữ và bảo mật

Việc lưu giữ evidence, truy cập nguồn, lưu đoạn trích và xóa dữ liệu tuân theo `SECURITY-AND-DATA-GOVERNANCE.md` và các chính sách tổ chức liên quan.

Architecture model không được để lộ nội dung nguồn cho người dùng không có quyền truy cập.

## 8. Tiêu chí nghiệm thu

- Mỗi evidence fragment tham chiếu tới một source artifact tồn tại.
- Mỗi assertion tham chiếu tới các evidence ID tồn tại, khi có cung cấp.
- Phát hiện được các assertion mâu thuẫn.
- Vị trí evidence truy vết được về tài liệu nguồn.
- Chấp nhận evidence và phê duyệt model là hai thao tác riêng biệt.
- Inference và unknown không được trình bày như fact kiến trúc đã xác nhận.
