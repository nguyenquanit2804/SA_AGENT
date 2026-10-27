# URD-05 — Views V01–V06 (Mermaid)

Sinh từ [04-model.yaml](04-model.yaml) theo `baseline/VIEW-SPECIFICATIONS.md`. Node ID trong Mermaid dùng nguyên ID model (thay `-` bằng `_` vì Mermaid không nhận `-` trong ID). Nét đứt = phần tử là inference/assumption.

| View | model_version | Phạm vi | generation mode | sync status |
|---|---|---|---|---|
| V01 | MDL-KBM draft 2026-10-27 | Toàn SYS-KBM | auto (tay) | synchronized |
| V02 | như trên | R05 + R09 + R13/R14 | auto (tay) | synchronized |
| V03 | như trên | 4 service, 23 capability | auto (tay) | synchronized |
| V04 | như trên | deployment_topology, env prod | auto (tay) | needs-review (AS-021, AS-022) |
| V05 | như trên | UC-01/FL-01, UC-02/FL-02, UC-03/FL-03 | auto (tay) | synchronized |
| V06 | như trên | 21 DataEntity, R23 | auto (tay) | synchronized |

## V01 — Application View

```mermaid
flowchart LR
  ACT_USER([ACT-USER<br/>Người dùng nghiệp vụ])
  subgraph SYS_KBM[SYS-KBM · KBM Platform]
    subgraph APP_KBM_WEB[APP-KBM-WEB · KBM Web]
      CMP_KBM_WEB_SHELL[CMP-KBM-WEB-SHELL]
    end
    SVC_FILE[SVC-FILE<br/>FILE-SERVICE]
    SVC_IAM[SVC-IAM<br/>IAM-SERVICE]
    SVC_INT[SVC-INT<br/>RETRIEVAL-SERVICE]
    SVC_KN[SVC-KN<br/>KNOWLEDGE-SERVICE]
    DS_KBM_POSTGRES[(DS-KBM-POSTGRES)]
    DS_MINIO[(DS-MINIO)]
    DS_IAM_REDIS[(DS-IAM-REDIS)]
  end
  SYS_GATEWAY{{SYS-GATEWAY}}
  SYS_RETRIEVAL_ENGINE{{SYS-RETRIEVAL-ENGINE}}
  SYS_INGESTION_ENGINE{{SYS-INGESTION-ENGINE}}
  SYS_ANALYST_ENGINE{{SYS-ANALYST-ENGINE}}

  ACT_USER --> CMP_KBM_WEB_SHELL
  CMP_KBM_WEB_SHELL --> SVC_FILE
  CMP_KBM_WEB_SHELL -.-> SVC_KN
  CMP_KBM_WEB_SHELL -.-> SVC_IAM
  SVC_FILE --> SVC_INT
  SVC_KN --> SVC_FILE
  SVC_KN --> SVC_INT
  SVC_INT --> SYS_RETRIEVAL_ENGINE
  SVC_INT --> SYS_INGESTION_ENGINE
  SVC_INT --> SYS_ANALYST_ENGINE
  SVC_FILE --> DS_KBM_POSTGRES
  SVC_FILE --> DS_MINIO
  SVC_KN --> DS_KBM_POSTGRES
  SVC_INT -.-> DS_KBM_POSTGRES
  SVC_IAM --> DS_KBM_POSTGRES
  SVC_IAM --> DS_IAM_REDIS

  classDef inferred stroke-dasharray: 5 5
  class APP_KBM_WEB,CMP_KBM_WEB_SHELL,SYS_GATEWAY,SYS_RETRIEVAL_ENGINE,SYS_INGESTION_ENGINE,SYS_ANALYST_ENGINE inferred
```

SYS-GATEWAY không có cạnh vì model không có R09 từ Gateway (Gateway chỉ xuất hiện qua Actor ACT-GATEWAY và FS-03-01). View không tự thêm cạnh.

