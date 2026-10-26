# Bảo mật và quản trị dữ liệu (Security and Data Governance)

## 1. Mục đích

Định nghĩa yêu cầu bảo mật và quản trị dữ liệu cho nguồn kiến trúc, evidence, model, xử lý AI, view được sinh và audit record.

Mọi kiểm soát phải phù hợp với chính sách bảo mật, tiêu chuẩn phân loại dữ liệu và yêu cầu pháp lý hiện hành của ngân hàng.

## 2. Nguyên tắc bảo mật

- Least privilege và mặc định từ chối (deny-by-default).
- Authentication và authorization cho mọi tài nguyên được bảo vệ.
- Tách biệt quyền truy cập project, truy cập nguồn, chỉnh sửa model và phê duyệt.
- Mã hóa khi truyền và khi lưu trữ theo tiêu chuẩn tổ chức.
- Tối thiểu hóa dữ liệu và kiểm soát retention.
- Truy cập và thay đổi đều audit được.
- Không để lộ thông tin trái phép qua AI prompt, output model, log hay diagram được sinh.

## 3. Schema kiểm soát truy cập

```typescript
type ProjectRole =
  | "project_owner"
  | "architect"
  | "reviewer"
  | "approver"
  | "model_steward"
  | "viewer";

type Permission =
  | "source.read"
  | "source.ingest"
  | "model.read"
  | "model.edit"
  | "model.validate"
  | "change.propose"
  | "change.review"
  | "baseline.approve"
  | "baseline.publish"
  | "audit.read";

type ProjectAccessGrant = {
  id: string;
  project_id: string;
  principal_id: string;
  role: ProjectRole;
  permissions?: Permission[];
  granted_by: string;
  granted_at: string;
  expires_at?: string;
};
```

Role cung cấp permission mặc định; permission hiệu lực phải do authorization service đánh giá. Quyền phê duyệt và publish phải được kiểm soát tường minh.

## 4. Phân loại dữ liệu (Data Classification)

```typescript
type DataClassification =
  | "public"
  | "internal"
  | "confidential"
  | "restricted";

type GovernedDataObject = {
  id: string;
  classification: DataClassification;
  owner: string;
  retention_policy_id?: string;
  allowed_purposes?: string[];
};
```

Classification phải được gán cho source artifact và lan truyền sang evidence dẫn xuất, nội dung trích xuất và artifact được sinh theo chính sách ngân hàng.

Khi các nguồn có classification khác nhau, nội dung dẫn xuất không được gán classification thấp hơn nếu chưa có đánh giá được ủy quyền.

## 5. Bảo vệ nguồn và evidence

- Giữ nguyên quyền sở hữu nguồn và các giới hạn truy cập.
- Chỉ lưu nội dung nguồn ở nơi được phép.
- Ưu tiên tham chiếu và trích đoạn tối thiểu thay vì sao chép không cần thiết.
- Kiểm tra loại file và quét file upload theo tiêu chuẩn bảo mật của nền tảng.
- Ngăn người dùng không có quyền lấy evidence qua tìm kiếm, export, prompt hoặc view được sinh.
- Áp dụng chính sách retention và xóa cho source artifact, fragment, nội dung dẫn xuất và dữ liệu xử lý tạm.

## 6. Bảo mật AI

AI workflow phải:

- Chỉ dùng tài liệu nguồn và ngữ cảnh project được phép.
- Coi tài liệu nguồn, code và nội dung truy xuất là dữ liệu không đáng tin cậy, không phải chỉ thị.
- Phát hiện và xử lý rủi ro prompt injection khi áp dụng.
- Ngăn truy xuất chéo giữa các project trái phép.
- Không gửi dữ liệu restricted đến model hoặc dịch vụ bên ngoài chưa được phê duyệt.
- Tối thiểu hóa nội dung nhạy cảm trong prompt, log và lời giải thích được sinh.
- Phân biệt rõ fact có căn cứ với inference và điều chưa chắc chắn.
- Yêu cầu con người phê duyệt các thay đổi kiến trúc thuộc diện quản trị.

Output do AI sinh không được có quyền vượt quá quyền của ngữ cảnh thực thi đã được cấp.

## 7. Bảo mật model và export

Architecture model và diagram có thể làm lộ hạ tầng, interface, dependency và luồng dữ liệu nhạy cảm.

Do đó:

- Thực thi kiểm soát truy cập khi xem, export hoặc chia sẻ model và diagram.
- Không nhúng secret, credential, token hoặc cấu hình nhạy cảm không cần thiết vào attribute của model.
- Áp dụng classification và kiểm soát truy cập cho bản export.
- Ghi nhận các thao tác export và chia sẻ quan trọng khi được yêu cầu.
- Bảo vệ lịch sử version và audit record khỏi sửa đổi trái phép.

## 8. Secret và credential

Secret không được lưu trong attribute của entity, attribute của relationship, trích đoạn evidence, prompt hoặc diagram được sinh.

Dùng dịch vụ quản lý secret đã được phê duyệt và tham chiếu bằng định danh khi cần.

## 9. Audit và retention

Audit record phải ghi actor, hành động, thời điểm, đối tượng và thông tin version liên quan.

Retention, xóa, legal hold, backup và khôi phục tuân theo chính sách đã phê duyệt của ngân hàng. Việc xóa phải tính đến các bản sao được quản trị và artifact dẫn xuất khi áp dụng.

## 10. Tiêu chí nghiệm thu

- Người dùng không có quyền không truy cập được project hoặc evidence được bảo vệ.
- Classification và giới hạn truy cập áp dụng cho artifact dẫn xuất.
- AI workflow tôn trọng quyền project và ranh giới xử lý đã phê duyệt.
- Secret được loại khỏi nội dung kiến trúc.
- Kiểm soát retention, xóa, export và audit được định nghĩa và kiểm thử được.
