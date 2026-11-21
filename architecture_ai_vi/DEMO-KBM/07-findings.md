# Findings — gap, mâu thuẫn, rủi ro

Mục A là phát hiện trong code 4 repo (đầu vào cho SA review, URD-03/06). Mục B là chỗ baseline v0.2 chưa đủ để mô tả hệ thống thật, gặp khi dựng model này.

Mức: **Cao** = sai luồng hoặc rủi ro bảo mật · **TB** = lệch thiết kế, cần chốt · **Thấp** = dọn dẹp.

## A. Phát hiện trong code

| # | Mức | Phát hiện | Evidence / Assertion | Đề xuất |
|---|---|---|---|---|
| A1 | Cao | KNOWLEDGE-SERVICE gọi `FILE-SERVICE /api/v1/internal/documents/*` và `/api/v1/internal/agents/by-knowledge`, nhưng file-service (`e709b8a`) không có controller nào map `/api/v1/internal`. Luồng addFileKnowledge (FL-02) sẽ lỗi ở bước FS-02-03. | EV-051, EV-052; AS-008 | Kiểm tra branch khác của file-service; nếu chưa làm thì bổ sung, rồi thêm capability + R18 cho FS-02-03. |
| A2 | Cao | Path ingestion lệch: KN gọi `POST /api/v1/ingestion/upload`, integration expose `POST /api/v1/retrieval/ingestion/upload`. Feign name phía KN là `INTEGRATION-ENGINE-SERVICE`, còn integration đăng ký Eureka là `RETRIEVAL-SERVICE`. | EV-053, EV-040; AS-009 | Chốt 1 tên service và 1 path; FILE-SERVICE đang dùng đúng path. |
| A3 | Cao | IAM-SERVICE để `anyRequest().permitAll()`. Toàn bộ endpoint users, api-keys, permissions dựa vào Gateway để chặn. Ai gọi thẳng service (bỏ qua Gateway) là dùng được. | EV-035; AS-015 | Xác nhận network policy chỉ cho Gateway gọi vào; tốt hơn là bật auth ở service cho endpoint quản trị. |
| A4 | TB | Knowledge domain tồn tại song song ở FILE-SERVICE (KnowledgeService, entity KNOWLEDGE_*) và KNOWLEDGE-SERVICE. Đã có migration plan nhưng chưa xong. Ingestion đang được kích hoạt từ cả 2 nơi. | EV-025, EV-021, EV-054; AS-017, AS-026 | Chốt mốc xóa phần cũ; trong lúc chờ, model coi SVC-KN là owner. |
| A5 | TB | Bảng trùng tên giữa service: KNOWLEDGE_MANAGEMENT, KNOWLEDGE_MANAGEMENT_DETAIL (FILE, KN, INT), DOCUMENTS (FILE, INT), users (FILE, IAM), roles (FILE, KN). Gợi ý dùng chung 1 DB, nhiều service ghi cùng bảng. | EV-024, EV-047, EV-055, EV-036; AS-018, AS-019 | Xác nhận shared DB hay tách DB; nếu shared, ghi rõ service nào được ghi bảng nào. |
| A6 | TB | `callbackIngestion` cập nhật status document nhưng dòng cập nhật status knowledge bị comment. Trạng thái KB có thể không bao giờ chuyển sau ingestion. | EV-020; AS-012 | Xác nhận ý đồ; nếu KN sở hữu status thì cần đường báo về KN. |
| A7 | TB | Không biết bên nào gọi callback `/api/v1/files/ingestion/response`. Model đang giả định là Ingestion Engine. | EV-003; AS-012 | Hỏi team engine. |
| A8 | TB | Share qua email chỉ validate và lưu bản ghi. Kiểm lại 2026-11-21: không có mail/SMTP client trong cả 5 repo KBM (gồm gateway). | EV-019, EV-065; AS-023 | BA/dev xác nhận có service ngoài KBM gửi mail không; nếu không thì tính năng chưa làm xong. |
| A9 | TB | Integration service có 2 client cùng gọi `/v1/ingestion/upload` (RetrievalEngineClient, IngestionEngineClient) tới 2 base URL khác nhau. | EV-044, EV-045; AS-029 | Giữ 1 client. |
| A10 | Đã giải | Kiểm lại 2026-11-21: topic `/topic/documents/review-quality` **có dùng**: 14 lời gọi `sendStatus` trong `FileService` (review, update file raw) và `FileProcessingAsyncService`. Đã thêm `EVT-REVIEW-QUALITY` + REL-205 (R13) vào model. | EV-015, EV-061, EV-062; AS-005 | Không cần dev trả lời. Subscriber là frontend, cùng gap B2. |
| A11 | Thấp | `EmbeddingServiceClient`, `PreProcessingServiceClient` ở file-service có URL placeholder. Kiểm lại 2026-11-21: chỉ xuất hiện trong Javadoc, không được inject ở đâu. | EV-028, EV-065; AS-024 | Xóa 2 client và Javadoc liên quan. |
| A12 | Thấp | Repo `kbm-integration-service` có artifactId `retrieval-service` và package `iamservice`. Tên lệch dễ gây nhầm khi đọc log, Eureka. | EV-040, EV-060 | Đổi tên cho thống nhất. |
| A13 | TB | Kiểm lại 2026-11-21: `ddl-auto=update` ở 3 service (file, knowledge, integration); IAM `validate` (profile dev `update`). Nếu dùng chung DB (A5), 3 service cùng tự sửa schema các bảng trùng tên. Nâng từ Thấp lên TB vì gắn với A5. | EV-017, EV-066; AS-018 | Chuyển sang migration tool (Flyway/Liquibase), `validate` ở mọi service. |
| A14 | Thấp | Trong `processFileAsync`, nhánh kiểm `isDuplicated` nằm trong khối `else` đã loại trường hợp trùng, nên không chạy được. | EV-008, EV-010 | Dọn code. |
| A15 | Thấp | Deploy là docker compose trên VM qua script; `k8sagent` trong Jenkinsfile chỉ là CI build agent. KN không có script deploy. Không biết script dành cho môi trường nào. | EV-027, EV-038; AS-021, AS-022, AS-028 | Hỏi DevOps topology thật cho từng môi trường. |

