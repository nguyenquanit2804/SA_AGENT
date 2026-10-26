# Architecture Operating Platform

**Nền tảng AI-native cho Kỹ thuật & Quản trị Kiến trúc**

Một nền tảng AI-native giúp Solution Architect khám phá kiến trúc hiện hữu, thiết kế kiến trúc mục tiêu, kiểm tra implementation so với baseline đã phê duyệt, và quản trị các thay đổi kiến trúc dựa trên evidence, validation tất định (deterministic) và sự phê duyệt của con người.

> **Nguyên tắc sản phẩm:** Architecture Model là nguồn sự thật về mặt ngữ nghĩa. Sơ đồ và tài liệu chỉ là các view được sinh ra từ model. AI đề xuất; engine tất định kiểm tra; người có thẩm quyền phê duyệt.

## 1. Tầm nhìn sản phẩm

Công việc kiến trúc trong một ngân hàng lớn nằm rải rác ở tài liệu, sơ đồ, source code, cấu hình, repository và kiến thức của từng cá nhân. Các artifact này thường không nhất quán, khó duy trì và không gắn với implementation thực tế.

Architecture Operating Platform hướng tới việc thiết lập một vòng đời kiến trúc có quản trị, trong đó thông tin kiến trúc có thể được khám phá, cấu trúc hóa, thiết kế, kiểm tra và duy trì liên tục.

Nền tảng được thiết kế để:

- Reverse-engineer kiến trúc hiện hữu từ các evidence sẵn có.
- Duy trì một Architecture Model chuẩn (canonical), có phiên bản.
- Sinh và đồng bộ các architecture view và deliverable.
- Hỗ trợ phân tích requirement, thiết kế giải pháp và mô hình hóa dữ liệu.
- Khám phá kiến trúc implementation và đánh giá mức độ tuân thủ (conformance).
- Phát hiện architecture drift và quản lý finding, exception và remediation.
- Thiết lập traceability từ requirement và evidence, qua các quyết định kiến trúc, đến việc xác minh implementation.

### Người dùng mục tiêu

- Solution Architect
- Application Architect và Platform Architect
- Enterprise Architect
- Bộ phận Architecture Governance và Model Steward
- Các đội implementation tham gia vào conformance và remediation kiến trúc

### Pilot ban đầu

**Mobile Banking — Chuyển khoản liên ngân hàng NAPAS**

Pilot tập trung vào việc reverse-engineer và quản trị một luồng giao dịch hiện hữu đi qua Mobile Banking, ePayment, Core Banking và NAPAS. Các tương tác, API, callback, event và data mapping thực tế phải được chứng minh bằng evidence, hoặc được đánh dấu rõ là unknown (chưa biết) hoặc inferred (suy luận).

## 2. Nguyên tắc sản phẩm

1. **Model-first:** Architecture Model chuẩn là nguồn sự thật về ngữ nghĩa.
2. **Dựa trên evidence:** Các khẳng định kiến trúc phải truy vết được về nguồn khi có evidence.
3. **AI hỗ trợ, con người quản trị:** AI tạo ra candidate và khuyến nghị; AI không phê duyệt baseline hay exception.
4. **Validation tất định:** Tính toàn vẹn cấu trúc, ràng buộc quan hệ và các standard đã cấu hình được kiểm tra bằng rule tất định khi có thể.
5. **Baseline đã phê duyệt là bất biến:** Baseline đã phê duyệt không bao giờ bị ghi đè âm thầm. Mọi thay đổi tạo ra version mới.
6. **Sự không chắc chắn phải được nêu rõ:** Fact, inference, assumption và unknown phải luôn phân biệt được.
7. **Đồng bộ có kiểm soát:** Thay đổi đối với model, view, tài liệu và implementation được quản lý qua các workflow tường minh.
8. **Giao hàng từng bước:** Giao các năng lực hữu ích theo từng bước, không đòi hỏi toàn bộ nền tảng phải có ngay trong release đầu tiên.
9. **Độc lập công nghệ:** Giữ model ngữ nghĩa, validation rule và vòng đời quản trị độc lập với một AI model, vendor hay công cụ render sơ đồ cụ thể.
10. **Quản trị chuẩn ngân hàng:** Áp dụng kiểm soát truy cập, phân loại dữ liệu, khả năng audit, thẩm quyền phê duyệt và traceability xuyên suốt vòng đời.