## V02 — Component Integration View

```mermaid
flowchart LR
  CMP_KBM_WEB_SHELL[CMP-KBM-WEB-SHELL]
  SVC_FILE[SVC-FILE]
  SVC_IAM[SVC-IAM]
  SVC_INT[SVC-INT]
  SVC_KN[SVC-KN]
  SYS_RETRIEVAL_ENGINE{{SYS-RETRIEVAL-ENGINE}}
  SYS_INGESTION_ENGINE{{SYS-INGESTION-ENGINE}}
  SYS_ANALYST_ENGINE{{SYS-ANALYST-ENGINE}}
  EVT_UPLOAD_STATUS>EVT-UPLOAD-STATUS<br/>STOMP /topic/upload-status/userId]
  EVT_INGESTION_RESULT>EVT-INGESTION-RESULT<br/>callback]

  CMP_KBM_WEB_SHELL -- "REL-010 uses" --> SVC_FILE
  CMP_KBM_WEB_SHELL -. "REL-011 uses" .-> SVC_KN
  CMP_KBM_WEB_SHELL -. "REL-012 uses" .-> SVC_IAM
  SVC_FILE -- "REL-061 sync" --> SVC_INT
  SVC_KN -- "REL-062 sync" --> SVC_FILE
  SVC_KN -- "REL-063 sync ⚠ AS-009" --> SVC_INT
  SVC_INT -- "REL-064 sync" --> SYS_RETRIEVAL_ENGINE
  SVC_INT -- "REL-065 sync" --> SYS_INGESTION_ENGINE
  SVC_INT -- "REL-066 sync" --> SYS_ANALYST_ENGINE
  SVC_FILE -- "REL-059 publishes" --> EVT_UPLOAD_STATUS
  SYS_INGESTION_ENGINE -. "REL-060 publishes" .-> EVT_INGESTION_RESULT
  EVT_INGESTION_RESULT -- "REL-067 subscribes" --> SVC_FILE
```

Web frontend nhận EVT-UPLOAD-STATUS nhưng không vẽ cạnh: R14 chỉ cho Service/System subscribe (07-findings B2).

## V03 — Service Capability View

```mermaid
flowchart TB
  subgraph D_DOC[domain: document]
    SVC_FILE[SVC-FILE]
    CAP_FILE_UPLOAD[CAP-FILE-UPLOAD]
    CAP_FILE_REVIEW[CAP-FILE-REVIEW]
    CAP_FILE_MANAGE[CAP-FILE-MANAGE]
    CAP_FILE_INGEST_CALLBACK[CAP-FILE-INGEST-CALLBACK]
    CAP_FILE_INGEST_CHECK[CAP-FILE-INGEST-CHECK]
    CAP_DOC_ACCESS[CAP-DOC-ACCESS]
    CAP_DOC_SHARE_EMAIL[CAP-DOC-SHARE-EMAIL]
    CAP_FILE_REPORT[CAP-FILE-REPORT]
    CAP_AGENT_KB_LINK[CAP-AGENT-KB-LINK]
  end
  subgraph D_IAM[domain: identity]
    SVC_IAM[SVC-IAM]
    CAP_IAM_LOGIN[CAP-IAM-LOGIN]
    CAP_IAM_USER[CAP-IAM-USER]
    CAP_IAM_PERMISSION[CAP-IAM-PERMISSION]
    CAP_IAM_VERIFY[CAP-IAM-VERIFY]
  end
  subgraph D_INT[domain: integration]
    SVC_INT[SVC-INT]
    CAP_INT_SEARCH[CAP-INT-SEARCH]
    CAP_INT_CATEGORY[CAP-INT-CATEGORY]
    CAP_INT_INGEST[CAP-INT-INGEST]
    CAP_INT_ANALYST[CAP-INT-ANALYST]
    CAP_INT_CHUNK[CAP-INT-CHUNK]
  end
  subgraph D_KN[domain: knowledge]
    SVC_KN[SVC-KN]
    CAP_KN_MANAGE[CAP-KN-MANAGE]
    CAP_KN_ADD_FILE[CAP-KN-ADD-FILE]
    CAP_KN_VERSION[CAP-KN-VERSION]
    CAP_KN_AUTHORITY[CAP-KN-AUTHORITY]
    CAP_KN_SHARE[CAP-KN-SHARE]
  end
  SVC_FILE --> CAP_FILE_UPLOAD & CAP_FILE_REVIEW & CAP_FILE_MANAGE & CAP_FILE_INGEST_CALLBACK & CAP_FILE_INGEST_CHECK & CAP_DOC_ACCESS & CAP_DOC_SHARE_EMAIL & CAP_FILE_REPORT & CAP_AGENT_KB_LINK
  SVC_IAM --> CAP_IAM_LOGIN & CAP_IAM_USER & CAP_IAM_PERMISSION & CAP_IAM_VERIFY
  SVC_INT --> CAP_INT_SEARCH & CAP_INT_CATEGORY & CAP_INT_INGEST & CAP_INT_ANALYST & CAP_INT_CHUNK
  SVC_KN --> CAP_KN_MANAGE & CAP_KN_ADD_FILE & CAP_KN_VERSION & CAP_KN_AUTHORITY & CAP_KN_SHARE
```

