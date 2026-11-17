# Tài liệu Kiến trúc Giải pháp (SAD) — KBM

> **Quick RE: tài liệu do công cụ và AI tự sinh, CHƯA có người duyệt.** Nội dung suy ra từ mã nguồn và tài liệu đầu vào; mục là suy luận (inference) hoặc giả định (assumption) cần SA kiểm tra trước khi dùng. Không phải model chính thức của dự án.


> Tài liệu được sinh tự động từ Architecture Model bằng `archi doc`. Không sửa trực tiếp file này:
> hãy sửa model rồi sinh lại. Mọi nội dung chỉ phản ánh những gì model ghi nhận; chỗ nào model
> chưa có thì ghi "Chưa có bằng chứng".

## 1. Thông tin tài liệu

| Thuộc tính | Giá trị |
| --- | --- |
| Model | KBM (kbm) |
| Mô tả | — |
| Chủ sở hữu | — |
| Lifecycle | draft |
| Phiên bản model (fingerprint) | `5c1c260fda41` |
| Kiểm tra model | KHÔNG ĐẠT — profile draft, 139 lỗi, 140 cảnh báo, 0 thông tin |

## 2. Bối cảnh và phạm vi

### 2.1. Hệ thống

_Chưa có bằng chứng — model chưa có hệ thống nào._

### 2.2. Tác nhân

_Chưa có bằng chứng — model chưa có tác nhân nào._

### 2.3. Use case

| ID | Tên | Yêu cầu | Tác nhân tham gia |
| --- | --- | --- | --- |
| UC-AP-DUNG-TRI-THUC | Áp dụng tri thức | (chưa gắn yêu cầu) | — |
| UC-CAP-NHAT-TRI-THUC-VA-BO-SUNG-TAI-LIEU | Cập nhật tri thức và bổ sung tài liệu | (chưa gắn yêu cầu) | — |
| UC-CAP-VA-THU-HOI-QUYEN-TRI-THUC-CHO-NGUOI-DUNG | Cấp và thu hồi quyền tri thức cho người dùng | (chưa gắn yêu cầu) | — |
| UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-HOAC-USERNAME | Chia sẻ tài liệu qua email hoặc username | (chưa gắn yêu cầu) | — |
| UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-VA-NHAN-THONG-BAO | Chia sẻ tài liệu qua email và nhận thông báo | (chưa gắn yêu cầu) | — |
| UC-CHIA-SE-VA-PHAN-QUYEN-TAI-LIEU | Chia sẻ và phân quyền tài liệu | (chưa gắn yêu cầu) | — |
| UC-DANG-NHAP | Đăng nhập | (chưa gắn yêu cầu) | — |
| UC-DANH-GIA-CHAT-LUONG-TAI-LIEU-KEM-OCR | Đánh giá chất lượng tài liệu (kèm OCR) | (chưa gắn yêu cầu) | — |
| UC-DAT-CHE-DO-CONG-KHAI-RIENG-TU-CHO-TRI-THUC | Đặt chế độ công khai/riêng tư cho tri thức | (chưa gắn yêu cầu) | — |
| UC-DOI-MAT-KHAU | Đổi mật khẩu | (chưa gắn yêu cầu) | — |
| UC-GAN-KNOWLEDGE-BASE-CHO-AGENT | Gán knowledge base cho agent | (chưa gắn yêu cầu) | — |
| UC-GAN-QUYEN-CHO-NGUOI-DUNG | Gán quyền cho người dùng | (chưa gắn yêu cầu) | — |
| UC-GAN-TAG-PHONG-BAN-VA-LOAI-TAI-LIEU | Gắn tag phòng ban và loại tài liệu | (chưa gắn yêu cầu) | — |
| UC-GO-TAI-LIEU-KHOI-TRI-THUC | Gỡ tài liệu khỏi tri thức | (chưa gắn yêu cầu) | — |
| UC-KIEM-TRA-CHAT-LUONG-TAI-LIEU-REVIEW | Kiểm tra chất lượng tài liệu (review) | (chưa gắn yêu cầu) | — |
| UC-LIEN-KET-AGENT-VOI-KNOWLEDGE-BASE | Liên kết agent với knowledge base | (chưa gắn yêu cầu) | — |
| UC-LIEN-KET-VA-HUY-LIEN-KET-TRI-THUC-VOI-AGENT | Liên kết và huỷ liên kết tri thức với Agent | (chưa gắn yêu cầu) | — |
| UC-NAP-TAI-LIEU-VAO-ENGINE-INGESTION | Nạp tài liệu vào engine (ingestion) | (chưa gắn yêu cầu) | — |
| UC-PHAN-QUYEN-NGUOI-DUNG-TREN-TRI-THUC | Phân quyền người dùng trên tri thức | (chưa gắn yêu cầu) | — |
| UC-QUAN-LY-PHIEN-BAN-KNOWLEDGE-BASE | Quản lý phiên bản knowledge base | (chưa gắn yêu cầu) | — |
| UC-QUAN-LY-VERSION-VA-ROLLBACK-KNOWLEDGE | Quản lý version và rollback knowledge | (chưa gắn yêu cầu) | — |
| UC-RESET-MAT-KHAU-NGUOI-DUNG | Reset mật khẩu người dùng | (chưa gắn yêu cầu) | — |
| UC-TAI-LEN-TAI-LIEU | Tải lên tài liệu | (chưa gắn yêu cầu) | — |
| UC-TAI-XUONG-TAI-LIEU | Tải xuống tài liệu | (chưa gắn yêu cầu) | — |
| UC-TAO-KNOWLEDGE-BASE-TU-TAI-LIEU-DA-TAI-LEN | Tạo knowledge base từ tài liệu đã tải lên | (chưa gắn yêu cầu) | — |
| UC-TAO-TRI-THUC-VA-NAP-TAI-LIEU | Tạo tri thức và nạp tài liệu | (chưa gắn yêu cầu) | — |
| UC-TAO-VA-ROLLBACK-PHIEN-BAN-TRI-THUC | Tạo và rollback phiên bản tri thức | (chưa gắn yêu cầu) | — |
| UC-THU-HOI-QUYEN-NGUOI-DUNG-TREN-TRI-THUC | Thu hồi quyền người dùng trên tri thức | (chưa gắn yêu cầu) | — |
| UC-TIM-KIEM-TRI-THUC-THEO-TU-KHOA | Tìm kiếm tri thức theo từ khoá | (chưa gắn yêu cầu) | — |
| UC-TIM-KIEM-TRI-THUC-TRONG-KNOWLEDGE-BASE | Tìm kiếm tri thức trong knowledge base | (chưa gắn yêu cầu) | — |
| UC-TIM-KIEM-VA-XEM-CHI-TIET-TRI-THUC | Tìm kiếm và xem chi tiết tri thức | (chưa gắn yêu cầu) | — |
| UC-TRA-CUU-DANH-BA-NGUOI-DUNG | Tra cứu danh bạ người dùng | (chưa gắn yêu cầu) | — |
| UC-UPLOAD-TAI-LIEU-VA-THEO-DOI-TIEN-TRINH-REALTIME | Upload tài liệu và theo dõi tiến trình realtime | (chưa gắn yêu cầu) | — |
| UC-UPLOAD-VA-DANH-GIA-CHAT-LUONG-TAI-LIEU | Upload và đánh giá chất lượng tài liệu | (chưa gắn yêu cầu) | — |
| UC-UPLOAD-VA-KIEM-TRA-CHAT-LUONG-TAI-LIEU | Upload và kiểm tra chất lượng tài liệu | (chưa gắn yêu cầu) | — |
| UC-XAC-THUC-REQUEST-CHO-GATEWAY-JWT-API-KEY | Xác thực request cho Gateway (JWT / API Key) | (chưa gắn yêu cầu) | — |
| UC-XEM-CHUNKS-CUA-TAI-LIEU | Xem chunks của tài liệu | (chưa gắn yêu cầu) | — |
| UC-XEM-THONG-BAO-TAI-LIEU-DUOC-CHIA-SE | Xem thông báo tài liệu được chia sẻ | (chưa gắn yêu cầu) | — |

## 3. Kiến trúc ứng dụng

_Chưa có bằng chứng — model chưa có hệ thống nào để vẽ sơ đồ ứng dụng._

### 3.1. Ứng dụng

| ID | Tên | Loại | Thuộc hệ thống | Component |
| --- | --- | --- | --- | --- |
| APP-FILE-SERVICE | file-service | backend | — | — |
| APP-IAM-SERVICE | iam-service | backend | — | — |
| APP-KBM-KNOWLEDGE-SERVICE | kbm-knowledge-service | backend | — | — |
| APP-RETRIEVAL-SERVICE | retrieval-service | backend | — | — |

### 3.2. Service