## 3. Lộ trình release

| Release | Tên | Kết quả chính |
|---|---|---|
| R1 | Architecture Discovery & Baseline | Khám phá kiến trúc hiện hữu, review evidence, quản lý model chuẩn, sinh view và phát hành baseline có quản trị. |
| R2 | Architecture Design & Intelligence | Phân tích requirement, khám phá architecture context, thiết kế các phương án giải pháp, mô hình hóa dữ liệu, đánh giá kiến trúc và sinh deliverable. |
| R3 | Architecture Conformance & Drift | Khám phá kiến trúc implementation, kiểm tra standard, phát hiện drift, quản lý finding và exception, xác minh remediation. |
| R4 | Enterprise Architecture Intelligence & Governance | Xây dựng năng lực phân tích kiến trúc cấp doanh nghiệp, view về capability và portfolio, phân tích tác động, quản trị và các chỉ số đo lường. |
| R5 | Architecture Operating Platform | Điều phối các workflow kiến trúc AI-native xuyên suốt vòng đời kiến trúc và tích hợp với quy trình vận hành của tổ chức. |

Lộ trình mô tả định hướng sản phẩm. Phạm vi và nghiệm thu của từng release vẫn phụ thuộc vào các URD liên quan và kế hoạch giao hàng đã được phê duyệt.

## 4. Danh mục requirement

### R1 — Architecture Discovery & Baseline

| ID | URD | Mục đích |
|---|---|---|
| URD-01 | Project & Architecture Workspace Management | Quản lý project kiến trúc, phạm vi, thành viên và trạng thái workspace. |
| URD-02 | Architecture Source Ingestion & Evidence Management | Nạp các source artifact và quản lý evidence có thể truy vết. |
| URD-03 | AI-powered Architecture Reverse Engineering | Khám phá các entity, relationship và flow ứng viên (candidate). |
| URD-04 | Architecture Model & Relationship Management | Quản lý model chuẩn và thực thi các quy tắc cấu trúc và ngữ nghĩa. |
| URD-05 | Architecture View Generation & Synchronization | Sinh các architecture view dựa trên model và theo dõi trạng thái đồng bộ. |
| URD-06 | AI-assisted Architecture Review Workspace | Review evidence, đề xuất, diff và các validation finding. |
| URD-07 | Architecture Versioning, Decisions & Baseline Governance | Quản lý quyết định kiến trúc, version, phê duyệt và baseline bất biến. |

### R2 — Architecture Design & Intelligence

| ID | URD | Mục đích |
|---|---|---|
| URD-08 | Requirement Ingestion & Analysis | Cấu trúc hóa requirement, phát hiện điểm mơ hồ và mâu thuẫn, duy trì traceability. |
| URD-09 | Architecture Context & Capability Discovery | Khám phá các capability, reusable asset, hệ thống, standard và ràng buộc liên quan. |
| URD-10 | AI-assisted Solution Architecture Design | Sinh và so sánh các phương án giải pháp và candidate architecture model. |
| URD-11 | Architecture Data Modeling & ERD Design | Thiết kế logical data model và sinh ERD nhất quán. |
| URD-12 | Architecture Assessment & Deliverable Generation | Đánh giá độ bao phủ và mức tuân thủ standard của kiến trúc, sau đó sinh deliverable có traceability. |

### R3 — Architecture Conformance & Drift

| ID | URD | Mục đích |
|---|---|---|
| URD-13 | Implementation Architecture Discovery | Khám phá kiến trúc implementation từ source, cấu hình, deployment và các evidence runtime được cấp quyền. |
| URD-14 | Architecture Conformance & Standards Checking | Đánh giá kiến trúc so với baseline đã phê duyệt và các standard có version. |
| URD-15 | Architecture Drift, Findings & Exception Management | Phân loại drift, quản lý finding và exception, theo dõi người chịu trách nhiệm và việc đóng finding. |
| URD-16 | Architecture Remediation & Change Synchronization | Đề xuất remediation, quản trị thay đổi model, đồng bộ artifact và xác minh kết quả. |

### R4 và R5

Requirement chi tiết được duy trì trong `ROADMAP.md` và các URD tương ứng khi chúng được định nghĩa và phê duyệt.

## 5. Kiến trúc tổng quan

Nền tảng tách biệt model ngữ nghĩa, AI workflow, engine tất định và các kiểm soát quản trị.

