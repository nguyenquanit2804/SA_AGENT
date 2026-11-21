---
name: msb-architecture-diagrams
description: Vẽ/sửa sơ đồ Application Architecture, Deployment, Service profile, GPU platform của MSB Intelligence (MI) bằng Mermaid theo style chuẩn của nhóm SA.
---

# Sơ đồ kiến trúc MSB Intelligence (Application · Deployment · Service profile · GPU)

Dùng khi người dùng (SA lead MI) yêu cầu vẽ mới, vẽ lại từ drawio/ảnh/slide, hoặc chỉnh sơ đồ **application architecture**, **deployment architecture**, **service profile**, **GPU inference platform**. Integration dùng skill `msb-integration-diagrams`, sequence dùng `msb-sequence-diagrams`.

## Quy tắc bắt buộc (mọi loại)

1. **Giữ đủ mọi kết nối** và **giữ các phần nằm ngang vẫn nằm ngang**. Nếu Mermaid không làm được cả hai (ví dụ mũi tên ngang làm khối hai bên bị đẩy xuống), không khai báo mũi tên đó trong `.mmd`, ghi chú `%%` lý do, rồi **vẽ bổ sung mũi tên vào SVG/PNG sau khi render** (chèn `<path>` + marker vào SVG theo toạ độ đo bằng `getBoundingClientRect`, rồi xuất PNG từ SVG đã sửa). Báo người dùng rằng render lại từ `.mmd` sẽ mất các mũi tên này.
2. **Không tự đổi tên** thành phần. Tên chuẩn hiện hành: Edge Gateway, AI gateway internal, AI gateway external, Doc processing Manager / Library / Setup, event streaming platform.
3. Chỉ sửa đúng phạm vi người dùng yêu cầu; phần họ nói "chưa cần sửa" thì để nguyên.
4. Restyle cả bộ → lưu **bộ mới theo phiên bản** (`v2`, `v3`…), không ghi đè bản cũ, trừ khi người dùng nói ghi đè.
5. Phải chạy được trên **mermaid.live (Mermaid 12.x)**: không dùng `cycleBreakingStrategy` trong khối `elk`.

## Header chuẩn (Application / Deployment / GPU)

```yaml
---
title: MSB Intelligence - <Tên sơ đồ>
config:
  layout: elk
  elk:
    considerModelOrder: NODES_AND_EDGES
    forceNodeModelOrder: true
    nodePlacementStrategy: SIMPLE
  theme: base
  themeVariables:
    fontFamily: Arial
    fontSize: 13px
    primaryColor: "#FFFFFF"
    primaryTextColor: "#1F2937"
    primaryBorderColor: "#1666A8"
    lineColor: "#000000"
    clusterBkg: "#FFFFFF"
    clusterBorder: "#1666A8"
  flowchart:
    curve: linear
    nodeSpacing: 12
    rankSpacing: 24
    padding: 8
    wrappingWidth: 160      # GPU platform: 200
    subGraphTitleMargin:
      top: 4
      bottom: 6
---
flowchart TB
```

## Application architecture

- Hướng `TB`. Người dùng là node trên cùng: `n1["👤<br/><b>Internal Staff</b>"]`, `n2["👤<br/><b>Admin</b>"]`.
- Cấp: **Zone** (ví dụ MSB Intelligence Platform Frontend, MSB Intelligence Platform, Enterprise Internal Integration…) → **Component** (subgraph, tiêu đề `<b>…</b>`) → **Capability** (node chữ thường, tên ngắn).
- Capability xếp lưới bằng **hàng vô hình**: `subgraph r7[" "]` + `direction LR`, 2–3 capability mỗi hàng, nối `n8 ~~~ n9`; các hàng nối `r7 ~~~ r10 ~~~ r13`; component nối ngang `g4 ~~~ g6 ~~~ g16` để giữ thứ tự. Hàng vô hình: `style rX fill:transparent,stroke:transparent`.
- Màu (nền luôn trắng):
  - Node capability: `fill:#FFFFFF,stroke:#1666A8,stroke-width:1.2px,color:#1F2937,font-weight:bold`
  - Zone/Component của MI: `fill:#FFFFFF,stroke:#1666A8,stroke-width:3px,color:#123B5D`
  - Hệ thống MSB/Enterprise (Bank Integration, Enterprise Internal Integration, Partner Integration, MSB Share services, Share Services, Legacy Systems, Enterprise Runtime, AWS Managed Services): `stroke:#123B5D,stroke-width:3px`
  - 3rd Party / Model as a Service / Voice: `stroke:#7B2CBF,stroke-width:3px`