```mermaid
flowchart TB
  subgraph no_provider["Chưa rõ service cung cấp"]
    n_CAP_2dBAO_2dCAO_2dTONG_2dHOP_2dTRI_2dTHUC_2dVA_2dXUAT_2dEXCEL(["Báo cáo tổng hợp tri thức và xuất Excel"])
    n_CAP_2dCAP_2dNHAT_2dFILE_2dRAW_2dCUA_2dVERSION_2dTAI_2dLIEU(["Cập nhật file raw của version tài liệu"])
    n_CAP_2dCAP_2dNHAT_2dTRANG_2dTHAI_2dHIEU_2dLUC_2dVAN_2dBAN(["Cập nhật trạng thái hiệu lực văn bản"])
    n_CAP_2dCHIA_2dSE_2dTAI_2dLIEU_2dQUA_2dEMAIL_2dHOAC_2dUSERNAME(["Chia sẻ tài liệu qua email hoặc userName"])
    n_CAP_2dCHIA_2dSE_2dTRI_2dTHUC(["Chia sẻ tri thức"])
    n_CAP_2dGETTOTALCHUNKSBYKNOWLEDGEID(["getTotalChunksByKnowledgeId"])
    n_CAP_2dINGESTIONUPLOAD(["ingestionUpload"])
    n_CAP_2dLAY_2dCHI_2dTIET_2dTAI_2dLIEU(["Lấy chi tiết tài liệu"])
    n_CAP_2dLIEN_2dKET_2dHUY_2dLIEN_2dKET_2dKNOWLEDGE_2dBASE_2dVOI_2dAGENT(["Liên kết / huỷ liên kết knowledge base với agent"])
    n_CAP_2dNHAN_2dCALLBACK_2dVA_2dKIEM_2dTRA_2dTRANG_2dTHAI_2dINGESTION(["Nhận callback và kiểm tra trạng thái ingestion"])
    n_CAP_2dPHAT_2dHIEN_2dTAI_2dLIEU_2dTRUNG_2dLAP_2dTHEO_2dCHECKSUM(["Phát hiện tài liệu trùng lặp theo checksum"])
    n_CAP_2dQUAN_2dLY_2dKNOWLEDGE_2dBASE(["Quản lý knowledge base"])
    n_CAP_2dQUAN_2dLY_2dQUYEN_2dTRUY_2dCAP_2dTAI_2dLIEU(["Quản lý quyền truy cập tài liệu"])
    n_CAP_2dTAI_2dVAN_2dBAN(["Tải văn bản"])
    n_CAP_2dTHAY_2dDOI_2dTRANG_2dTHAI_2dTAI_2dLIEU_2dPUBLIC_2dHET_2dHAN(["Thay đổi trạng thái tài liệu (public/hết hạn)"])
    n_CAP_2dTIM_2dKIEM_2dTRI_2dTHUC(["Tìm kiếm tri thức"])
    n_CAP_2dUPLOAD_2dTAI_2dLIEU_2dLEN_2dOBJECT_2dSTORAGE(["Upload tài liệu lên object storage"])
    n_CAP_2dXEM_2dPREVIEW_2dTAI_2dLIEU(["Xem preview tài liệu"])
    n_CAP_2dXU_2dLY_2dCALLBACK_2dINGESTION_2dVA_2dCHUYEN_2dFILE_2dSANG_2dSTAGING(["Xử lý callback ingestion và chuyển file sang staging"])
  end
  class no_provider unknown
  n_CAP_2dBAO_2dCAO_2dTONG_2dHOP_2dTRI_2dTHUC_2dVA_2dXUAT_2dEXCEL -->|"qua"| n_IF_2dREPORT_2dAPI_2dKBM_2dFILE_2dSERVICE["Report API (kbm-file-service) (rest)"]
  classDef external stroke-dasharray: 5 5
  classDef unknown stroke-dasharray: 2 2,color:#888
```

_Chưa có bằng chứng — model chưa có service nào._

## 4. Tích hợp

```mermaid
flowchart LR
  n_APP_2dFILE_2dSERVICE["file-service"]
  n_APP_2dKBM_2dKNOWLEDGE_2dSERVICE["kbm-knowledge-service"]
  n_APP_2dRETRIEVAL_2dSERVICE["retrieval-service"]
  n_IF_2dAGENT_2dAPI_2dKBM_2dFILE_2dSERVICE["Agent API (kbm-file-service)"]
  n_IF_2dANALYST_2dAPI_2dKBM_2dINTEGRATION_2dSERVICE["Analyst API (kbm-integration-service)"]
  n_IF_2dDOCUMENT_2dAPI_2dKBM_2dFILE_2dSERVICE["Document API (kbm-file-service)"]
  n_IF_2dDOCUMENT_2dAPI_2dKBM_2dINTEGRATION_2dSERVICE["Document API (kbm-integration-service)"]
  n_IF_2dRETRIEVAL_2dAPI_2dKBM_2dINTEGRATION_2dSERVICE["Retrieval API (kbm-integration-service)"]
  n_APP_2dFILE_2dSERVICE -->|"dùng"| n_IF_2dANALYST_2dAPI_2dKBM_2dINTEGRATION_2dSERVICE
  n_APP_2dFILE_2dSERVICE -->|"dùng"| n_IF_2dDOCUMENT_2dAPI_2dKBM_2dINTEGRATION_2dSERVICE
  n_APP_2dFILE_2dSERVICE -->|"dùng"| n_IF_2dRETRIEVAL_2dAPI_2dKBM_2dINTEGRATION_2dSERVICE
  n_APP_2dKBM_2dKNOWLEDGE_2dSERVICE -->|"dùng"| n_IF_2dAGENT_2dAPI_2dKBM_2dFILE_2dSERVICE
  n_APP_2dKBM_2dKNOWLEDGE_2dSERVICE -->|"dùng"| n_IF_2dDOCUMENT_2dAPI_2dKBM_2dFILE_2dSERVICE
  n_APP_2dFILE_2dSERVICE -->|"gọi"| n_APP_2dKBM_2dKNOWLEDGE_2dSERVICE
  n_APP_2dFILE_2dSERVICE -->|"gọi"| n_APP_2dRETRIEVAL_2dSERVICE
  n_APP_2dKBM_2dKNOWLEDGE_2dSERVICE -->|"gọi"| n_APP_2dFILE_2dSERVICE
  classDef external stroke-dasharray: 5 5
  classDef unknown stroke-dasharray: 2 2,color:#888
```

### 4.1. Interface

| ID | Tên | Loại | Protocol | Version | Expose capability |
| --- | --- | --- | --- | --- | --- |
| IF-AGENT-API-KBM-FILE-SERVICE | Agent API (kbm-file-service) | rest | HTTP | — | — |
| IF-ANALYST-API-KBM-INTEGRATION-SERVICE | Analyst API (kbm-integration-service) | rest | HTTP | — | — |
| IF-AUTH-API-KBM-IAM-SERVICE | Auth API (kbm-iam-service) | rest | HTTP | — | — |
| IF-CATEGORY-API-KBM-INTEGRATION-SERVICE | Category API (kbm-integration-service) | rest | HTTP | — | — |
| IF-CONTACT-API-KBM-FILE-SERVICE | Contact API (kbm-file-service) | rest | HTTP | — | — |
| IF-DOCUMENT-API-KBM-FILE-SERVICE | Document API (kbm-file-service) | rest | HTTP | — | — |
| IF-DOCUMENT-API-KBM-INTEGRATION-SERVICE | Document API (kbm-integration-service) | rest | HTTP | — | — |
| IF-FILE-API-KBM-FILE-SERVICE | File API (kbm-file-service) | rest | HTTP | — | — |
| IF-INTERNALAUTH-API-KBM-IAM-SERVICE | InternalAuth API (kbm-iam-service) | rest | HTTP | — | — |
| IF-KNOWLEDGE-API-KBM-FILE-SERVICE | Knowledge API (kbm-file-service) | rest | HTTP | — | — |
| IF-KNOWLEDGE-API-KBM-KNOWLEDGE-SERVICE | Knowledge API (kbm-knowledge-service) | rest | HTTP | — | — |
| IF-KNOWLEDGEBASE-API-KBM-INTEGRATION-SERVICE | KnowledgeBase API (kbm-integration-service) | rest | HTTP | — | — |
| IF-NOTIFICATION-API-KBM-FILE-SERVICE | Notification API (kbm-file-service) | rest | HTTP | — | — |
| IF-PERMISSION-API-KBM-IAM-SERVICE | Permission API (kbm-iam-service) | rest | HTTP | — | — |
| IF-REPORT-API-KBM-FILE-SERVICE | Report API (kbm-file-service) | rest | HTTP | — | Báo cáo tổng hợp tri thức và xuất Excel (CAP-BAO-CAO-TONG-HOP-TRI-THUC-VA-XUAT-EXCEL) |
| IF-RETRIEVAL-API-KBM-INTEGRATION-SERVICE | Retrieval API (kbm-integration-service) | rest | HTTP | — | — |
| IF-USER-API-KBM-IAM-SERVICE | User API (kbm-iam-service) | rest | HTTP | — | — |
| IF-USERKNOWLEDGE-API-KBM-FILE-SERVICE | UserKnowledge API (kbm-file-service) | rest | HTTP | — | — |

### 4.2. Lời gọi đồng bộ / bất đồng bộ

| Quan hệ | Bên gọi | Bên được gọi | Kiểu tương tác | Protocol |
| --- | --- | --- | --- | --- |
| REL-APP-FILE-SERVICE-CALLS-APP-KBM-KNOWLEDGE-SERVICE | file-service (APP-FILE-SERVICE) | kbm-knowledge-service (APP-KBM-KNOWLEDGE-SERVICE) | — | — |
| REL-APP-FILE-SERVICE-CALLS-APP-RETRIEVAL-SERVICE | file-service (APP-FILE-SERVICE) | retrieval-service (APP-RETRIEVAL-SERVICE) | — | — |
| REL-APP-KBM-KNOWLEDGE-SERVICE-CALLS-APP-FILE-SERVICE | kbm-knowledge-service (APP-KBM-KNOWLEDGE-SERVICE) | file-service (APP-FILE-SERVICE) | — | — |

### 4.3. Event

_Chưa có bằng chứng — model chưa có event nào._

## 5. Luồng nghiệp vụ

_Chưa có bằng chứng — model chưa có luồng nghiệp vụ nào._

## 6. Dữ liệu