```mermaid
flowchart TB
    Sources["Nguồn kiến trúc<br/>Tài liệu, Sơ đồ, Code,<br/>Cấu hình, Requirement"]
    Discovery["AI Workflow<br/>Khám phá & Thiết kế"]
    Evidence["Evidence & Assertion"]
    Model["Architecture Model chuẩn"]
    Engine["Engine tất định<br/>Schema, Relationship, Validation"]
    Views["View & Deliverable<br/>Mermaid, ERD, SAD"]
    Governance["Review, Quyết định,<br/>Phê duyệt & Versioning"]
    Implementation["Nguồn Implementation<br/>CI/CD, IaC, Runtime Inventory"]
    Conformance["Engine Conformance & Drift"]
    Findings["Finding, Exception<br/>& Remediation"]

    Sources --> Discovery
    Discovery --> Evidence
    Evidence --> Model
    Model --> Engine
    Engine --> Views
    Model --> Governance
    Implementation --> Conformance
    Model --> Conformance
    Conformance --> Findings
    Findings --> Governance
    Governance -->|"Thay đổi đã phê duyệt"| Model
```

Sơ đồ này mang tính khái niệm. Nó không quy định topology triển khai, ngôn ngữ lập trình, database, nhà cung cấp AI hay workflow engine cụ thể nào.

### Các thành phần logic cốt lõi

- **Quản lý project và workspace:** Tổ chức phạm vi kiến trúc và quyền truy cập.
- **Quản lý nguồn và evidence:** Lưu giữ nguồn gốc (provenance), phiên bản nguồn và locator của evidence.
- **Tầng AI workflow:** Hỗ trợ khám phá, phân tích, thiết kế, đánh giá và đề xuất remediation.
- **Dịch vụ model chuẩn:** Quản lý các entity có kiểu và các relationship chuẩn.
- **Engine tất định:** Kiểm tra schema, tham chiếu, ràng buộc quan hệ, quy tắc vòng đời và các standard đã cấu hình.
- **Sinh view và deliverable:** Sinh sơ đồ, ERD, tài liệu kiến trúc và traceability matrix dựa trên model.
- **Quản trị và versioning:** Kiểm soát review, phê duyệt, phát hành baseline, quyết định và exception.
- **Khám phá implementation và conformance:** Tạo implementation snapshot và so sánh với baseline đã phê duyệt.
- **Tầng tích hợp:** Kết nối các repository, hệ thống nguồn, công cụ kỹ thuật và workflow tổ chức được cấp quyền.

Đây là các trách nhiệm logic, không nhất thiết là các service triển khai riêng biệt trong bản implementation đầu tiên.

## 6. Architecture Model chuẩn

Baseline model hiện tại là **v0.2**, gồm 13 loại entity và 23 mục trong relationship catalogue chuẩn.

### 6.1 Các loại entity

| # | Loại entity | Mục đích |
|---:|---|---|
| 1 | `System` | Hệ thống và nền tảng nội bộ hoặc bên ngoài. |
| 2 | `Application` | Ứng dụng như mobile, web và backend. |
| 3 | `ApplicationComponent` | Module ứng dụng, frontend shell, micro-frontend và shared library. |
| 4 | `Service` | Service cung cấp hoặc sử dụng capability. |
| 5 | `ServiceCapability` | Một capability do service cung cấp ra ngoài. |
| 6 | `Interface` | API, event interface, messaging interface hoặc một hợp đồng service khác. |
| 7 | `Event` | Event nghiệp vụ (domain), tích hợp (integration) hoặc hệ thống (system). |
| 8 | `DataEntity` | Một khái niệm dữ liệu logic cùng các thuộc tính của nó. |
| 9 | `DataStore` | Biểu diễn logic của một tài nguyên lưu trữ dữ liệu. |
| 10 | `Actor` | Con người, ứng dụng hoặc hệ thống tham gia vào một use case. |
| 11 | `UseCase` | Một use case nghiệp vụ hoặc hệ thống. |
| 12 | `Flow` | Một luồng xử lý chính (main), thay thế (alternate) hoặc ngoại lệ (exception) gắn với một use case. |
| 13 | `FlowStep` | Một bước trong flow, gồm hành động, gọi service, điều kiện, event và chờ đợi. |

### 6.2 Relationship catalogue chuẩn

