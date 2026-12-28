# Spec: Contract thống nhất `column-filter` ↔ Filter AST cho các trang danh sách

**Ngày:** 2026-12-28  
**Trạng thái:** Áp dụng mẫu đầu tiên trên bảng `materials` (`MaterialListPage`)  
**Liên quan:** `src/project/reports/model/pivot-report.ts`, `src/project/shared/filters/`, `docs/builders/column-filter.md`, `src/project/reports/api/pivot-report.api.ts`

---

## 1. Mục tiêu & Nguyên tắc

Cho phép thêm nhanh bộ lọc ngay trên header từng cột (`headerFilter`) ở các trang danh sách mà **không** phải thêm từng query param thủ công (`status`, `statuses`, `assetType`, `assetTypes`, ...) cho mỗi cột mới, đồng thời giữ ranh giới **backend-agnostic** để có thể chuyển từ Supabase RPC sang `.NET` REST hoặc **Hot Chocolate GraphQL** mà không sửa UI.

Nguyên tắc bắt buộc:

1. **Một Filter AST duy nhất** cho cả 3 bề mặt lọc:
   - Header filter từng cột (`column-filter` builder).
   - Bộ lọc nâng cao (`NotionFilterBuilder`).
   - `saved_views` / Pivot Report.
2. **Backend giữ whitelist & authorization:** Client chỉ gửi `field` đã đăng ký trong metadata backend (`field_meta`). `visibility_context` / RLS luôn được materialize một lần mỗi request trước/cùng điều kiện lọc.
3. **Không lạm dụng GraphQL cho lọc nội bộ hiện tại:** Trên Supabase tạm thời, gửi JSON AST qua RPC/POST là gọn và an toàn nhất. Khi backend thật là `.NET` (Hot Chocolate), chỉ thay adapter ở tầng `api/` để chuyển AST sang `FilterInputType` có whitelist.
4. **Scaffold-and-own cho UI header filter:** Mọi ô lọc trên header cột phải sinh qua `npm run gen:column-filter`; logic map options, state và AST nằm ngoài file generated.

---

## 2. Contract dữ liệu Filter AST (FE ↔ BE)

Tái sử dụng trực tiếp type từ `src/project/reports/model/pivot-report.ts` (được re-export qua `src/project/shared/filters/filter-ast.ts`):

```ts
export interface ReportFilterLeafRule {
  id: string;
  field: string;                  // Whitelist key ở backend (vd: 'assetType', 'groupId')
  op: ReportFilterOperator;       // 'eq' | 'neq' | 'in' | 'notIn' | 'contains' | ...
  value?: unknown;                // Bỏ qua với 'isEmpty' | 'isNotEmpty'
  includeDescendants?: boolean;   // Áp dụng cho field cây (groupId, orgDepartmentId)
}

export interface ReportFilterGroup {
  id: string;
  conjunction: 'and' | 'or';
  rules: Array<ReportFilterLeafRule | ReportFilterGroup>;
}
```

Payload gửi lên backend sau khi đi qua `sanitizeFilterGroupForQuery(group)`:

```json
{
  "conjunction": "and",
  "rules": [
    { "field": "assetType", "op": "in", "value": ["fixed_asset", "unassigned"] },
    { "field": "groupId", "op": "in", "value": ["<uuid>"], "includeDescendants": true }
  ]
}
```

### Giới hạn phía server

Theo `private.pivot_materials_compile_filter`:

- Độ sâu lồng nhóm tối đa: `p_depth <= 2` (root = `0`).
- Số leaf rule tối đa: `20` trên toàn bộ cây.
- Mọi giá trị literal được format an toàn qua `%L`; không nối chuỗi SQL từ input người dùng.

---

## 3. Mapping chuẩn giữa `column-filter` builder ↔ `FilterLeaf`

Khớp đúng 5 loại control trong `docs/builders/column-filter.md`, cộng thêm `custom` cho cột phức hợp:

| Control (`kind`) | Giá trị rỗng (loại bỏ rule) | `op` khi có giá trị | `value` gửi đi | Ghi chú |
|---|---|---|---|---|
| `search` | `""` hoặc toàn khoảng trắng | `contains` | `string.trim()` | Hoặc dùng `fields: [...]` để tạo nhóm `or` qua nhiều cột text (vd: `code`, `displayName`, `serialNumber`). |
| `selectSearch` | `""` / `null` / `undefined` | `eq` | Giá trị đã chọn (`valueType: 'string' \| 'boolean' \| 'number'`) | Với `boolean`, chuyển `'true' \| 'false'` sang `boolean` thật trước khi gửi. |
| `multiSelect` | `[]` | `in` | `string[]` (lọc bỏ chuỗi rỗng) | Có thể bật `includeDescendants: true` cho field cây như `groupId`, `orgDepartmentId`. |
| `numberRange` | `[null, null]` hoặc chuỗi rỗng | `between` / `gte` / `lte` | `[min, max]` khi đủ 2 đầu; `min` với `gte`; `max` với `lte` | Chuẩn hóa từ chuỗi số sang `number`. |
| `dateRange` | `[null, null]` hoặc chuỗi rỗng | `between` / `gte` / `lte` | Chuỗi ngày `YYYY-MM-DD` | Không gắn timezone offset; backend so sánh theo ngày lịch `Asia/Ho_Chi_Minh`. |
| `custom` | `toRule(value)` trả `null` | Tùy biến | `ReportFilterLeafRule \| ReportFilterGroup` | Dùng cho cột hiển thị suy diễn từ nhiều field (vd: `custody` = `borrowerPartyId` khi `loaned`, ngược lại `ownerPartyId`). |