```mermaid
erDiagram
  n_DE_2dAGENT_2dMANAGEMENT["AGENT_MANAGEMENT"] {
    field id PK
    field id_Knowledge
    field id_version
    field id_agent
    field status
  }
  n_DE_2dAPI_2dKEYS["api_keys"] {
    field id PK
    field created_at
    field expired_at
    field active
    field service
  }
  n_DE_2dCHECKSUM_2dDOCUMENT["CHECKSUM_DOCUMENT"] {
    field id PK
    field id_document
    field code_checksum
    field status
  }
  n_DE_2dDOCUMENT_2dANALYST["DOCUMENT_ANALYST"] {
    field id PK
    field id_raw_change
    field document_analyst
    field total_score
    field semantic_score
    field structure_score
    field retrieval_score
    field safety_score
    field raw_ocr_document
    field status
  }
  n_DE_2dDOCUMENT_2dSHARE["document_share"] {
    field id PK
    field document_id
    field shared_by
    field share_type
    field status
  }
  n_DE_2dDOCUMENT_2dSHARE_2dRECIPIENT["document_share_recipient"] {
    field id PK
    field share_id
    field recipient_email
    field status
    field sent_at
    field error_message
  }
  n_DE_2dDOCUMENTS["DOCUMENTS"] {
    field id PK
    field file_name
    field file_type
    field file_size
    field id_user_owner
    field status
    field approval_status
    field approval_at
    field tag_department
    field tag_document
    field expired_date
    field content_url
    field num_page_document
    field num_document
    field title_document
    field is_expired_date
    field is_public
    field is_deleted
    field trace_id
  }
  n_DE_2dFILE_2dMETADATA["file_metadata"] {
    field id PK
    field name
    field size
    field minio_path
    field owner_id
    field role_access
    field status
    field trace_id
  }
  n_DE_2dKNOWLEDGE["knowledge"] {
    field id PK
    field title
    field content
    field source_url
    field category
    field status
    field created_by
    field created_at
    field updated_at
  }
  n_DE_2dKNOWLEDGE_2dDOCUMENT_2dDETAIL["KNOWLEDGE_DOCUMENT_DETAIL"] {
    field id PK
    field id_knowledge
    field id_document
  }
  n_DE_2dKNOWLEDGE_2dMANAGEMENT["KNOWLEDGE_MANAGEMENT"] {
    field id PK
    field id_owner_manage
    field kb_name
    field kb_description
    field status
    field is_public
    field ownership_unit
  }
  n_DE_2dKNOWLEDGE_2dMANAGEMENT_2dDETAIL["KNOWLEDGE_MANAGEMENT_DETAIL"] {
    field id PK
    field id_knowledge
    field id_document
    field version
    field status
  }
  n_DE_2dKNOWLEDGE_2dVERSION["KNOWLEDGE_VERSION"] {
    field id PK
    field id_knowledge
    field version
    field is_current
    field status
  }
  n_DE_2dKNOWLEDGE_2dVERSION_2dDOCUMENT["knowledge_version_document"] {
    field id PK
    field version_id
    field document_id
  }
  n_DE_2dKNOWLEDGE_2dVERSION_2dDOCUMENT_2dACTION["knowledge_version_document_action"] {
    field id PK
    field version_id
    field document_id
    field action
    field note
  }
  n_DE_2dLOG_2dENTITY["log_entity"] {
    field id PK
    field request_id
    field user_id
    field pod_name
    field url
    field method
    field request_body
    field response_body
    field status
    field duration_ms
    field timestamp
  }
  n_DE_2dPERMISSIONS["permissions"] {
    field id PK
    field name
    field path
    field description
    field method
    field created_at
    field updated_at
  }
  n_DE_2dROLES["roles"] {
    field id PK
    field code
    field name
    field type
  }
  n_DE_2dTAGGING["TAGGING"] {
    field id PK
    field tag_code
    field tag_name
    field tag_type
  }
  n_DE_2dUSER_2dPERMISSION["user_permission"] {
    field id PK
    field user_id FK
    field permission_id FK
    field assigned_at
  }
  n_DE_2dUSER_2dROLE_2dDOCUMENTS_2dDETAIL["user_role_documents_detail"] {
    field id PK
    field id_user
    field id_role
    field id_document
    field status
  }
  n_DE_2dUSER_2dROLE_2dKNOWLEDGE_2dDETAIL["user_role_knowledge_detail"] {
    field id PK
    field id_user
    field id_role
    field id_knowledge
    field status
  }
  n_DE_2dUSERS["users"] {
    field id PK
    field username
    field password
    field email
    field active
    field created_at
    field updated_at
  }
  n_DE_2dVERSION_2dDOCUMENT["VERSION_DOCUMENT"] {
    field id PK
    field id_document
    field id_raw_originl
    field id_raw_change
    field raw_original
    field raw_change
    field file_path
    field version
    field bucket
  }
  n_DE_2dAGENT_2dMANAGEMENT }o..o{ n_DE_2dKNOWLEDGE_2dMANAGEMENT : " (chưa rõ cardinality)"
  n_DE_2dAGENT_2dMANAGEMENT }o..o{ n_DE_2dKNOWLEDGE_2dVERSION : " (chưa rõ cardinality)"
  n_DE_2dAPI_2dKEYS }o..o{ n_DE_2dUSERS : " (chưa rõ cardinality)"
  n_DE_2dCHECKSUM_2dDOCUMENT }o..o{ n_DE_2dDOCUMENTS : " (chưa rõ cardinality)"
  n_DE_2dDOCUMENT_2dANALYST }o..o{ n_DE_2dVERSION_2dDOCUMENT : " (chưa rõ cardinality)"
  n_DE_2dDOCUMENT_2dSHARE_2dRECIPIENT }o..o{ n_DE_2dDOCUMENT_2dSHARE : " (chưa rõ cardinality)"
  n_DE_2dDOCUMENT_2dSHARE_2dRECIPIENT }o..o{ n_DE_2dUSERS : " (chưa rõ cardinality)"
  n_DE_2dDOCUMENT_2dSHARE }o..o{ n_DE_2dDOCUMENTS : " (chưa rõ cardinality)"
  n_DE_2dDOCUMENTS }o..o{ n_DE_2dUSERS : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dDOCUMENT_2dDETAIL }o..o{ n_DE_2dDOCUMENTS : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dDOCUMENT_2dDETAIL }o..o{ n_DE_2dKNOWLEDGE_2dMANAGEMENT : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dMANAGEMENT_2dDETAIL }o..o{ n_DE_2dDOCUMENTS : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dMANAGEMENT_2dDETAIL }o..o{ n_DE_2dKNOWLEDGE_2dMANAGEMENT : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dMANAGEMENT }o..o{ n_DE_2dTAGGING : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dMANAGEMENT }o..o{ n_DE_2dUSERS : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dVERSION_2dDOCUMENT_2dACTION }o..o{ n_DE_2dKNOWLEDGE_2dVERSION : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dVERSION_2dDOCUMENT }o..o{ n_DE_2dDOCUMENTS : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dVERSION_2dDOCUMENT }o..o{ n_DE_2dKNOWLEDGE_2dVERSION : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dVERSION }o..o{ n_DE_2dKNOWLEDGE_2dMANAGEMENT : " (chưa rõ cardinality)"
  n_DE_2dKNOWLEDGE_2dVERSION }o..o{ n_DE_2dUSERS : " (chưa rõ cardinality)"
  n_DE_2dUSER_2dROLE_2dDOCUMENTS_2dDETAIL }o..o{ n_DE_2dDOCUMENTS : " (chưa rõ cardinality)"
  n_DE_2dUSER_2dROLE_2dDOCUMENTS_2dDETAIL }o..o{ n_DE_2dROLES : " (chưa rõ cardinality)"
  n_DE_2dUSER_2dROLE_2dDOCUMENTS_2dDETAIL }o..o{ n_DE_2dUSERS : " (chưa rõ cardinality)"
  n_DE_2dUSER_2dROLE_2dKNOWLEDGE_2dDETAIL }o..o{ n_DE_2dKNOWLEDGE_2dMANAGEMENT : " (chưa rõ cardinality)"
  n_DE_2dUSER_2dROLE_2dKNOWLEDGE_2dDETAIL }o..o{ n_DE_2dROLES : " (chưa rõ cardinality)"
  n_DE_2dUSER_2dROLE_2dKNOWLEDGE_2dDETAIL }o..o{ n_DE_2dUSERS : " (chưa rõ cardinality)"
  n_DE_2dVERSION_2dDOCUMENT }o..o{ n_DE_2dDOCUMENTS : " (chưa rõ cardinality)"
  n_DE_2dUSER_2dPERMISSION }o--|| n_DE_2dPERMISSIONS : "user_permission.permission_id → permissions"
  n_DE_2dUSER_2dPERMISSION }o--|| n_DE_2dUSERS : "user_permission.user_id → users"
```

_ERD logic: không thể hiện kiểu dữ liệu hay schema vật lý._

### 6.1. Thực thể dữ liệu

| ID | Tên | Service sở hữu | Lưu tại | Thuộc tính |
| --- | --- | --- | --- | --- |
| DE-AGENT-MANAGEMENT | AGENT_MANAGEMENT | — | — | id (pk), id_Knowledge, id_version, id_agent, status |
| DE-API-KEYS | api_keys | — | — | id (pk), created_at, expired_at, active, service |
| DE-CHECKSUM-DOCUMENT | CHECKSUM_DOCUMENT | — | — | id (pk), id_document, code_checksum, status |
| DE-DOCUMENT-ANALYST | DOCUMENT_ANALYST | — | — | id (pk), id_raw_change, document_analyst, total_score, semantic_score, structure_score, retrieval_score, safety_score, raw_ocr_document, status |
| DE-DOCUMENT-SHARE | document_share | — | — | id (pk), document_id, shared_by, share_type, status |
| DE-DOCUMENT-SHARE-RECIPIENT | document_share_recipient | — | — | id (pk), share_id, recipient_email, status, sent_at, error_message |
| DE-DOCUMENTS | DOCUMENTS | — | — | id (pk), file_name, file_type, file_size, id_user_owner, status, approval_status, approval_at, tag_department, tag_document, expired_date, content_url, num_page_document, num_document, title_document, is_expired_date, is_public, is_deleted, trace_id |
| DE-FILE-METADATA | file_metadata | — | — | id (pk), name, size, minio_path, owner_id, role_access, status, trace_id |
| DE-KNOWLEDGE | knowledge | — | — | id (pk), title, content, source_url, category, status, created_by, created_at, updated_at |
| DE-KNOWLEDGE-DOCUMENT-DETAIL | KNOWLEDGE_DOCUMENT_DETAIL | — | — | id (pk), id_knowledge, id_document |
| DE-KNOWLEDGE-MANAGEMENT | KNOWLEDGE_MANAGEMENT | — | — | id (pk), id_owner_manage, kb_name, kb_description, status, is_public, ownership_unit |
| DE-KNOWLEDGE-MANAGEMENT-DETAIL | KNOWLEDGE_MANAGEMENT_DETAIL | — | — | id (pk), id_knowledge, id_document, version, status |
| DE-KNOWLEDGE-VERSION | KNOWLEDGE_VERSION | — | — | id (pk), id_knowledge, version, is_current, status |
| DE-KNOWLEDGE-VERSION-DOCUMENT | knowledge_version_document | — | — | id (pk), version_id, document_id |
| DE-KNOWLEDGE-VERSION-DOCUMENT-ACTION | knowledge_version_document_action | — | — | id (pk), version_id, document_id, action, note |
| DE-LOG-ENTITY | log_entity | — | — | id (pk), request_id, user_id, pod_name, url, method, request_body, response_body, status, duration_ms, timestamp |
| DE-PERMISSIONS | permissions | — | — | id (pk), name, path, description, method, created_at, updated_at |
| DE-ROLES | roles | — | — | id (pk), code, name, type |
| DE-TAGGING | TAGGING | — | — | id (pk), tag_code, tag_name, tag_type |
| DE-USER-PERMISSION | user_permission | — | — | id (pk), user_id (fk), permission_id (fk), assigned_at |
| DE-USER-ROLE-DOCUMENTS-DETAIL | user_role_documents_detail | — | — | id (pk), id_user, id_role, id_document, status |
| DE-USER-ROLE-KNOWLEDGE-DETAIL | user_role_knowledge_detail | — | — | id (pk), id_user, id_role, id_knowledge, status |
| DE-USERS | users | — | — | id (pk), username, password, email, active, created_at, updated_at |
| DE-VERSION-DOCUMENT | VERSION_DOCUMENT | — | — | id (pk), id_document, id_raw_originl, id_raw_change, raw_original, raw_change, file_path, version, bucket |