23 mục relationship được nhóm lại dưới đây cho dễ đọc. Định nghĩa từng relationship, loại endpoint, cardinality và thuộc tính được quy định trong `relationships.yaml`.

| ID | Relationship | Ý nghĩa |
|---|---|---|
| R01–R04, R17 | `contains` | Quan hệ chứa về mặt cấu trúc của application, service, data store, component và flow step. |
| R05 | `uses` | Một application component sử dụng một service. |
| R06 | `depends-on` | Một application component phụ thuộc vào component khác. |
| R07 | `provides` | Một service cung cấp một service capability. |
| R08 | `exposed-by` | Một service capability được phơi ra qua một interface. |
| R09 | `calls` | Một service gọi một service hoặc system khác. |
| R10 | `owns` | Một service sở hữu một logical data entity. |
| R11 | `accesses` | Một service truy cập một data store. |
| R12 | `stored-in` | Một logical data entity được lưu trong một data store. |
| R13 | `publishes` | Một service hoặc system phát (publish) một event. |
| R14 | `subscribes` | Một service hoặc system đăng ký nhận (subscribe) một event. |
| R15 | `participates-in` | Một actor tham gia vào một use case. |
| R16 | `realized-by` | Một use case được hiện thực hóa bởi một hoặc nhiều flow. |
| R18 | `invokes` | Một flow step gọi một service capability. |
| R19 | `triggers` | Một flow step kích hoạt một event. |
| R20 | `reads` | Một flow step đọc một logical data entity. |
| R21 | `writes` | Một flow step ghi một logical data entity. |
| R22 | `transitions-to` | Một flow step chuyển sang một step khác trong cùng flow. |
| R23 | `relates-to` | Một logical data entity liên quan đến một logical data entity khác. |

**Quy tắc mô hình hóa:**

- Relationship giữa các entity nằm trong collection `Relationship[]` chuẩn, không lặp lại trong các field của entity.
- Thuộc tính nội tại (intrinsic) của flow step, như điều kiện và cách chờ, nằm trên `FlowStep`.
- Deployment metadata và deployment topology tách biệt khỏi 13 loại entity cốt lõi.
- `DataEntity` biểu diễn khái niệm dữ liệu logic; `DataStore` biểu diễn nơi lưu trữ.
- Thông tin còn thiếu phải được giữ rõ là unknown hoặc unresolved, không được bịa ra.

## 7. Evidence, Validation & Quản trị

### Evidence và khám phá

Workflow khám phá đi theo chuỗi:

`Source Artifact → Evidence Fragment → Discovery Assertion → Proposed Model Change`

Assertion được phân biệt thành `fact`, `inference`, `assumption` và `unknown`. Các đề xuất phải giữ lại tham chiếu evidence liên quan, lý do (rationale) và nguồn gốc (provenance).

### Vòng đời validation

Model hỗ trợ ba validation profile:

- **`draft`:** Cho phép khám phá chưa đầy đủ, nhưng không cho phép lỗi schema, enum không hợp lệ, ID trùng, dangling reference và loại endpoint sai.
- **`review`:** Model phải đạt yêu cầu cao hơn về nhất quán và đầy đủ trước khi review được tiếp tục.
- **`approved`:** Model phải đạt yêu cầu đầy đủ của một baseline, chỉ chấp nhận các exception được cấp phép tường minh khi policy cho phép.

Các phép kiểm tra và mức severity thực tế được định nghĩa trong validation rule, không do AI workflow tự nghĩ ra.

### Quản lý phê duyệt và baseline

- Đề xuất do AI sinh ra không thể phê duyệt hay phát hành baseline.
- Một đề xuất được chấp nhận không có nghĩa baseline đã được phê duyệt.
- Baseline đã phê duyệt là bất biến; thay đổi sẽ tạo version mới.
- Rollback tạo version mới thay vì xóa lịch sử.
- Finding, exception và quyết định phải giữ audit trail.

### Vòng đời conformance của R3

`Approved Baseline → Implementation Snapshot → Conformance Assessment → Drift Finding → Exception hoặc Remediation → Verification`

Thiếu evidence không được hiểu là bằng chứng của việc tuân thủ. Một exception đã phê duyệt không xóa finding gốc.

## 8. Cấu trúc repository

Repository được tổ chức quanh requirement sản phẩm, model chuẩn, AI workflow, engine tất định và các view được sinh ra.