---

## 4. Kiến trúc phía Frontend

### 4.1. Helper dùng chung (`src/project/shared/filters/`)

- `filter-ast.ts`:
  - Re-export type & helper gốc từ `@/project/reports/model/pivot-report`.
  - `buildColumnFilterAst(bindings, values)`: chuyển state ô lọc từng cột thành `ReportFilterGroup` (`conjunction: 'and'`).
  - `mergeFilterGroups(...groups)`: ghép nhiều group (`columnAst` + `advancedAst`) bằng `conjunction: 'and'`. **Quy tắc bắt buộc:** nếu group con có `conjunction === 'and'`, **flatten** thẳng các rule của nó lên root (`p_depth = 0`) để tránh vượt giới hạn `p_depth <= 2` khi có cột phức hợp hoặc nhóm lồng trong `NotionFilterBuilder`.
  - `countActiveColumnFilters(bindings, values)`: đếm số cột đang có bộ lọc hoạt động.
- `use-column-filter-ast.ts`:
  - Hook `useColumnFilterAst(bindings, { onFilterChange })` quản lý `values`, `setValue`, `clearColumn`, `clearAll`, `ast`, `sanitizedAst`, `activeCount`.

### 4.2. Tách bạch 2 lớp filter trên trang list

- `columnFilters.ast` (từ `headerFilter` trên các cột bảng).
- `reportFilter` (từ `NotionFilterBuilder` trong khung "Lọc nâng cao").
- Trước khi gọi API:

```ts
const mergedFilter = useMemo(
  () => mergeFilterGroups(columnFilters.ast, reportFilter),
  [columnFilters.ast, reportFilter],
);
const sanitizedFilter = useMemo(
  () => sanitizeFilterGroupForQuery(mergedFilter),
  [mergedFilter],
);
```

- Lợi ích:
  - Chỉnh ô lọc trên cột không ghi đè điều kiện nâng cao (và ngược lại).
  - Badge số điều kiện trên nút "Lọc nâng cao" vẫn phản ánh đúng `reportFilter`.
  - `filters`, `filterSummaryFilters`, `spreadsheetFilters`, và `groupedQuery` đều nhận cùng một `reportFilter` → số liệu đếm chip, xuất Excel, gom nhóm và danh sách luôn đồng bộ scope.
  - Khi thay đổi filter → reset `pagination.pageIndex = 0` qua `onFilterChange`.

### 4.3. Giữ tương thích ngược cho hook cột dùng chung

Nếu hook `use<Entity>Columns` được dùng ở nhiều trang (ví dụ `useMaterialColumns` dùng ở cả `MaterialListPage` và `WarehouseStockPage`), truyền `columnFilters?` dưới dạng prop **tùy chọn** để trang chưa bật header filter giữ nguyên hành vi.

---

## 5. Contract phía Backend

### 5.1. Supabase (tạm thời)

- **Compiler dùng chung cho list RPC:** `private.compile_filter_ast_rule(p_rule, p_fields)` và `private.compile_filter_ast(p_filter, p_fields, p_depth, p_counter)` (`supabase/migrations/20261228100000_unified_filter_ast_for_lists.sql`).
  - `p_fields` là JSONB whitelist cứng chỉ truyền từ bên trong hàm server (`{ expr, type, nullToken? }`).
  - Thực thi trực tiếp bằng `execute format(...)` (không cấp phát mảng `uuid[]`).
  - `revoke all ... from public, anon, authenticated`.
- **Với domain `materials`:** dùng `private.pivot_materials_field_meta` + `private.pivot_materials_matching_ids` được **materialize một lần** trong CTE `report_filter_match as materialized (...)` (`20261228093000_materialize_filtered_materials_report_ids.sql`).
- **Đồng bộ filter summary chips:** mọi RPC `get_*_filter_summary` / `get_warehouse_stock_summary` phải nhận cùng `filter` / `reportFilter` AST (`20261228103000_filter_ast_summaries_models_and_qr.sql`) để số đếm trên chip luôn khớp danh sách.
- **Quyền xem dữ liệu:** `visibility_context` / RLS luôn materialize một lần và áp trước/cùng điều kiện AST.

### Các trang đã triển khai