### 6.2. Kho dữ liệu

_Chưa có bằng chứng — model chưa có kho dữ liệu nào._

## 7. Triển khai

### 7.1. Vị trí triển khai

_Chưa có bằng chứng — model chưa có thông tin triển khai nào._

### 7.2. Hạ tầng

_Chưa có bằng chứng — model chưa có topology hạ tầng._

## 8. Truy vết yêu cầu (RTM)

| Yêu cầu | Use case | Flow (vai trò) | Capability | Service | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| (chưa gắn yêu cầu) | Áp dụng tri thức (UC-AP-DUNG-TRI-THUC) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Cập nhật tri thức và bổ sung tài liệu (UC-CAP-NHAT-TRI-THUC-VA-BO-SUNG-TAI-LIEU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Cấp và thu hồi quyền tri thức cho người dùng (UC-CAP-VA-THU-HOI-QUYEN-TRI-THUC-CHO-NGUOI-DUNG) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Chia sẻ tài liệu qua email hoặc username (UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-HOAC-USERNAME) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Chia sẻ tài liệu qua email và nhận thông báo (UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-VA-NHAN-THONG-BAO) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Chia sẻ và phân quyền tài liệu (UC-CHIA-SE-VA-PHAN-QUYEN-TAI-LIEU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Đăng nhập (UC-DANG-NHAP) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Đánh giá chất lượng tài liệu (kèm OCR) (UC-DANH-GIA-CHAT-LUONG-TAI-LIEU-KEM-OCR) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Đặt chế độ công khai/riêng tư cho tri thức (UC-DAT-CHE-DO-CONG-KHAI-RIENG-TU-CHO-TRI-THUC) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Đổi mật khẩu (UC-DOI-MAT-KHAU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Gán knowledge base cho agent (UC-GAN-KNOWLEDGE-BASE-CHO-AGENT) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Gán quyền cho người dùng (UC-GAN-QUYEN-CHO-NGUOI-DUNG) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Gắn tag phòng ban và loại tài liệu (UC-GAN-TAG-PHONG-BAN-VA-LOAI-TAI-LIEU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Gỡ tài liệu khỏi tri thức (UC-GO-TAI-LIEU-KHOI-TRI-THUC) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Kiểm tra chất lượng tài liệu (review) (UC-KIEM-TRA-CHAT-LUONG-TAI-LIEU-REVIEW) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Liên kết agent với knowledge base (UC-LIEN-KET-AGENT-VOI-KNOWLEDGE-BASE) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Liên kết và huỷ liên kết tri thức với Agent (UC-LIEN-KET-VA-HUY-LIEN-KET-TRI-THUC-VOI-AGENT) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Nạp tài liệu vào engine (ingestion) (UC-NAP-TAI-LIEU-VAO-ENGINE-INGESTION) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Phân quyền người dùng trên tri thức (UC-PHAN-QUYEN-NGUOI-DUNG-TREN-TRI-THUC) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Quản lý phiên bản knowledge base (UC-QUAN-LY-PHIEN-BAN-KNOWLEDGE-BASE) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Quản lý version và rollback knowledge (UC-QUAN-LY-VERSION-VA-ROLLBACK-KNOWLEDGE) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Reset mật khẩu người dùng (UC-RESET-MAT-KHAU-NGUOI-DUNG) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Tải lên tài liệu (UC-TAI-LEN-TAI-LIEU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Tải xuống tài liệu (UC-TAI-XUONG-TAI-LIEU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Tạo knowledge base từ tài liệu đã tải lên (UC-TAO-KNOWLEDGE-BASE-TU-TAI-LIEU-DA-TAI-LEN) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Tạo tri thức và nạp tài liệu (UC-TAO-TRI-THUC-VA-NAP-TAI-LIEU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Tạo và rollback phiên bản tri thức (UC-TAO-VA-ROLLBACK-PHIEN-BAN-TRI-THUC) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Thu hồi quyền người dùng trên tri thức (UC-THU-HOI-QUYEN-NGUOI-DUNG-TREN-TRI-THUC) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Tìm kiếm tri thức theo từ khoá (UC-TIM-KIEM-TRI-THUC-THEO-TU-KHOA) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Tìm kiếm tri thức trong knowledge base (UC-TIM-KIEM-TRI-THUC-TRONG-KNOWLEDGE-BASE) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Tìm kiếm và xem chi tiết tri thức (UC-TIM-KIEM-VA-XEM-CHI-TIET-TRI-THUC) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Tra cứu danh bạ người dùng (UC-TRA-CUU-DANH-BA-NGUOI-DUNG) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Upload tài liệu và theo dõi tiến trình realtime (UC-UPLOAD-TAI-LIEU-VA-THEO-DOI-TIEN-TRINH-REALTIME) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Upload và đánh giá chất lượng tài liệu (UC-UPLOAD-VA-DANH-GIA-CHAT-LUONG-TAI-LIEU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Upload và kiểm tra chất lượng tài liệu (UC-UPLOAD-VA-KIEM-TRA-CHAT-LUONG-TAI-LIEU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Xác thực request cho Gateway (JWT / API Key) (UC-XAC-THUC-REQUEST-CHO-GATEWAY-JWT-API-KEY) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Xem chunks của tài liệu (UC-XEM-CHUNKS-CUA-TAI-LIEU) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |
| (chưa gắn yêu cầu) | Xem thông báo tài liệu được chia sẻ (UC-XEM-THONG-BAO-TAI-LIEU-DUOC-CHIA-SE) | — | — | — | Thiếu: chưa gắn yêu cầu; thiếu flow |

## 9. Quyết định kiến trúc (ADR)

_Chưa có quyết định kiến trúc nào được ghi nhận._

## 10. Kết quả kiểm tra model

Kết quả: **KHÔNG ĐẠT** (profile draft; 139 lỗi, 140 cảnh báo, 0 thông tin).

| ID | Mức | Rule | Nội dung |
| --- | --- | --- | --- |
| F-0001 | ERROR | MOD-REL-002 | "calls" does not allow Application → Application (allowed: R09 Service → Service\|System) |
| F-0002 | ERROR | MOD-REL-002 | "calls" does not allow Application → Application (allowed: R09 Service → Service\|System) |
| F-0003 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0004 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0005 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0006 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0007 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0008 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0009 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0010 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0011 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0012 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0013 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0014 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0015 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0016 | ERROR | MOD-REL-002 | "provides" does not allow Application → ServiceCapability (allowed: R07 Service → ServiceCapability) |
| F-0017 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0018 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0019 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0020 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0021 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0022 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0023 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0024 | ERROR | MOD-REL-002 | "uses" does not allow Application → Interface (allowed: R05 ApplicationComponent → Service) |
| F-0025 | ERROR | MOD-REL-002 | "uses" does not allow Application → Interface (allowed: R05 ApplicationComponent → Service) |
| F-0026 | ERROR | MOD-REL-002 | "uses" does not allow Application → Interface (allowed: R05 ApplicationComponent → Service) |
| F-0027 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0028 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0029 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0030 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0031 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0032 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0033 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0034 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0035 | ERROR | MOD-REL-002 | "calls" does not allow Application → Application (allowed: R09 Service → Service\|System) |
| F-0036 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0037 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0038 | ERROR | MOD-REL-002 | "uses" does not allow Application → Interface (allowed: R05 ApplicationComponent → Service) |
| F-0039 | ERROR | MOD-REL-002 | "uses" does not allow Application → Interface (allowed: R05 ApplicationComponent → Service) |
| F-0040 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0041 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0042 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0043 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0044 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0045 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0046 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0047 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0048 | ERROR | MOD-REL-002 | "reads" does not allow Application → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0049 | ERROR | MOD-REL-002 | "writes" does not allow Application → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0050 | ERROR | MOD-REL-002 | "writes" does not allow ServiceCapability → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0051 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0052 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0053 | ERROR | MOD-REL-002 | "reads" does not allow UseCase → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0054 | ERROR | MOD-REL-002 | "writes" does not allow UseCase → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0055 | ERROR | MOD-REL-002 | "writes" does not allow UseCase → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0056 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0057 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → ServiceCapability (allowed: R16 UseCase → Flow) |
| F-0058 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0059 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Interface (allowed: R16 UseCase → Flow) |
| F-0060 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0061 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Interface (allowed: R16 UseCase → Flow) |
| F-0062 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → ServiceCapability (allowed: R16 UseCase → Flow) |
| F-0063 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Interface (allowed: R16 UseCase → Flow) |
| F-0064 | ERROR | MOD-REL-002 | "reads" does not allow UseCase → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0065 | ERROR | MOD-REL-002 | "writes" does not allow UseCase → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0066 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0067 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0068 | ERROR | MOD-REL-002 | "writes" does not allow UseCase → DataEntity (allowed: R21 FlowStep → DataEntity) |
| F-0069 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Interface (allowed: R16 UseCase → Flow) |
| F-0070 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0071 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0072 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0073 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Interface (allowed: R16 UseCase → Flow) |
| F-0074 | ERROR | MOD-REL-002 | "reads" does not allow UseCase → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0075 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → ServiceCapability (allowed: R16 UseCase → Flow) |
| F-0076 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0077 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0078 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → ServiceCapability (allowed: R16 UseCase → Flow) |
| F-0079 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Interface (allowed: R16 UseCase → Flow) |
| F-0080 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0081 | ERROR | MOD-REL-002 | "reads" does not allow UseCase → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0082 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Application (allowed: R16 UseCase → Flow) |
| F-0083 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Interface (allowed: R16 UseCase → Flow) |
| F-0084 | ERROR | MOD-REL-002 | "realized-by" does not allow UseCase → Interface (allowed: R16 UseCase → Flow) |
| F-0085 | ERROR | MOD-REL-002 | "reads" does not allow UseCase → DataEntity (allowed: R20 FlowStep → DataEntity) |
| F-0086 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0087 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0088 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0089 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0090 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0091 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0092 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0093 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0094 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0095 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0096 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0097 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0098 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0099 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0100 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0101 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0102 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0103 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0104 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0105 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0106 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0107 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0108 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0109 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0110 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0111 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0112 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0113 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0114 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0115 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0116 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0117 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0118 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0119 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0120 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0121 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0122 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0123 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0124 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0125 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0126 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0127 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0128 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0129 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0130 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0131 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0132 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0133 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0134 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0135 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0136 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0137 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0138 | ERROR | MOD-SCH-001 | R23 requires attribute "cardinality" |
| F-0139 | ERROR | MOD-SCH-001 | R23 requires attribute "relation_name" |
| F-0140 | WARNING | REL-INT-001 | Interface "IF-AGENT-API-KBM-FILE-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0141 | WARNING | REL-INT-001 | Interface "IF-ANALYST-API-KBM-INTEGRATION-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0142 | WARNING | REL-INT-001 | Interface "IF-AUTH-API-KBM-IAM-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0143 | WARNING | REL-INT-001 | Interface "IF-CATEGORY-API-KBM-INTEGRATION-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0144 | WARNING | REL-INT-001 | Interface "IF-CONTACT-API-KBM-FILE-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0145 | WARNING | REL-INT-001 | Interface "IF-DOCUMENT-API-KBM-FILE-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0146 | WARNING | REL-INT-001 | Interface "IF-DOCUMENT-API-KBM-INTEGRATION-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0147 | WARNING | REL-INT-001 | Interface "IF-FILE-API-KBM-FILE-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0148 | WARNING | REL-INT-001 | Interface "IF-INTERNALAUTH-API-KBM-IAM-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0149 | WARNING | REL-INT-001 | Interface "IF-KNOWLEDGE-API-KBM-FILE-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0150 | WARNING | REL-INT-001 | Interface "IF-KNOWLEDGE-API-KBM-KNOWLEDGE-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0151 | WARNING | REL-INT-001 | Interface "IF-KNOWLEDGEBASE-API-KBM-INTEGRATION-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0152 | WARNING | REL-INT-001 | Interface "IF-NOTIFICATION-API-KBM-FILE-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0153 | WARNING | REL-INT-001 | Interface "IF-PERMISSION-API-KBM-IAM-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0154 | WARNING | REL-INT-001 | Interface "IF-RETRIEVAL-API-KBM-INTEGRATION-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0155 | WARNING | REL-INT-001 | Interface "IF-USER-API-KBM-IAM-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0156 | WARNING | REL-INT-001 | Interface "IF-USERKNOWLEDGE-API-KBM-FILE-SERVICE" must be exposed by a ServiceCapability (R08) |
| F-0157 | WARNING | REL-OWN-001 | Application "APP-FILE-SERVICE" must belong to a System (R01) |
| F-0158 | WARNING | REL-OWN-001 | Application "APP-IAM-SERVICE" must belong to a System (R01) |
| F-0159 | WARNING | REL-OWN-001 | Application "APP-KBM-KNOWLEDGE-SERVICE" must belong to a System (R01) |
| F-0160 | WARNING | REL-OWN-001 | Application "APP-RETRIEVAL-SERVICE" must belong to a System (R01) |
| F-0161 | WARNING | REL-OWN-005 | ServiceCapability "CAP-BAO-CAO-TONG-HOP-TRI-THUC-VA-XUAT-EXCEL" must be provided by a Service (R07) |
| F-0162 | WARNING | REL-OWN-005 | ServiceCapability "CAP-CAP-NHAT-FILE-RAW-CUA-VERSION-TAI-LIEU" must be provided by a Service (R07) |
| F-0163 | WARNING | REL-OWN-005 | ServiceCapability "CAP-CAP-NHAT-TRANG-THAI-HIEU-LUC-VAN-BAN" must be provided by a Service (R07) |
| F-0164 | WARNING | REL-OWN-005 | ServiceCapability "CAP-CHIA-SE-TAI-LIEU-QUA-EMAIL-HOAC-USERNAME" must be provided by a Service (R07) |
| F-0165 | WARNING | REL-OWN-005 | ServiceCapability "CAP-CHIA-SE-TRI-THUC" must be provided by a Service (R07) |
| F-0166 | WARNING | REL-OWN-005 | ServiceCapability "CAP-GETTOTALCHUNKSBYKNOWLEDGEID" must be provided by a Service (R07) |
| F-0167 | WARNING | REL-OWN-005 | ServiceCapability "CAP-INGESTIONUPLOAD" must be provided by a Service (R07) |
| F-0168 | WARNING | REL-OWN-005 | ServiceCapability "CAP-LAY-CHI-TIET-TAI-LIEU" must be provided by a Service (R07) |
| F-0169 | WARNING | REL-OWN-005 | ServiceCapability "CAP-LIEN-KET-HUY-LIEN-KET-KNOWLEDGE-BASE-VOI-AGENT" must be provided by a Service (R07) |
| F-0170 | WARNING | REL-OWN-005 | ServiceCapability "CAP-NHAN-CALLBACK-VA-KIEM-TRA-TRANG-THAI-INGESTION" must be provided by a Service (R07) |
| F-0171 | WARNING | REL-OWN-005 | ServiceCapability "CAP-PHAT-HIEN-TAI-LIEU-TRUNG-LAP-THEO-CHECKSUM" must be provided by a Service (R07) |
| F-0172 | WARNING | REL-OWN-005 | ServiceCapability "CAP-QUAN-LY-KNOWLEDGE-BASE" must be provided by a Service (R07) |
| F-0173 | WARNING | REL-OWN-005 | ServiceCapability "CAP-QUAN-LY-QUYEN-TRUY-CAP-TAI-LIEU" must be provided by a Service (R07) |
| F-0174 | WARNING | REL-OWN-005 | ServiceCapability "CAP-TAI-VAN-BAN" must be provided by a Service (R07) |
| F-0175 | WARNING | REL-OWN-005 | ServiceCapability "CAP-THAY-DOI-TRANG-THAI-TAI-LIEU-PUBLIC-HET-HAN" must be provided by a Service (R07) |
| F-0176 | WARNING | REL-OWN-005 | ServiceCapability "CAP-TIM-KIEM-TRI-THUC" must be provided by a Service (R07) |
| F-0177 | WARNING | REL-OWN-005 | ServiceCapability "CAP-UPLOAD-TAI-LIEU-LEN-OBJECT-STORAGE" must be provided by a Service (R07) |
| F-0178 | WARNING | REL-OWN-005 | ServiceCapability "CAP-XEM-PREVIEW-TAI-LIEU" must be provided by a Service (R07) |
| F-0179 | WARNING | REL-OWN-005 | ServiceCapability "CAP-XU-LY-CALLBACK-INGESTION-VA-CHUYEN-FILE-SANG-STAGING" must be provided by a Service (R07) |
| F-0180 | WARNING | REL-OWN-006 | DataEntity "DE-AGENT-MANAGEMENT" has no owning Service (R10) |
| F-0181 | WARNING | REL-OWN-006 | DataEntity "DE-API-KEYS" has no owning Service (R10) |
| F-0182 | WARNING | REL-OWN-006 | DataEntity "DE-CHECKSUM-DOCUMENT" has no owning Service (R10) |
| F-0183 | WARNING | REL-OWN-006 | DataEntity "DE-DOCUMENT-ANALYST" has no owning Service (R10) |
| F-0184 | WARNING | REL-OWN-006 | DataEntity "DE-DOCUMENT-SHARE-RECIPIENT" has no owning Service (R10) |
| F-0185 | WARNING | REL-OWN-006 | DataEntity "DE-DOCUMENT-SHARE" has no owning Service (R10) |
| F-0186 | WARNING | REL-OWN-006 | DataEntity "DE-DOCUMENTS" has no owning Service (R10) |
| F-0187 | WARNING | REL-OWN-006 | DataEntity "DE-FILE-METADATA" has no owning Service (R10) |
| F-0188 | WARNING | REL-OWN-006 | DataEntity "DE-KNOWLEDGE-DOCUMENT-DETAIL" has no owning Service (R10) |
| F-0189 | WARNING | REL-OWN-006 | DataEntity "DE-KNOWLEDGE-MANAGEMENT-DETAIL" has no owning Service (R10) |
| F-0190 | WARNING | REL-OWN-006 | DataEntity "DE-KNOWLEDGE-MANAGEMENT" has no owning Service (R10) |
| F-0191 | WARNING | REL-OWN-006 | DataEntity "DE-KNOWLEDGE-VERSION-DOCUMENT-ACTION" has no owning Service (R10) |
| F-0192 | WARNING | REL-OWN-006 | DataEntity "DE-KNOWLEDGE-VERSION-DOCUMENT" has no owning Service (R10) |
| F-0193 | WARNING | REL-OWN-006 | DataEntity "DE-KNOWLEDGE-VERSION" has no owning Service (R10) |
| F-0194 | WARNING | REL-OWN-006 | DataEntity "DE-KNOWLEDGE" has no owning Service (R10) |
| F-0195 | WARNING | REL-OWN-006 | DataEntity "DE-LOG-ENTITY" has no owning Service (R10) |
| F-0196 | WARNING | REL-OWN-006 | DataEntity "DE-PERMISSIONS" has no owning Service (R10) |
| F-0197 | WARNING | REL-OWN-006 | DataEntity "DE-ROLES" has no owning Service (R10) |
| F-0198 | WARNING | REL-OWN-006 | DataEntity "DE-TAGGING" has no owning Service (R10) |
| F-0199 | WARNING | REL-OWN-006 | DataEntity "DE-USER-PERMISSION" has no owning Service (R10) |
| F-0200 | WARNING | REL-OWN-006 | DataEntity "DE-USER-ROLE-DOCUMENTS-DETAIL" has no owning Service (R10) |
| F-0201 | WARNING | REL-OWN-006 | DataEntity "DE-USER-ROLE-KNOWLEDGE-DETAIL" has no owning Service (R10) |
| F-0202 | WARNING | REL-OWN-006 | DataEntity "DE-USERS" has no owning Service (R10) |
| F-0203 | WARNING | REL-OWN-006 | DataEntity "DE-VERSION-DOCUMENT" has no owning Service (R10) |
| F-0204 | WARNING | UC-001 | UseCase "UC-AP-DUNG-TRI-THUC" must have at least one participating Actor (R15) |
| F-0205 | WARNING | UC-001 | UseCase "UC-CAP-NHAT-TRI-THUC-VA-BO-SUNG-TAI-LIEU" must have at least one participating Actor (R15) |
| F-0206 | WARNING | UC-001 | UseCase "UC-CAP-VA-THU-HOI-QUYEN-TRI-THUC-CHO-NGUOI-DUNG" must have at least one participating Actor (R15) |
| F-0207 | WARNING | UC-001 | UseCase "UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-HOAC-USERNAME" must have at least one participating Actor (R15) |
| F-0208 | WARNING | UC-001 | UseCase "UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-VA-NHAN-THONG-BAO" must have at least one participating Actor (R15) |
| F-0209 | WARNING | UC-001 | UseCase "UC-CHIA-SE-VA-PHAN-QUYEN-TAI-LIEU" must have at least one participating Actor (R15) |
| F-0210 | WARNING | UC-001 | UseCase "UC-DANG-NHAP" must have at least one participating Actor (R15) |
| F-0211 | WARNING | UC-001 | UseCase "UC-DANH-GIA-CHAT-LUONG-TAI-LIEU-KEM-OCR" must have at least one participating Actor (R15) |
| F-0212 | WARNING | UC-001 | UseCase "UC-DAT-CHE-DO-CONG-KHAI-RIENG-TU-CHO-TRI-THUC" must have at least one participating Actor (R15) |
| F-0213 | WARNING | UC-001 | UseCase "UC-DOI-MAT-KHAU" must have at least one participating Actor (R15) |
| F-0214 | WARNING | UC-001 | UseCase "UC-GAN-KNOWLEDGE-BASE-CHO-AGENT" must have at least one participating Actor (R15) |
| F-0215 | WARNING | UC-001 | UseCase "UC-GAN-QUYEN-CHO-NGUOI-DUNG" must have at least one participating Actor (R15) |
| F-0216 | WARNING | UC-001 | UseCase "UC-GAN-TAG-PHONG-BAN-VA-LOAI-TAI-LIEU" must have at least one participating Actor (R15) |
| F-0217 | WARNING | UC-001 | UseCase "UC-GO-TAI-LIEU-KHOI-TRI-THUC" must have at least one participating Actor (R15) |
| F-0218 | WARNING | UC-001 | UseCase "UC-KIEM-TRA-CHAT-LUONG-TAI-LIEU-REVIEW" must have at least one participating Actor (R15) |
| F-0219 | WARNING | UC-001 | UseCase "UC-LIEN-KET-AGENT-VOI-KNOWLEDGE-BASE" must have at least one participating Actor (R15) |
| F-0220 | WARNING | UC-001 | UseCase "UC-LIEN-KET-VA-HUY-LIEN-KET-TRI-THUC-VOI-AGENT" must have at least one participating Actor (R15) |
| F-0221 | WARNING | UC-001 | UseCase "UC-NAP-TAI-LIEU-VAO-ENGINE-INGESTION" must have at least one participating Actor (R15) |
| F-0222 | WARNING | UC-001 | UseCase "UC-PHAN-QUYEN-NGUOI-DUNG-TREN-TRI-THUC" must have at least one participating Actor (R15) |
| F-0223 | WARNING | UC-001 | UseCase "UC-QUAN-LY-PHIEN-BAN-KNOWLEDGE-BASE" must have at least one participating Actor (R15) |
| F-0224 | WARNING | UC-001 | UseCase "UC-QUAN-LY-VERSION-VA-ROLLBACK-KNOWLEDGE" must have at least one participating Actor (R15) |
| F-0225 | WARNING | UC-001 | UseCase "UC-RESET-MAT-KHAU-NGUOI-DUNG" must have at least one participating Actor (R15) |
| F-0226 | WARNING | UC-001 | UseCase "UC-TAI-LEN-TAI-LIEU" must have at least one participating Actor (R15) |
| F-0227 | WARNING | UC-001 | UseCase "UC-TAI-XUONG-TAI-LIEU" must have at least one participating Actor (R15) |
| F-0228 | WARNING | UC-001 | UseCase "UC-TAO-KNOWLEDGE-BASE-TU-TAI-LIEU-DA-TAI-LEN" must have at least one participating Actor (R15) |
| F-0229 | WARNING | UC-001 | UseCase "UC-TAO-TRI-THUC-VA-NAP-TAI-LIEU" must have at least one participating Actor (R15) |
| F-0230 | WARNING | UC-001 | UseCase "UC-TAO-VA-ROLLBACK-PHIEN-BAN-TRI-THUC" must have at least one participating Actor (R15) |
| F-0231 | WARNING | UC-001 | UseCase "UC-THU-HOI-QUYEN-NGUOI-DUNG-TREN-TRI-THUC" must have at least one participating Actor (R15) |
| F-0232 | WARNING | UC-001 | UseCase "UC-TIM-KIEM-TRI-THUC-THEO-TU-KHOA" must have at least one participating Actor (R15) |
| F-0233 | WARNING | UC-001 | UseCase "UC-TIM-KIEM-TRI-THUC-TRONG-KNOWLEDGE-BASE" must have at least one participating Actor (R15) |
| F-0234 | WARNING | UC-001 | UseCase "UC-TIM-KIEM-VA-XEM-CHI-TIET-TRI-THUC" must have at least one participating Actor (R15) |
| F-0235 | WARNING | UC-001 | UseCase "UC-TRA-CUU-DANH-BA-NGUOI-DUNG" must have at least one participating Actor (R15) |
| F-0236 | WARNING | UC-001 | UseCase "UC-UPLOAD-TAI-LIEU-VA-THEO-DOI-TIEN-TRINH-REALTIME" must have at least one participating Actor (R15) |
| F-0237 | WARNING | UC-001 | UseCase "UC-UPLOAD-VA-DANH-GIA-CHAT-LUONG-TAI-LIEU" must have at least one participating Actor (R15) |
| F-0238 | WARNING | UC-001 | UseCase "UC-UPLOAD-VA-KIEM-TRA-CHAT-LUONG-TAI-LIEU" must have at least one participating Actor (R15) |
| F-0239 | WARNING | UC-001 | UseCase "UC-XAC-THUC-REQUEST-CHO-GATEWAY-JWT-API-KEY" must have at least one participating Actor (R15) |
| F-0240 | WARNING | UC-001 | UseCase "UC-XEM-CHUNKS-CUA-TAI-LIEU" must have at least one participating Actor (R15) |
| F-0241 | WARNING | UC-001 | UseCase "UC-XEM-THONG-BAO-TAI-LIEU-DUOC-CHIA-SE" must have at least one participating Actor (R15) |
| F-0242 | WARNING | UC-002 | UseCase "UC-AP-DUNG-TRI-THUC" has 0 main Flows; exactly one is required |
| F-0243 | WARNING | UC-002 | UseCase "UC-CAP-NHAT-TRI-THUC-VA-BO-SUNG-TAI-LIEU" has 0 main Flows; exactly one is required |
| F-0244 | WARNING | UC-002 | UseCase "UC-CAP-VA-THU-HOI-QUYEN-TRI-THUC-CHO-NGUOI-DUNG" has 0 main Flows; exactly one is required |
| F-0245 | WARNING | UC-002 | UseCase "UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-HOAC-USERNAME" has 0 main Flows; exactly one is required |
| F-0246 | WARNING | UC-002 | UseCase "UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-VA-NHAN-THONG-BAO" has 0 main Flows; exactly one is required |
| F-0247 | WARNING | UC-002 | UseCase "UC-CHIA-SE-VA-PHAN-QUYEN-TAI-LIEU" has 0 main Flows; exactly one is required |
| F-0248 | WARNING | UC-002 | UseCase "UC-DANG-NHAP" has 0 main Flows; exactly one is required |
| F-0249 | WARNING | UC-002 | UseCase "UC-DANH-GIA-CHAT-LUONG-TAI-LIEU-KEM-OCR" has 0 main Flows; exactly one is required |
| F-0250 | WARNING | UC-002 | UseCase "UC-DAT-CHE-DO-CONG-KHAI-RIENG-TU-CHO-TRI-THUC" has 0 main Flows; exactly one is required |
| F-0251 | WARNING | UC-002 | UseCase "UC-DOI-MAT-KHAU" has 0 main Flows; exactly one is required |
| F-0252 | WARNING | UC-002 | UseCase "UC-GAN-KNOWLEDGE-BASE-CHO-AGENT" has 0 main Flows; exactly one is required |
| F-0253 | WARNING | UC-002 | UseCase "UC-GAN-QUYEN-CHO-NGUOI-DUNG" has 0 main Flows; exactly one is required |
| F-0254 | WARNING | UC-002 | UseCase "UC-GAN-TAG-PHONG-BAN-VA-LOAI-TAI-LIEU" has 0 main Flows; exactly one is required |
| F-0255 | WARNING | UC-002 | UseCase "UC-GO-TAI-LIEU-KHOI-TRI-THUC" has 0 main Flows; exactly one is required |
| F-0256 | WARNING | UC-002 | UseCase "UC-KIEM-TRA-CHAT-LUONG-TAI-LIEU-REVIEW" has 0 main Flows; exactly one is required |
| F-0257 | WARNING | UC-002 | UseCase "UC-LIEN-KET-AGENT-VOI-KNOWLEDGE-BASE" has 0 main Flows; exactly one is required |
| F-0258 | WARNING | UC-002 | UseCase "UC-LIEN-KET-VA-HUY-LIEN-KET-TRI-THUC-VOI-AGENT" has 0 main Flows; exactly one is required |
| F-0259 | WARNING | UC-002 | UseCase "UC-NAP-TAI-LIEU-VAO-ENGINE-INGESTION" has 0 main Flows; exactly one is required |
| F-0260 | WARNING | UC-002 | UseCase "UC-PHAN-QUYEN-NGUOI-DUNG-TREN-TRI-THUC" has 0 main Flows; exactly one is required |
| F-0261 | WARNING | UC-002 | UseCase "UC-QUAN-LY-PHIEN-BAN-KNOWLEDGE-BASE" has 0 main Flows; exactly one is required |
| F-0262 | WARNING | UC-002 | UseCase "UC-QUAN-LY-VERSION-VA-ROLLBACK-KNOWLEDGE" has 0 main Flows; exactly one is required |
| F-0263 | WARNING | UC-002 | UseCase "UC-RESET-MAT-KHAU-NGUOI-DUNG" has 0 main Flows; exactly one is required |
| F-0264 | WARNING | UC-002 | UseCase "UC-TAI-LEN-TAI-LIEU" has 0 main Flows; exactly one is required |
| F-0265 | WARNING | UC-002 | UseCase "UC-TAI-XUONG-TAI-LIEU" has 0 main Flows; exactly one is required |
| F-0266 | WARNING | UC-002 | UseCase "UC-TAO-KNOWLEDGE-BASE-TU-TAI-LIEU-DA-TAI-LEN" has 0 main Flows; exactly one is required |
| F-0267 | WARNING | UC-002 | UseCase "UC-TAO-TRI-THUC-VA-NAP-TAI-LIEU" has 0 main Flows; exactly one is required |
| F-0268 | WARNING | UC-002 | UseCase "UC-TAO-VA-ROLLBACK-PHIEN-BAN-TRI-THUC" has 0 main Flows; exactly one is required |
| F-0269 | WARNING | UC-002 | UseCase "UC-THU-HOI-QUYEN-NGUOI-DUNG-TREN-TRI-THUC" has 0 main Flows; exactly one is required |
| F-0270 | WARNING | UC-002 | UseCase "UC-TIM-KIEM-TRI-THUC-THEO-TU-KHOA" has 0 main Flows; exactly one is required |
| F-0271 | WARNING | UC-002 | UseCase "UC-TIM-KIEM-TRI-THUC-TRONG-KNOWLEDGE-BASE" has 0 main Flows; exactly one is required |
| F-0272 | WARNING | UC-002 | UseCase "UC-TIM-KIEM-VA-XEM-CHI-TIET-TRI-THUC" has 0 main Flows; exactly one is required |
| F-0273 | WARNING | UC-002 | UseCase "UC-TRA-CUU-DANH-BA-NGUOI-DUNG" has 0 main Flows; exactly one is required |
| F-0274 | WARNING | UC-002 | UseCase "UC-UPLOAD-TAI-LIEU-VA-THEO-DOI-TIEN-TRINH-REALTIME" has 0 main Flows; exactly one is required |
| F-0275 | WARNING | UC-002 | UseCase "UC-UPLOAD-VA-DANH-GIA-CHAT-LUONG-TAI-LIEU" has 0 main Flows; exactly one is required |
| F-0276 | WARNING | UC-002 | UseCase "UC-UPLOAD-VA-KIEM-TRA-CHAT-LUONG-TAI-LIEU" has 0 main Flows; exactly one is required |
| F-0277 | WARNING | UC-002 | UseCase "UC-XAC-THUC-REQUEST-CHO-GATEWAY-JWT-API-KEY" has 0 main Flows; exactly one is required |
| F-0278 | WARNING | UC-002 | UseCase "UC-XEM-CHUNKS-CUA-TAI-LIEU" has 0 main Flows; exactly one is required |
| F-0279 | WARNING | UC-002 | UseCase "UC-XEM-THONG-BAO-TAI-LIEU-DUOC-CHIA-SE" has 0 main Flows; exactly one is required |

## 11. Điểm chưa có bằng chứng

- Use case Áp dụng tri thức (UC-AP-DUNG-TRI-THUC) chưa gắn yêu cầu nghiệp vụ.
- Use case Cập nhật tri thức và bổ sung tài liệu (UC-CAP-NHAT-TRI-THUC-VA-BO-SUNG-TAI-LIEU) chưa gắn yêu cầu nghiệp vụ.
- Use case Cấp và thu hồi quyền tri thức cho người dùng (UC-CAP-VA-THU-HOI-QUYEN-TRI-THUC-CHO-NGUOI-DUNG) chưa gắn yêu cầu nghiệp vụ.
- Use case Chia sẻ tài liệu qua email hoặc username (UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-HOAC-USERNAME) chưa gắn yêu cầu nghiệp vụ.
- Use case Chia sẻ tài liệu qua email và nhận thông báo (UC-CHIA-SE-TAI-LIEU-QUA-EMAIL-VA-NHAN-THONG-BAO) chưa gắn yêu cầu nghiệp vụ.
- Use case Chia sẻ và phân quyền tài liệu (UC-CHIA-SE-VA-PHAN-QUYEN-TAI-LIEU) chưa gắn yêu cầu nghiệp vụ.
- Use case Đăng nhập (UC-DANG-NHAP) chưa gắn yêu cầu nghiệp vụ.
- Use case Đánh giá chất lượng tài liệu (kèm OCR) (UC-DANH-GIA-CHAT-LUONG-TAI-LIEU-KEM-OCR) chưa gắn yêu cầu nghiệp vụ.
- Use case Đặt chế độ công khai/riêng tư cho tri thức (UC-DAT-CHE-DO-CONG-KHAI-RIENG-TU-CHO-TRI-THUC) chưa gắn yêu cầu nghiệp vụ.
- Use case Đổi mật khẩu (UC-DOI-MAT-KHAU) chưa gắn yêu cầu nghiệp vụ.
- Use case Gán knowledge base cho agent (UC-GAN-KNOWLEDGE-BASE-CHO-AGENT) chưa gắn yêu cầu nghiệp vụ.
- Use case Gán quyền cho người dùng (UC-GAN-QUYEN-CHO-NGUOI-DUNG) chưa gắn yêu cầu nghiệp vụ.
- Use case Gắn tag phòng ban và loại tài liệu (UC-GAN-TAG-PHONG-BAN-VA-LOAI-TAI-LIEU) chưa gắn yêu cầu nghiệp vụ.
- Use case Gỡ tài liệu khỏi tri thức (UC-GO-TAI-LIEU-KHOI-TRI-THUC) chưa gắn yêu cầu nghiệp vụ.
- Use case Kiểm tra chất lượng tài liệu (review) (UC-KIEM-TRA-CHAT-LUONG-TAI-LIEU-REVIEW) chưa gắn yêu cầu nghiệp vụ.
- Use case Liên kết agent với knowledge base (UC-LIEN-KET-AGENT-VOI-KNOWLEDGE-BASE) chưa gắn yêu cầu nghiệp vụ.
- Use case Liên kết và huỷ liên kết tri thức với Agent (UC-LIEN-KET-VA-HUY-LIEN-KET-TRI-THUC-VOI-AGENT) chưa gắn yêu cầu nghiệp vụ.
- Use case Nạp tài liệu vào engine (ingestion) (UC-NAP-TAI-LIEU-VAO-ENGINE-INGESTION) chưa gắn yêu cầu nghiệp vụ.
- Use case Phân quyền người dùng trên tri thức (UC-PHAN-QUYEN-NGUOI-DUNG-TREN-TRI-THUC) chưa gắn yêu cầu nghiệp vụ.
- Use case Quản lý phiên bản knowledge base (UC-QUAN-LY-PHIEN-BAN-KNOWLEDGE-BASE) chưa gắn yêu cầu nghiệp vụ.
- Use case Quản lý version và rollback knowledge (UC-QUAN-LY-VERSION-VA-ROLLBACK-KNOWLEDGE) chưa gắn yêu cầu nghiệp vụ.
- Use case Reset mật khẩu người dùng (UC-RESET-MAT-KHAU-NGUOI-DUNG) chưa gắn yêu cầu nghiệp vụ.
- Use case Tải lên tài liệu (UC-TAI-LEN-TAI-LIEU) chưa gắn yêu cầu nghiệp vụ.
- Use case Tải xuống tài liệu (UC-TAI-XUONG-TAI-LIEU) chưa gắn yêu cầu nghiệp vụ.
- Use case Tạo knowledge base từ tài liệu đã tải lên (UC-TAO-KNOWLEDGE-BASE-TU-TAI-LIEU-DA-TAI-LEN) chưa gắn yêu cầu nghiệp vụ.
- Use case Tạo tri thức và nạp tài liệu (UC-TAO-TRI-THUC-VA-NAP-TAI-LIEU) chưa gắn yêu cầu nghiệp vụ.
- Use case Tạo và rollback phiên bản tri thức (UC-TAO-VA-ROLLBACK-PHIEN-BAN-TRI-THUC) chưa gắn yêu cầu nghiệp vụ.
- Use case Thu hồi quyền người dùng trên tri thức (UC-THU-HOI-QUYEN-NGUOI-DUNG-TREN-TRI-THUC) chưa gắn yêu cầu nghiệp vụ.
- Use case Tìm kiếm tri thức theo từ khoá (UC-TIM-KIEM-TRI-THUC-THEO-TU-KHOA) chưa gắn yêu cầu nghiệp vụ.
- Use case Tìm kiếm tri thức trong knowledge base (UC-TIM-KIEM-TRI-THUC-TRONG-KNOWLEDGE-BASE) chưa gắn yêu cầu nghiệp vụ.
- Use case Tìm kiếm và xem chi tiết tri thức (UC-TIM-KIEM-VA-XEM-CHI-TIET-TRI-THUC) chưa gắn yêu cầu nghiệp vụ.
- Use case Tra cứu danh bạ người dùng (UC-TRA-CUU-DANH-BA-NGUOI-DUNG) chưa gắn yêu cầu nghiệp vụ.
- Use case Upload tài liệu và theo dõi tiến trình realtime (UC-UPLOAD-TAI-LIEU-VA-THEO-DOI-TIEN-TRINH-REALTIME) chưa gắn yêu cầu nghiệp vụ.
- Use case Upload và đánh giá chất lượng tài liệu (UC-UPLOAD-VA-DANH-GIA-CHAT-LUONG-TAI-LIEU) chưa gắn yêu cầu nghiệp vụ.
- Use case Upload và kiểm tra chất lượng tài liệu (UC-UPLOAD-VA-KIEM-TRA-CHAT-LUONG-TAI-LIEU) chưa gắn yêu cầu nghiệp vụ.
- Use case Xác thực request cho Gateway (JWT / API Key) (UC-XAC-THUC-REQUEST-CHO-GATEWAY-JWT-API-KEY) chưa gắn yêu cầu nghiệp vụ.
- Use case Xem chunks của tài liệu (UC-XEM-CHUNKS-CUA-TAI-LIEU) chưa gắn yêu cầu nghiệp vụ.
- Use case Xem thông báo tài liệu được chia sẻ (UC-XEM-THONG-BAO-TAI-LIEU-DUOC-CHIA-SE) chưa gắn yêu cầu nghiệp vụ.
- Thực thể AGENT_MANAGEMENT (DE-AGENT-MANAGEMENT): chưa rõ kho lưu trữ.
- Thực thể api_keys (DE-API-KEYS): chưa rõ kho lưu trữ.
- Thực thể CHECKSUM_DOCUMENT (DE-CHECKSUM-DOCUMENT): chưa rõ kho lưu trữ.
- Thực thể DOCUMENT_ANALYST (DE-DOCUMENT-ANALYST): chưa rõ kho lưu trữ.
- Thực thể document_share (DE-DOCUMENT-SHARE): chưa rõ kho lưu trữ.
- Thực thể document_share_recipient (DE-DOCUMENT-SHARE-RECIPIENT): chưa rõ kho lưu trữ.
- Thực thể DOCUMENTS (DE-DOCUMENTS): chưa rõ kho lưu trữ.
- Thực thể file_metadata (DE-FILE-METADATA): chưa rõ kho lưu trữ.
- Thực thể knowledge (DE-KNOWLEDGE): chưa rõ kho lưu trữ.
- Thực thể KNOWLEDGE_DOCUMENT_DETAIL (DE-KNOWLEDGE-DOCUMENT-DETAIL): chưa rõ kho lưu trữ.
- Thực thể KNOWLEDGE_MANAGEMENT (DE-KNOWLEDGE-MANAGEMENT): chưa rõ kho lưu trữ.
- Thực thể KNOWLEDGE_MANAGEMENT_DETAIL (DE-KNOWLEDGE-MANAGEMENT-DETAIL): chưa rõ kho lưu trữ.
- Thực thể KNOWLEDGE_VERSION (DE-KNOWLEDGE-VERSION): chưa rõ kho lưu trữ.
- Thực thể knowledge_version_document (DE-KNOWLEDGE-VERSION-DOCUMENT): chưa rõ kho lưu trữ.
- Thực thể knowledge_version_document_action (DE-KNOWLEDGE-VERSION-DOCUMENT-ACTION): chưa rõ kho lưu trữ.
- Thực thể log_entity (DE-LOG-ENTITY): chưa rõ kho lưu trữ.
- Thực thể permissions (DE-PERMISSIONS): chưa rõ kho lưu trữ.
- Thực thể roles (DE-ROLES): chưa rõ kho lưu trữ.
- Thực thể TAGGING (DE-TAGGING): chưa rõ kho lưu trữ.
- Thực thể user_permission (DE-USER-PERMISSION): chưa rõ kho lưu trữ.
- Thực thể user_role_documents_detail (DE-USER-ROLE-DOCUMENTS-DETAIL): chưa rõ kho lưu trữ.
- Thực thể user_role_knowledge_detail (DE-USER-ROLE-KNOWLEDGE-DETAIL): chưa rõ kho lưu trữ.
- Thực thể users (DE-USERS): chưa rõ kho lưu trữ.
- Thực thể VERSION_DOCUMENT (DE-VERSION-DOCUMENT): chưa rõ kho lưu trữ.
- Quan hệ REL-DE-AGENT-MANAGEMENT-RELATES-TO-DE-KNOWLEDGE-MANAGEMENT giữa AGENT_MANAGEMENT (DE-AGENT-MANAGEMENT) và KNOWLEDGE_MANAGEMENT (DE-KNOWLEDGE-MANAGEMENT): chưa rõ cardinality.
- Quan hệ REL-DE-AGENT-MANAGEMENT-RELATES-TO-DE-KNOWLEDGE-VERSION giữa AGENT_MANAGEMENT (DE-AGENT-MANAGEMENT) và KNOWLEDGE_VERSION (DE-KNOWLEDGE-VERSION): chưa rõ cardinality.
- Quan hệ REL-DE-API-KEYS-RELATES-TO-DE-USERS giữa api_keys (DE-API-KEYS) và users (DE-USERS): chưa rõ cardinality.
- Quan hệ REL-DE-CHECKSUM-DOCUMENT-RELATES-TO-DE-DOCUMENTS giữa CHECKSUM_DOCUMENT (DE-CHECKSUM-DOCUMENT) và DOCUMENTS (DE-DOCUMENTS): chưa rõ cardinality.
- Quan hệ REL-DE-DOCUMENT-ANALYST-RELATES-TO-DE-VERSION-DOCUMENT giữa DOCUMENT_ANALYST (DE-DOCUMENT-ANALYST) và VERSION_DOCUMENT (DE-VERSION-DOCUMENT): chưa rõ cardinality.
- Quan hệ REL-DE-DOCUMENT-SHARE-RECIPIENT-RELATES-TO-DE-DOCUMENT-SHARE giữa document_share_recipient (DE-DOCUMENT-SHARE-RECIPIENT) và document_share (DE-DOCUMENT-SHARE): chưa rõ cardinality.
- Quan hệ REL-DE-DOCUMENT-SHARE-RECIPIENT-RELATES-TO-DE-USERS giữa document_share_recipient (DE-DOCUMENT-SHARE-RECIPIENT) và users (DE-USERS): chưa rõ cardinality.
- Quan hệ REL-DE-DOCUMENT-SHARE-RELATES-TO-DE-DOCUMENTS giữa document_share (DE-DOCUMENT-SHARE) và DOCUMENTS (DE-DOCUMENTS): chưa rõ cardinality.
- Quan hệ REL-DE-DOCUMENTS-RELATES-TO-DE-USERS giữa DOCUMENTS (DE-DOCUMENTS) và users (DE-USERS): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-DOCUMENT-DETAIL-RELATES-TO-DE-DOCUMENTS giữa KNOWLEDGE_DOCUMENT_DETAIL (DE-KNOWLEDGE-DOCUMENT-DETAIL) và DOCUMENTS (DE-DOCUMENTS): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-DOCUMENT-DETAIL-RELATES-TO-DE-KNOWLEDGE-MANAGEMENT giữa KNOWLEDGE_DOCUMENT_DETAIL (DE-KNOWLEDGE-DOCUMENT-DETAIL) và KNOWLEDGE_MANAGEMENT (DE-KNOWLEDGE-MANAGEMENT): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-MANAGEMENT-DETAIL-RELATES-TO-DE-DOCUMENTS giữa KNOWLEDGE_MANAGEMENT_DETAIL (DE-KNOWLEDGE-MANAGEMENT-DETAIL) và DOCUMENTS (DE-DOCUMENTS): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-MANAGEMENT-DETAIL-RELATES-TO-DE-KNOWLEDGE-MANAGEMENT giữa KNOWLEDGE_MANAGEMENT_DETAIL (DE-KNOWLEDGE-MANAGEMENT-DETAIL) và KNOWLEDGE_MANAGEMENT (DE-KNOWLEDGE-MANAGEMENT): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-MANAGEMENT-RELATES-TO-DE-TAGGING giữa KNOWLEDGE_MANAGEMENT (DE-KNOWLEDGE-MANAGEMENT) và TAGGING (DE-TAGGING): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-MANAGEMENT-RELATES-TO-DE-USERS giữa KNOWLEDGE_MANAGEMENT (DE-KNOWLEDGE-MANAGEMENT) và users (DE-USERS): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-VERSION-DOCUMENT-ACTION-RELATES-TO-DE-KNOWLEDGE-VERSION giữa knowledge_version_document_action (DE-KNOWLEDGE-VERSION-DOCUMENT-ACTION) và KNOWLEDGE_VERSION (DE-KNOWLEDGE-VERSION): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-VERSION-DOCUMENT-RELATES-TO-DE-DOCUMENTS giữa knowledge_version_document (DE-KNOWLEDGE-VERSION-DOCUMENT) và DOCUMENTS (DE-DOCUMENTS): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-VERSION-DOCUMENT-RELATES-TO-DE-KNOWLEDGE-VERSION giữa knowledge_version_document (DE-KNOWLEDGE-VERSION-DOCUMENT) và KNOWLEDGE_VERSION (DE-KNOWLEDGE-VERSION): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-VERSION-RELATES-TO-DE-KNOWLEDGE-MANAGEMENT giữa KNOWLEDGE_VERSION (DE-KNOWLEDGE-VERSION) và KNOWLEDGE_MANAGEMENT (DE-KNOWLEDGE-MANAGEMENT): chưa rõ cardinality.
- Quan hệ REL-DE-KNOWLEDGE-VERSION-RELATES-TO-DE-USERS giữa KNOWLEDGE_VERSION (DE-KNOWLEDGE-VERSION) và users (DE-USERS): chưa rõ cardinality.
- Quan hệ REL-DE-USER-ROLE-DOCUMENTS-DETAIL-RELATES-TO-DE-DOCUMENTS giữa user_role_documents_detail (DE-USER-ROLE-DOCUMENTS-DETAIL) và DOCUMENTS (DE-DOCUMENTS): chưa rõ cardinality.
- Quan hệ REL-DE-USER-ROLE-DOCUMENTS-DETAIL-RELATES-TO-DE-ROLES giữa user_role_documents_detail (DE-USER-ROLE-DOCUMENTS-DETAIL) và roles (DE-ROLES): chưa rõ cardinality.
- Quan hệ REL-DE-USER-ROLE-DOCUMENTS-DETAIL-RELATES-TO-DE-USERS giữa user_role_documents_detail (DE-USER-ROLE-DOCUMENTS-DETAIL) và users (DE-USERS): chưa rõ cardinality.
- Quan hệ REL-DE-USER-ROLE-KNOWLEDGE-DETAIL-RELATES-TO-DE-KNOWLEDGE-MANAGEMENT giữa user_role_knowledge_detail (DE-USER-ROLE-KNOWLEDGE-DETAIL) và KNOWLEDGE_MANAGEMENT (DE-KNOWLEDGE-MANAGEMENT): chưa rõ cardinality.
- Quan hệ REL-DE-USER-ROLE-KNOWLEDGE-DETAIL-RELATES-TO-DE-ROLES giữa user_role_knowledge_detail (DE-USER-ROLE-KNOWLEDGE-DETAIL) và roles (DE-ROLES): chưa rõ cardinality.
- Quan hệ REL-DE-USER-ROLE-KNOWLEDGE-DETAIL-RELATES-TO-DE-USERS giữa user_role_knowledge_detail (DE-USER-ROLE-KNOWLEDGE-DETAIL) và users (DE-USERS): chưa rõ cardinality.
- Quan hệ REL-DE-VERSION-DOCUMENT-RELATES-TO-DE-DOCUMENTS giữa VERSION_DOCUMENT (DE-VERSION-DOCUMENT) và DOCUMENTS (DE-DOCUMENTS): chưa rõ cardinality.