```text
.
├── README.md
├── baseline/
│   ├── PRODUCT.md
│   ├── ROADMAP.md
│   ├── SCOPE.md
│   ├── URD-INDEX.md
│   ├── ARCHITECTURE.md
│   ├── MODEL-SPECIFICATION.md
│   ├── architecture.schema.json
│   ├── relationships.yaml
│   ├── validation-rules.yaml
│   ├── VIEW-SPECIFICATIONS.md
│   ├── EVIDENCE-SPECIFICATION.md
│   ├── AI-WORKFLOWS.md
│   ├── GOVERNANCE.md
│   ├── SECURITY-AND-DATA-GOVERNANCE.md
│   ├── VERSIONING-AND-CHANGE.md
│   ├── ENGINEERING-STANDARDS.md
│   ├── NFR.md
│   ├── TEST-STRATEGY.md
│   ├── GLOSSARY.md
│   ├── DECISION-LOG.md
├── urds/
│   ├── r1
│   │   ├── Cross-URD Requirements.md
│   │   ├── URD-01.md
│   │   ├── ...
│   │   ├── URD-07.md
│   ├── r2
│   │   ├── Cross-URD Requirements.md
│   │   ├── URD-08.md
│   │   ├── ...
│   │   ├── URD-12.md
│   ├── r3
│   │   ├── Cross-URD Requirements.md
│   │   ├── URD-13.md
│   │   ├── ...
│   │   └── URD-16.md
├── model/
├── skills/
├── workflows/
├── engine/
├── views/
├── examples/
└── tests/
```

Đây là cấu trúc logic dự kiến. Các thư mục và file URD sẽ được tạo dần khi implementation và tài liệu được tổ chức; không được mặc định chúng đã tồn tại chỉ vì có trong danh sách này.

### Tài liệu chính

| Tài liệu | Trách nhiệm |
|---|---|
| `PRODUCT.md` | Tầm nhìn, nguyên tắc và người dùng mục tiêu của sản phẩm. |
| `ROADMAP.md` | Lộ trình release và thứ tự giao hàng. |
| `SCOPE.md` | Trong phạm vi, ngoài phạm vi và ranh giới release. |
| `URD-INDEX.md` | Danh mục URD và việc gán URD vào release. |
| `ARCHITECTURE.md` | Kiến trúc logic và các quyết định thiết kế chính. |
| `MODEL-SPECIFICATION.md` | Ngữ nghĩa model chuẩn và định nghĩa entity. |
| `architecture.schema.json` | Schema máy đọc được dùng để validate model. |
| `relationships.yaml` | Định nghĩa và ràng buộc của các relationship chuẩn. |
| `validation-rules.yaml` | Rule validation tất định và các lifecycle profile. |
| `VIEW-SPECIFICATIONS.md` | Các view được hỗ trợ và quy tắc sinh/đồng bộ view. |
| `EVIDENCE-SPECIFICATION.md` | Source artifact, evidence fragment và provenance. |
| `AI-WORKFLOWS.md` | Các AI workflow và ranh giới của đề xuất. |
| `GOVERNANCE.md` | Quản trị review, phê duyệt, baseline và exception. |
| `SECURITY-AND-DATA-GOVERNANCE.md` | Kiểm soát truy cập, phân loại dữ liệu, quyền riêng tư và audit. |
| `VERSIONING-AND-CHANGE.md` | Versioning, ChangeSet, xử lý conflict và migration. |
| `ENGINEERING-STANDARDS.md` | Quy ước kỹ thuật và chất lượng implementation. |
| `NFR.md` | Yêu cầu phi chức năng và chỉ tiêu đo lường được. |
| `TEST-STRATEGY.md` | Kiểm thử unit, integration, validation, workflow và nghiệm thu. |
| `GLOSSARY.md` | Thuật ngữ chuẩn. |
| `DECISION-LOG.md` | Các quyết định kiến trúc và sản phẩm kèm lý do. |

## 9. Nguyên tắc kỹ thuật và chất lượng

### Trách nhiệm của AI và của logic tất định

Dùng AI khi cần diễn giải, tổng hợp hoặc suy luận:

- Trích xuất thông tin kiến trúc từ nguồn phi cấu trúc.
- Đề xuất các entity, relationship và flow ứng viên.
- Phân tích requirement và so sánh các phương án giải pháp.
- Giải thích finding và đề xuất remediation.

