---
name: msb-sequence-diagrams
description: Vẽ/sửa sequence diagram Mermaid của MSB Intelligence (Mdoc/IDP, KC, CI): chuyển từ sequencediagram.org, bản đầy đủ + bản cắt slide _NofM, đúng quy ước API và tên dịch vụ.
---

# Sequence diagram MSB Intelligence

Nguồn gốc thường là file `.txt` cú pháp sequencediagram.org (ví dụ `IDP\sequence\v6\*.txt`). Mỗi flow xuất **bản đầy đủ** và **bản cắt cho slide**. Khi sửa nội dung, cập nhật **cả file gốc `.txt`** để đồng bộ, rồi sinh lại `.mmd` và ảnh.

## Quy ước nội dung

- Thứ tự participant: `actor Staff` → FE (`Document Intelligence`, luôn sát Staff) → `Edge Gateway` → các service theo thứ tự gọi → model/storage ở cuối.
- Tên chuẩn: Doc processing Manager / Library / Setup (không dùng "IDP Manager/Library/Setup"); `OCR model` cho parse flow, `LLM model` cho các flow khác (participant Model Serving); `Prompt Manager`; `Object storage`; `Workflow engine`.
- Gọi prompt: `GET /prompt-management/api/v1/prompt/{code}` qua Prompt Manager **trước** bước gọi LLM; OCR (Surya) không dùng prompt.
- Gọi model: `/v1/chat/completions` qua AI Gateway.
- Extract: input text → gọi LLM trực tiếp sinh schema; input không phải text → gửi base64.
- Parse: sau Surya, crop từng block + HTML Surya → LLM model, vẽ trong `par mỗi block (song song)`.
- Upload presign-url body: `{channel, files:[{file_name, file_path, checksum, size, content_type}]}`.
- Đánh số bước `1.1`, `3.4`, `4.7.1`; mỗi giai đoạn mở đầu bằng `Note over <first>,<last>: N. Tên giai đoạn`.
- Tiêu đề: `Note over <first>,<last>: MSB Intelligence Platform – Sequence: <Flow>` ngay sau khai báo participant.
- Tham chiếu flow khác: khối xám
  ```
  rect rgb(243, 244, 246)
    Note over FE,IM: ref ▸ Upload file qua presigned URL – xem Upload flow
  end
  ```
- Dùng `alt/else`, `opt`, `loop`, `par` đúng nghĩa; phản hồi `-->>`, gọi `->>`.
- Escape ký tự trong message/note: `;`→`#59;`, `<`→`#lt;`, `>`→`#gt;`, `#` đầu dòng → `#35;`.

## Header

Bản đầy đủ:
```yaml
---
config:
  theme: base
  themeVariables:
    fontFamily: monospace
    fontSize: 13px
    primaryColor: "#eff6ff"
    primaryTextColor: "#111111"
    primaryBorderColor: "#3b82f6"
    lineColor: "#111111"
    actorBkg: "#eff6ff"
    actorBorder: "#3b82f6"
    noteBkgColor: "#ffffff"
    noteBorderColor: "#9ca3af"
    labelBoxBkgColor: "#ffffff"
    labelBoxBorderColor: "#6b7280"
  sequence:
    wrap: true
    width: 150
    actorMargin: 130
    messageMargin: 30
    boxMargin: 8
    noteMargin: 8
---
sequenceDiagram
```
Bản slide: như trên nhưng `fontSize: 14px`, `width: 230`, `actorMargin: 70`, `diagramMarginX: 170`, `messageMargin: 22`, `boxMargin: 6`, `noteMargin: 6`, `mirrorActors: false`.

## Cắt slide

- Mục tiêu ~28 dòng/slide, tối đa 36; khối `ref` tính 3 dòng. Ưu tiên cắt tại đầu giai đoạn (Note giai đoạn) khi đã đạt ≥55% mục tiêu.
- Cắt giữa `alt/par/loop…` thì đóng khối ở slide trước và mở lại cùng nhãn ở slide sau.
- Mỗi slide chỉ khai báo participant có xuất hiện; tiêu đề `Note over …: <Flow> (i/n)`.
- Tên file: `<flow>.mmd` (đầy đủ) và `slides\<flow>_<i>of<n>.mmd`. Flow ngắn (history, jobs, library) không cần bản slide.
- Nếu người dùng thấy slide còn dày, giảm ngưỡng rồi sinh lại.

## Render & lưu

- Render bằng Mermaid 12 (cùng bản mermaid.live), `-s 2 -b white`; ảnh để chèn slide online nên dùng SVG (hoặc PNG scale 2).
- Lưu `Mermaid\source\Mdoc\sequence\` (+ `slides\`) và `Mermaid\image\Mdoc\sequence\` (+ `slides\`), ghi đè bản cũ cùng tên; xoá file thừa sau khi đổi tên/đổi số slide.
- Kiểm tra ảnh slide: chữ đọc được, không slide nào quá dài.
