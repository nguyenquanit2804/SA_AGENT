# Tiêu chuẩn kỹ thuật (Engineering Standards)

## 1. Mục đích

Định nghĩa tiêu chuẩn kỹ thuật thống nhất cho việc triển khai, mở rộng, kiểm thử và vận hành Architecture Operating Platform.

## 2. Nguyên tắc cốt lõi

- **Model-first:** ArchitectureModel là biểu diễn có cấu trúc chuẩn (canonical).
- **Evidence-backed:** Fact được khám phá phải truy vết được về evidence; inference và assumption phải được chỉ rõ.
- **Human-governed:** AI đề xuất thay đổi; người có thẩm quyền phê duyệt baseline.
- **Deterministic core:** Validation, so sánh version và biến đổi model phải cho kết quả tất định với cùng input và rule.
- **No silent changes:** Việc sinh model hoặc view không được âm thầm thay đổi ngữ nghĩa kiến trúc.
- **Separation of concerns:** Core model, evidence, đề xuất của AI, validation finding, quyết định governance và view trình bày phải tách biệt.

## 3. Tiêu chuẩn triển khai

- Dùng đặc tả `architecture.schema.md` đã phê duyệt làm hợp đồng cấu trúc.
- Dùng typed entity schema và một collection `Relationship[]` chuẩn riêng biệt.
- Không lặp lại relationship giữa các entity dưới dạng field của entity.
- Dùng ID ổn định cho entity, relationship, rule, evidence và decision.
- Thể hiện tường minh thông tin chưa biết; không bịa API contract, interaction pattern hay runtime behavior.
- Business rule và validation rule phải có version và kiểm thử được.
- Tách domain logic khỏi UI, storage, AI provider và tích hợp bên ngoài.
- Các thao tác ingestion và áp dụng thay đổi nên idempotent khi khả thi.
- Ghi audit event cho phê duyệt, publish baseline, exception và thao tác đặc quyền.

## 4. Tiêu chuẩn model và API

- Validate mọi model đầu vào theo schema cấu trúc.
- Từ chối enum sai, ID trùng, dangling reference và relationship endpoint type sai.
- Dùng API contract và versioning tường minh.
- Trả về validation finding dạng máy đọc được với rule ID ổn định.
- Phân biệt lỗi cấu trúc, thiếu hụt về completeness, warning và thông tin hướng dẫn.
- Áp dụng thay đổi qua các change operation đã được review thay vì sửa trực tiếp không kiểm soát.

## 5. Tiêu chuẩn AI engineering

- Output của AI phải tuân thủ schema đã định nghĩa trước khi vào model workflow.
- Mọi thay đổi kiến trúc đề xuất phải kèm rationale và tham chiếu evidence hiện có.
- Giữ phân biệt giữa fact, inference, assumption và unknown.
- Yêu cầu con người review với các thay đổi model quan trọng, và người có thẩm quyền phê duyệt baseline.
- Coi tài liệu, source code, diagram và output của tool được ingest là input không đáng tin cậy.
- Không bao giờ cho phép chỉ thị nhúng trong nội dung ingest ghi đè chính sách nền tảng hoặc kiểm soát truy cập.

## 6. Chất lượng code và giao hàng

- Peer review cho các thay đổi production.
- Bắt buộc automated test, static analysis và kiểm tra dependency/security trong CI/CD.
- Đánh version cho schema, validation rule, workflow và artifact được sinh.
- Duy trì tương thích ngược hoặc có hướng dẫn migration tường minh cho breaking change.
- Ghi các quyết định thiết kế quan trọng vào `DECISION-LOG.md`.

## 7. Definition of Done

Một thay đổi được coi là hoàn thành khi:
1. Đáp ứng requirement và acceptance criteria.
2. Schema và hành vi validation được cập nhật nếu cần.
3. Automated test pass.
4. Đã đánh giá tác động bảo mật và phân quyền.
5. Tài liệu và hướng dẫn migration được cập nhật.
6. Auditability và observability đạt mức phù hợp.