## V04 — Deployment View (prod)

```mermaid
flowchart TB
  subgraph TN_NET_KBM[TN-NET-KBM · network · chưa rõ]
    TN_GATEWAY[TN-GATEWAY · gateway]
    subgraph TN_VM_KBM[TN-VM-KBM · vm]
      subgraph TN_DOCKER_KBM[TN-DOCKER-KBM · docker compose]
        SVC_FILE[SVC-FILE]
        SVC_IAM[SVC-IAM]
        SVC_INT[SVC-INT]
      end
    end
    TN_EUREKA[TN-EUREKA]
    TN_PG[(TN-PG<br/>DS-KBM-POSTGRES)]
    TN_MINIO[(TN-MINIO<br/>DS-MINIO)]
    TN_REDIS[(TN-REDIS<br/>DS-IAM-REDIS)]
  end
  SVC_KN[SVC-KN<br/>chưa có deployment target]
  TN_GATEWAY -- route --> TN_DOCKER_KBM
  TN_DOCKER_KBM -- access --> TN_EUREKA
  TN_DOCKER_KBM -- access --> TN_PG
  TN_DOCKER_KBM -- access --> TN_MINIO
  TN_DOCKER_KBM -- access --> TN_REDIS

  classDef unknown stroke-dasharray: 5 5
  class TN_NET_KBM,TN_VM_KBM,TN_DOCKER_KBM,SVC_KN unknown
```

Toàn view là inference từ Dockerfile và script deploy. Environment `prod` là assumption (AS-022, confidence 0.3). Không có replica, version.

## V05 — Sequence View

### UC-01 / FL-01 — Upload và chấm chất lượng