| Trang | Cơ chế | File chính |
|---|---|---|
| Thiết bị (`materials`) | `reportFilter` AST (ghép `columnFilters.ast` + `NotionFilterBuilder`) | `material-list-page.tsx`, `material-column-filters.tsx` |
| Tồn kho (`warehouse-stock`) | Tái dùng `useMaterialColumns` + `reportFilter` + `get_warehouse_stock_summary` | `warehouse-stock-page.tsx` |
| Theo dõi QR (`material-qr-tracking`) | `reportFilter` (bổ sung `lastPrintedAt`) + `get_material_qr_tracking_filter_summary` | `material-qr-tracking-page.tsx`, `material-qr-tracking-column-filters.tsx` |
| Bàn giao (`handovers`) | `filter` AST (`private.compile_filter_ast`) + `get_handover_filter_summary` | `handovers-page.tsx`, `handover-column-filters.tsx` |
| Phiếu nhập (`receipts`) | `filter` AST (`private.compile_filter_ast`) + `get_material_receipt_filter_summary` | `material-receipts-page.tsx`, `material-receipt-column-filters.tsx` |
| Kiểm định (`safety-inspections`) | `filter` AST (`private.compile_filter_ast`, `nullToken: "none"`) + `get_safety_inspection_filter_summary` | `safety-inspections-page.tsx`, `safety-inspection-column-filters.tsx` |
| Thiết bị cần kiểm định (`materials-requiring-safety-inspection`) | `filter` AST (`private.compile_filter_ast`) + `inspectionTypes` catalog từ RPC | `materials-requiring-safety-inspection-page.tsx`, `safety-inspection-queue-column-filters.tsx` |
| Mẫu thiết bị (`material-models`) | `useColumnFilterAst` đồng bộ state + lọc client-side trên catalog hiện có | `material-models-page.tsx`, `material-model-column-filters.tsx` |

### 5.2. Khi chuyển sang `.NET` REST hoặc Hot Chocolate GraphQL

- **REST `.NET`:** gửi nguyên JSON `filter` AST lên endpoint `POST /<entity>/search`; backend compile qua whitelist dictionary/ExpressionBuilder.
- **Hot Chocolate GraphQL:** chỉ cần thêm 1 translator trong `src/project/<domain>/api/` để đổi `ReportFilterGroup` sang `FilterInputType` có whitelist tường minh (không bật `UseFiltering()` tự do ra entity DB).
- UI `headerFilter`, `useColumnFilterAst`, `NotionFilterBuilder` và `saved_views` giữ nguyên.

---

## 6. Triển khai mẫu trên bảng `materials`

| Cột (`id`) | Control | Field / Rule AST |
|---|---|---|
| `availability` | `selectSearch` (`boolean`) | `isActive eq true \| false` |
| `qrCode` | `selectSearch` (`boolean`) | `isQrScanned eq true \| false` |
| `identity` | `search` (multi-field `or`) | `code contains q` OR `displayName contains q` OR `serialNumber contains q` |
| `assetType` | `multiSelect` | `assetType in [...]` (hỗ trợ `'unassigned'` → `NULL`) |
| `group` | `multiSelect` | `groupId in [...]` với `includeDescendants: true` |
| `custody` | `multiSelect` (`custom`) | `(status eq 'loaned' AND borrowerPartyId in [...])` OR `(status neq 'loaned' AND ownerPartyId in [...])` |
| `condition` | `multiSelect` | `condition in ['good' \| 'damaged']` |

Ghi chú độ sâu AST trên `materials`:
- `root` (`p_depth = 0`) → `identity` (`or`, `p_depth = 1`).
- `root` (`p_depth = 0`) → `custody` (`or`, `p_depth = 1`) → nhánh `status + party` (`and`, `p_depth = 2`).
- Tổng leaf rule tối đa khi lọc đồng thời cả 7 cột: `1 + 1 + 3 + 1 + 1 + 4 + 1 = 12` (≤ `20`).

---

## 7. Checklist áp dụng cho trang danh sách mới (vd: `employees`, `handovers`, `receipts`)

1. **Kiểm tra whitelist backend:** đảm bảo mọi cột muốn lọc đã có trong `<dataset>_field_meta` (hoặc bổ sung 1 dòng vào whitelist + migration nếu là field tính toán/join mới).
2. **Tạo fixture & sinh UI filter:** viết `src/project/<domain>/table/<entity>-column-filters.fixture.ts` và chạy:
   ```bash
   npm run gen:column-filter -- <fixture> <out.generated.tsx>
   ```
3. **Khai báo `bindings` & gọi `useColumnFilterAst`:** đặt tại page (hoặc hook riêng của feature), nối `onFilterChange` về reset `pageIndex = 0`.
4. **Ghép AST với lọc nâng cao (nếu có):** dùng `mergeFilterGroups(columnFilters.ast, advancedFilter)` rồi `sanitizeFilterGroupForQuery(...)`, truyền vào tất cả query liên quan (list, summary, export, grouped) và `groupedFilterSignature` / `hasActiveFilters`.
5. **Kiểm chứng:** chạy unit test AST, `npx tsc --noEmit`, `npm run lint:imports -- <files>`, và test smoke của feature.