- Đường nối cấp zone (`g3 --> g43`), dày: `linkStyle … stroke:#000000,stroke-width:3px`. Dùng `~~~` để căn bố cục, không dùng cho quan hệ thật.

## Service profile

- Cùng cấu trúc application nhưng **một tông xanh dịu**: viền `#6B93B8`, nền nhóm `#F6F9FC`, nền component `#DDEAF5`, chữ `#1E3A5F`; capability `fill:#FFFFFF,stroke:#6B93B8,stroke-width:1.2px`.
- Không thêm năng lực người dùng không nêu. Ví dụ đã chốt: Edge gateway không có năng lực "Gateway"; Integration gateway → Routing; Workspace manager → Workspace management; Document parse không có OCR.
- Bản không có lớp nhóm ngoài (v2) để riêng thư mục `service profile\v2`.

## Deployment architecture

- Hướng `TB`, header như trên; sơ đồ rộng render với chiều rộng lớn (≈3500px CSS).
- Node: `fill:#FFFFFF,stroke:#1666A8,stroke-width:1.2px,color:#1F2937,font-weight:bold`. Cụm/zone: `stroke:#1666A8,stroke-width:3px,color:#123B5D`.
- Màu nền theo hạ tầng (giữ như bản gốc drawio):
  - GreenNode VKS, AWS MSB VPC, AWS Bedrock: `fill:#fff2cc,stroke:#d6b656,stroke-width:3px`
  - GreenNode managed services, GreenNode Virtual Machine: `fill:#d5e8d4,stroke:#82b366,stroke-width:3px`
  - DMS Zone: `fill:#dae8fc,stroke:#6c8ebf,stroke-width:3px`
  - AWS Managed Services, Partner/Bank Integration, MSB Share services, Legacy Systems: `fill:#DEE0E3,stroke:#123B5D,stroke-width:2px`
  - Model as a Service, Voice: `fill:#F5F3FF,stroke:#7B2CBF,stroke-width:2px`; 3rd Party: `stroke:#7B2CBF,stroke-width:3px`
  - Enterprise External/Internal Integration, Share Services, Enterprise Runtime: `stroke:#123B5D,stroke-width:3px`
  - LB: `fill:#FAFAFA,stroke:#005073,stroke-width:1.2px`; dịch vụ AWS lẻ: `stroke:#123B5D,stroke-width:1.2px`
- Bố cục 3 cột: `subgraph LCOL[" "]` – khối chính – `subgraph RCOL[" "]` (trong suốt), nối `~~~`. Mũi tên từ GreenNode VKS sang hai bên (VStorage, 2 LB, DMS Zone, Enterprise External Integration) vẽ bổ sung trên ảnh theo Quy tắc 1.
- Tên trong deployment phải khớp application architecture (3 gateway, event streaming platform trong System…). Khi so sánh hai sơ đồ, liệt kê khác biệt theo mục đánh số rồi chỉ sửa mục được duyệt.
- Đường nối: `linkStyle … stroke:#000000,stroke-width:3px`.

## GPU inference platform

- Style như application; các tầng là subgraph đánh số `<b>1. CONSUMER</b>`, `<b>2. ACCESS and CONTROL - VKS CPU node pool</b>`…, mỗi tầng `direction LR`. `wrappingWidth: 200`. ELK không đảm bảo thứ tự rack/GPU tuyệt đối; nếu lệch, báo người dùng.

## Render & lưu

- Dùng Mermaid 12 (cùng bản mermaid.live): `npm i @mermaid-js/mermaid-cli@12 mermaid@12 @mermaid-js/layout-elk`; puppeteer config `{"args":["--no-sandbox"],"executablePath":"/usr/bin/google-chrome"}`.
- Xuất SVG trước, đọc chiều rộng `viewBox`, rồi PNG: `mmdc -i X.mmd -o X.png -b white -s 2 --size <width>` để chữ không bị thu nhỏ.
- Xem lại ảnh (crop vùng vừa sửa) trước khi báo xong.
- Thư mục của người dùng: `…\AI_Platform\Mermaid\source\<Nhóm>\` cho `.mmd`, `…\Mermaid\image\<Nhóm>\` cho PNG/SVG cùng tên (Application, Deployment, service profile, DB…). Ghi qua device bridge; không xoá được bằng tool thì dùng computer use trên File Explorer khi người dùng cho phép.