Dùng logic tất định ở mọi nơi tính đúng đắn có thể diễn đạt bằng rule tường minh:

- Validation schema và relationship.
- Tính toàn vẹn của ID và tham chiếu.
- Ràng buộc cardinality và vòng đời.
- Diff giữa các version và việc áp dụng ChangeSet.
- Phân quyền phê duyệt và tính bất biến của baseline.
- Thực thi rule và metadata đánh giá có thể tái lập.

Output của AI phải qua structural validation trước khi đi vào workflow review có quản trị.

### Kiểm thử

Chiến lược kiểm thử cần bao gồm:

- Test cho rule schema và relationship.
- Fixture model hợp lệ và không hợp lệ cho mọi validation rule đang bật.
- Test về traceability và provenance của evidence.
- Test AI workflow về sự không chắc chắn, mâu thuẫn và các khẳng định không có căn cứ.
- Test phê duyệt và phân quyền, bao gồm các nỗ lực vượt qua cơ chế quản trị.
- Test versioning, conflict và migration.
- Test sinh view và phát hiện view lỗi thời (stale).
- Test vòng đời conformance, exception, remediation và verification của R3.
- Test nghiệm thu end-to-end cho pilot chuyển khoản liên ngân hàng NAPAS.

### Yêu cầu phi chức năng

Các chỉ tiêu về hiệu năng, quy mô, tính sẵn sàng, khôi phục và đồng thời được quy định trong `NFR.md`. Các chỉ tiêu chỉ là tạm thời cho đến khi được đo, review và phê duyệt. Mọi tuyên bố về hiệu năng phải có test lặp lại được và điều kiện test được ghi nhận.

## 10. Bắt đầu

Repository này ban đầu đóng vai trò đặc tả sản phẩm và baseline kỹ thuật. Cách chạy ứng dụng, cài đặt, triển khai và lệnh test sẽ được ghi lại khi implementation và toolchain tương ứng được thiết lập.

Trình tự làm quen được khuyến nghị:

1. Đọc `PRODUCT.md`, `ROADMAP.md` và `SCOPE.md`.
2. Xem `URD-INDEX.md` và các URD của release mục tiêu.
3. Nắm `MODEL-SPECIFICATION.md`, `architecture.schema.json` và `relationships.yaml`.
4. Xem `validation-rules.yaml` và `EVIDENCE-SPECIFICATION.md`.
5. Đọc `AI-WORKFLOWS.md`, `GOVERNANCE.md` và `VERSIONING-AND-CHANGE.md`.
6. Xem `TEST-STRATEGY.md` và `NFR.md` trước khi implement.
7. Dùng pilot Mobile Banking — NAPAS Interbank Transfer để kiểm chứng workflow end-to-end.

Không được mặc định repository có thể cài đặt hay chạy được cho đến khi các điều kiện tiên quyết và lệnh chạy được ghi lại rõ ràng.

## 11. Tình trạng hiện tại

Đặc tả sản phẩm đang được phát triển dần theo lộ trình R1–R5.

- **R1:** Khám phá kiến trúc, mô hình hóa chuẩn, sinh view, review và quản trị baseline.
- **R2:** Phân tích requirement, khám phá context, thiết kế giải pháp, mô hình hóa dữ liệu, đánh giá và sinh deliverable.
- **R3:** Khám phá implementation, kiểm tra conformance, quản lý drift, exception và xác minh remediation.
- **R4–R5:** Phân tích kiến trúc doanh nghiệp, quản trị và các workflow vận hành kiến trúc.

Việc hoàn thành một release phải được xác định bằng tiêu chí nghiệm thu đã phê duyệt và bằng chứng kiểm thử, không chỉ bằng việc tài liệu đã tồn tại.

## 12. Tài liệu liên quan

Nên bắt đầu với:

- `PRODUCT.md` — tầm nhìn và nguyên tắc sản phẩm.
- `ROADMAP.md` — thứ tự release.
- `URD-INDEX.md` — requirement chức năng.
- `MODEL-SPECIFICATION.md` — model chuẩn.
- `ARCHITECTURE.md` — kiến trúc nền tảng.
- `GOVERNANCE.md` — kiểm soát phê duyệt và baseline.
- `TEST-STRATEGY.md` — cách kiểm chứng.
- `DECISION-LOG.md` — các quyết định đã ghi nhận.
