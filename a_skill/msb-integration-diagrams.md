---
name: msb-integration-diagrams
description: Vẽ/sửa sơ đồ Integration (Mdoc, CI, KC, AI Gateway) của MSB Intelligence bằng Mermaid theo INTEGRATION_STYLE_GUIDE: màu viền theo chủ sở hữu, nền trắng, look neo.
---

# Sơ đồ Integration MSB Intelligence

Chuẩn đã duyệt 20/11/2026 (`Mermaid\style guide\INTEGRATION_STYLE_GUIDE.md`). Áp dụng cho `Mdoc/integration` (08–14), `CI` (15–21), `KC` (01–07 + bản tách 1ofN), `AI Gateway` (01–08) và mọi sơ đồ integration mới.

## Nguyên tắc

- **Màu viền = chủ sở hữu**, **hình dạng = loại khối**. Mọi khối/vùng nền trắng `#FFFFFF`, có bóng (`look: neo`).
- Giữ đủ mọi kết nối và khối; FE (Document Intelligence) luôn đứng sát Staff trong sơ đồ Mdoc.
- Hướng `flowchart LR`: bên gọi bên trái, bên được gọi bên phải.
- Restyle cả bộ → lưu bộ mới (`v3`, `v4`…), không ghi đè.

## Bảng màu

| Nhóm | Dùng cho | Viền |
|---|---|---|
| Người dùng | Staff, Admin | `#4B5563` |
| Web / Frontend | Document Intelligence, Admin Portal, Knowledge center, Shell App | `#C026D3` |
| MSB AI Platform | Edge Gateway, AI Gateway Internal/External, Manager, Engine, Model Serving, Prompt Manager, Retrieval, AI services, DB của platform | `#F5A03A` |
| On-premises / Private cloud (GreenNode) | vùng bao ngoài | `#F5A03A` |
| MSB Enterprise | MSB systems, Single API Platform, Legacy (ECM, e-IAM…), MSB Shared Services (Object storage, VStorage, ELK), IDE/CLI, Kong Bridge | `#1E3A5F` |
| AWS | AWS Bedrock, Agent Runtime, MCP Gateway, Cloud LLM | `#13857F` |
| Partner / 3rd party | GreenNode MaaS, Google GE Model Garden, FPT Voicebot, Other Clouds | `#7C3AED` |

Khối 2px, vùng 3px, chữ `#111111`.

## Hình dạng

| Loại | Cú pháp |
|---|---|
| Service/component | `id["Tên"]` |
| Người dùng | `id(["Staff"])` |
| Database/storage | `id[("Postgres")]` |
| Event streaming | `id{{"Event streaming"}}` |
| Vùng | `subgraph id["Tên"]` |

**Component luôn là 1 khối, dây nối khối–khối (không cắm vào khung).**
- 1 capability → khối mang tên component.
- ≥2 capability → tên in đậm + capability chữ nhỏ bên dưới:
  `fm["<b>File Manager</b><br/><span style='font-size:13px;color:#4B5563'>File upload<br/>File download</span>"]:::msbai`
- Lý do: capability trong khung con làm ELK đi dây chéo, gấp khúc.

## Đường nối

| Loại | Cú pháp | Style |
|---|---|---|
| Gọi đồng bộ | `A -->\|"1.1 Get config"\| B` | `stroke:#111111,stroke-width:2px` |
| Hai chiều | `A <-->\|"…"\| B` | như trên |
| Event (publish/consume) | `A -.->\|"1.3 Publish event"\| B` | `stroke:#111111,stroke-width:2px,stroke-dasharray:6 4` |
| Tool / MCP | `A -->\|"tool"\| B` | `stroke:#2563EB,stroke-width:2px` |
| Fallback | `A -.->\|"fallback"\| B` | `stroke:#DC2626,stroke-width:2px,stroke-dasharray:6 4` |

Nhãn: `<số bước> <động từ> <đối tượng>`, ~20 ký tự/dòng, nhiều bước cùng một dây gộp một nhãn (mỗi bước một dòng `<br/>`). `linkStyle` đánh index theo thứ tự khai báo, tính cả `~~~`.