```mermaid
sequenceDiagram
  actor ACT_USER as ACT-USER
  participant SVC_FILE as SVC-FILE
  participant DS_MINIO as DS-MINIO
  participant SVC_INT as SVC-INT
  participant SYS_ANALYST_ENGINE as SYS-ANALYST-ENGINE
  participant EVT_UPLOAD_STATUS as EVT-UPLOAD-STATUS

  ACT_USER->>SVC_FILE: Upload (FS-01-01)
  SVC_FILE-->>EVT_UPLOAD_STATUS: STARTED / METADATA_SAVED
  SVC_FILE-->>ACT_USER: Đã nhận, xử lý async (FS-01-02)
  SVC_FILE->>DS_MINIO: Lưu file gốc (FS-01-03)
  SVC_FILE-->>EVT_UPLOAD_STATUS: MINIO_UPLOAD_*
  SVC_FILE->>SVC_FILE: Checksum (FS-01-04)
  alt duplicated (FS-01-05)
    SVC_FILE-->>EVT_UPLOAD_STATUS: DUPLICATED (FS-01-06)
  else unique
    SVC_FILE->>SVC_INT: OCR + chấm điểm (FS-01-07 → CAP-INT-ANALYST)
    SVC_INT->>SYS_ANALYST_ENGINE: Chuyển tiếp (FS-01-08)
    SYS_ANALYST_ENGINE-->>SVC_FILE: Kết quả
    alt score_null (FS-01-09)
      SVC_FILE->>DS_MINIO: Xóa file (FS-01-13)
      SVC_FILE-->>EVT_UPLOAD_STATUS: FAILED
    else has_score
      SVC_FILE->>SVC_FILE: Lưu DOCUMENT_ANALYST (FS-01-10)
      SVC_FILE->>SVC_FILE: Đạt / Không đạt (FS-01-11)
      SVC_FILE->>SVC_FILE: Lưu DOCUMENTS DRAFT + version (FS-01-12)
      SVC_FILE-->>EVT_UPLOAD_STATUS: ANALYST_SAVED / COMPLETED
    end
  end
```

### UC-02 / FL-02 — Thêm tài liệu vào knowledge base

```mermaid
sequenceDiagram
  actor ACT_USER as ACT-USER
  participant SVC_KN as SVC-KN
  participant SVC_FILE as SVC-FILE
  participant SVC_INT as SVC-INT
  participant SYS_ENGINE as SYS-RETRIEVAL-ENGINE / SYS-INGESTION-ENGINE

  ACT_USER->>SVC_KN: Thêm file vào KB
  SVC_KN->>SVC_KN: Validate (FS-02-01)
  SVC_KN->>SVC_KN: Lưu KNOWLEDGE_MANAGEMENT (FS-02-02)
  SVC_KN->>SVC_FILE: Checksum / tag / version (FS-02-03, ⚠ chưa có capability)
  SVC_KN->>SVC_KN: Lưu KNOWLEDGE_MANAGEMENT_DETAIL (FS-02-04)
  SVC_KN->>SVC_INT: Ingestion upload (FS-02-05 → CAP-INT-INGEST, ⚠ path lệch)
  SVC_INT->>SYS_ENGINE: Chuyển tiếp (FS-02-06, client chưa rõ)
```

### UC-03 / FL-03 — Verify tại Gateway

```mermaid
sequenceDiagram
  participant SYS_GATEWAY as SYS-GATEWAY
  participant SVC_IAM as SVC-IAM
  participant DS_IAM_REDIS as DS-IAM-REDIS
  participant DS_KBM_POSTGRES as DS-KBM-POSTGRES

  SYS_GATEWAY->>SVC_IAM: Verify (FS-03-01 → CAP-IAM-VERIFY)
  alt api_key (FS-03-02)
    SVC_IAM->>DS_IAM_REDIS: Tra theo hash (FS-03-03)
    alt miss (FS-03-04)
      SVC_IAM->>DS_KBM_POSTGRES: Fallback DB, set cache (FS-03-05)
    end
  else jwt
    SVC_IAM->>SVC_IAM: Validate JWT (FS-03-06)
  end
  SVC_IAM-->>SYS_GATEWAY: Kết quả verify (FS-03-07)
```

UC-04/FL-04 chỉ có 1 step (FS-04-01), không vẽ sequence.

## V06 — Logical ERD