## B. Gap của baseline v0.2 (gặp khi dựng model)

| # | Gap | Ảnh hưởng trong demo | Đề xuất cho Model Steward |
|---|---|---|---|
| B1 | FlowStep condition có `outcomes[].transition_to`, đồng thời R22 cũng biểu diễn chuyển bước. Baseline không nói ghi ở đâu, có được ghi cả hai không. | Demo tự đặt quy ước: condition dùng outcomes, R22 chỉ cho bước tuần tự (README). | Chốt một nguồn chân lý; validator kiểm không trùng. |
| B2 | R14 subscribes chỉ cho source Service/System. Frontend (Application) nhận push WebSocket không mô hình được. | EVT-UPLOAD-STATUS không có subscriber; ghi trong description. | Cho phép Application subscribe, hoặc thêm hướng dẫn mô hình push tới client. |
| B3 | R10 owns chỉ cho Service làm owner. Dữ liệu do System bên ngoài sở hữu (chunk ở Retrieval engine) không có cách ghi. | DE-CHUNK không owner → REL-OWN-006, sẽ thành ERROR ở approved. | Cho System làm owner, hoặc cho exception chuẩn cho dữ liệu ngoài phạm vi. |
| B4 | Environment chỉ có `prod`, `dr`. Không có dev/test/uat. | Buộc gán `prod` cho script deploy có thể là dev (AS-022, confidence 0.3). | Mở rộng enum hoặc cho environment tùy chỉnh. |
| B5 | Model không có field đánh dấu entity/relationship là fact, inference hay assumption. Chỉ `DiscoveryAssertion` có `assessment`. | Gateway, Web, 3 engine, topology đều là suy luận nhưng trong model trông như fact; chỉ comment `# as:` cho biết. Validation pass draft mà không phản ánh độ tin cậy. | Thêm liên kết model element → assertion (hoặc `provenance`), để view và validation hiển thị được. |
| B6 | Không có cách nói "nhiều service dùng chung một DataStore vật lý" khác với "mỗi service một schema". | DS-KBM-POSTGRES gộp logic, chờ AS-018. | Hướng dẫn mô hình shared DB; có thể dùng DataStore riêng + topology node chung. |
| B7 | Không có cách mô hình exception flow chung kiểu "mọi lỗi trong bước nào cũng → FAILED". | FL-01 chỉ ghi trong description. | Hướng dẫn dùng R16 role `exception` cho trường hợp này. |