## Template

```mermaid
---
config:
  look: neo
  layout: elk
  theme: base
  themeVariables:
    fontFamily: monospace
    fontSize: 15px
    primaryColor: "#FFFFFF"
    primaryTextColor: "#111111"
    lineColor: "#111111"
    clusterBkg: "#FFFFFF"
    edgeLabelBackground: "#EEEEEE"
  elk:
    considerModelOrder: NONE
    forceNodeModelOrder: false
  flowchart:
    curve: rounded
    nodeSpacing: 30
    rankSpacing: 60
    padding: 14
---
flowchart LR
    classDef actor   fill:#FFFFFF,stroke:#4B5563,stroke-width:2px,color:#111111
    classDef web     fill:#FFFFFF,stroke:#C026D3,stroke-width:2px,color:#111111
    classDef msbai   fill:#FFFFFF,stroke:#F5A03A,stroke-width:2px,color:#111111
    classDef msb     fill:#FFFFFF,stroke:#1E3A5F,stroke-width:2px,color:#111111
    classDef aws     fill:#FFFFFF,stroke:#13857F,stroke-width:2px,color:#111111
    classDef partner fill:#FFFFFF,stroke:#7C3AED,stroke-width:2px,color:#111111

    staff(["Staff"]):::actor
    subgraph op["On-premises / Private cloud (GreenNode)"]
        subgraph plat["MSB AI Platform"]
            eg["Edge Gateway"]:::msbai
        end
    end
    staff --> eg

    linkStyle 0 stroke:#111111,stroke-width:2px
    style op   fill:#FFFFFF,stroke:#F5A03A,stroke-width:3px
    style plat fill:#FFFFFF,stroke:#F5A03A,stroke-width:3px
```

Không dùng `cycleBreakingStrategy` (Mermaid 12 / mermaid.live báo "Syntax error in text").

## Chuyển sơ đồ cũ sang chuẩn

1. Parse `.mmd`: subgraph, node, edge (tách chuỗi `a ~~~ b ~~~ c`), bỏ `classDef/style/linkStyle` cũ.
2. Gán chủ sở hữu theo tiêu đề vùng (On-premises → onprem; MSB AI Platform/MSB Intelligence → msbai; AWS/Bedrock → aws; MaaS/Google/Other Clouds/3rd/Partner → partner; MSB Shared/Internal/Legacy/MSB System → msb), ghi đè theo tên khối (Frontend/Document Intelligence/Admin Portal → web; AI Gateway → msbai; MSB System/IDE/Kong Bridge/e-IAM → msb). Node chưa thuộc vùng → msbai; node trực tiếp trong vùng on-prem → msb.
3. Gộp component (subgraph không phải vùng, chỉ chứa node chữ nhật) thành 1 khối; ánh xạ mọi dây trỏ vào capability/khung sang khối đó.
4. Sinh lại `linkStyle` theo loại dây, `style` vùng 3px theo chủ sở hữu.
5. Các điểm cần hỏi lại người dùng: vùng có thể là cloud (ví dụ "MSB Intelligence" trong AI Gateway 08), xếp nhóm Partner.

## Render, kiểm tra, lưu

- Render bằng Mermaid 12 (`@mermaid-js/mermaid-cli@12`, `mermaid@12`, `@mermaid-js/layout-elk`): SVG trước, rồi `mmdc -s 2 --size <chiều rộng viewBox>` để PNG đúng kích thước thật.
- Đo dây chéo/gấp khúc (lấy mẫu path bằng `getPointAtLength`, đếm giao cắt) để so trước/sau; sơ đồ >20 dây còn chéo nhiều → đề xuất tách theo giai đoạn (`_1of2`, `_2of2`), không tự tách.
- Mở thử một file trên mermaid.live nếu nghi lệch phiên bản.
- Lưu `source\<Nhóm>\vN\<tên>.mmd` và `image\<Nhóm>\vN\<tên>.png/.svg` (Mdoc: `Mdoc\integration\vN`).