```mermaid
erDiagram
  DE_USER ||--o{ DE_DOCUMENT : "sở hữu"
  DE_DOCUMENT ||--o{ DE_DOCUMENT_VERSION : "có phiên bản"
  DE_DOCUMENT_VERSION ||--|| DE_DOCUMENT_ANALYST : "có kết quả phân tích"
  DE_DOCUMENT_VERSION ||--o{ DE_FILE_OBJECT : "trỏ tới file"
  DE_DOCUMENT ||--o{ DE_DOCUMENT_CHECKSUM : "có checksum"
  DE_DOCUMENT ||--o{ DE_DOCUMENT_SHARE : "được share"
  DE_DOCUMENT_SHARE ||--o{ DE_SHARE_RECIPIENT : "gửi tới"
  DE_DOCUMENT ||--o{ DE_CHUNK : "được chia thành"
  DE_DOCUMENT ||--o{ DE_KB_DOCUMENT : "thuộc KB"
  DE_DOCUMENT ||--o{ DE_KB_VERSION_ACTION : "bị tác động"
  DE_KNOWLEDGE_BASE ||--o{ DE_KB_DOCUMENT : "gồm tài liệu"
  DE_KNOWLEDGE_BASE ||--o{ DE_KB_VERSION : "có version"
  DE_KB_VERSION ||--o{ DE_KB_VERSION_ACTION : "ghi thao tác"
  DE_KNOWLEDGE_BASE ||--o{ DE_KB_USER_ROLE : "phân quyền"
  DE_USER ||--o{ DE_KB_USER_ROLE : "được gán"
  DE_ROLE ||--o{ DE_KB_USER_ROLE : "áp dụng"
  DE_KNOWLEDGE_BASE ||--o{ DE_AGENT_KB : "liên kết agent"
  DE_USER ||--o{ DE_USER_PERMISSION : "có quyền"
  DE_PERMISSION ||--o{ DE_USER_PERMISSION : "được gán cho"

  DE_DOCUMENT {
    string id PK
    string id_user_owner FK
    string file_name
    string status
  }
  DE_DOCUMENT_VERSION {
    string id PK
    string id_document FK
    string id_raw_change
    string file_path
  }
  DE_DOCUMENT_ANALYST {
    string id PK
    string id_raw_change FK
    string total_score
  }
  DE_DOCUMENT_CHECKSUM {
    string id PK
    string id_document FK
    string code_checksum
  }
  DE_DOCUMENT_SHARE {
    string id PK
    string document_id FK
  }
  DE_SHARE_RECIPIENT {
    string id PK
    string share_id FK
    string recipient_email
  }
  DE_AGENT_KB {
    string id PK
    string id_Knowledge FK
    string id_version FK
    string id_agent
  }
  DE_TAG {
    string id PK
    string tag_code
  }
  DE_FILE_OBJECT {
    string object_path PK
  }
  DE_KNOWLEDGE_BASE {
    string id PK
    string id_owner_manage FK
    string kb_name
  }
  DE_KB_DOCUMENT {
    string id PK
    string id_knowledge FK
    string id_document FK
  }
  DE_KB_VERSION {
    string id PK
    string id_knowledge FK
    string version
    string is_current
  }
  DE_KB_VERSION_ACTION {
    string id PK
    string version_id FK
    string document_id FK
    string action
  }
  DE_KB_USER_ROLE {
    string id PK
    string id_user FK
    string id_role FK
    string id_knowledge FK
  }
  DE_USER {
    string id PK
    string username
  }
  DE_PERMISSION {
    string id PK
    string name
  }
  DE_USER_PERMISSION {
    string id PK
    string user_id FK
    string permission_id FK
  }
  DE_API_KEY {
    string id PK
    string key
  }
  DE_ACCESS_LOG {
    string id PK
    string user_id FK
  }
  DE_ROLE {
    string id PK
  }
  DE_CHUNK {
    string document_id FK
    string kb_id FK
  }
```

ERD là logic: kiểu `string` là placeholder vì model không có kiểu dữ liệu attribute. Cạnh vắt qua ranh giới service (DE_USER→DE_DOCUMENT, DE_DOCUMENT→DE_KB_DOCUMENT) là quan hệ logic, không ngụ ý FK vật lý.
