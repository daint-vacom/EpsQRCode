# Thiết kế hệ thống Dashboard chuyên môn (Bàn giao, Kế toán, Kiểm định)

## 1. Mục tiêu & Phạm vi

Hoàn thiện màn hình **Tổng quan** (`ProjectDashboardPage` tại `src/project/dashboard/pages/project-dashboard-page.tsx`) theo hướng tách bạch 3 góc nhìn nghiệp vụ giàu số liệu, trực quan và gắn liền hành động xử lý nhanh:

1. **Xây mới Dashboard Bàn giao (`handover`)** — thay thế màn hình chờ hiện tại.
2. **Xây mới Dashboard Kế toán (`accounting`)** — thay thế màn hình chờ hiện tại, sử dụng **Nguyên giá / Tổng đơn giá** ở giai đoạn này và chuẩn bị sẵn cấu trúc mở rộng cho **Khấu hao** ở giai đoạn sau.
3. **Nâng cấp Dashboard Kiểm định (`inspection`)** — làm giàu số liệu khi hiển thị trong Tổng quan (`embedded`), bổ sung phân tách **Đạt / Không đạt**, **Quá hạn / Sắp đến hạn**, kế hoạch theo tháng, theo loại kiểm định và danh sách cảnh báo khẩn cấp.
4. **Xóa Dashboard Mặc định (`default`)** sau khi hoàn tất cả 3 dashboard trên và xác nhận toàn bộ chỉ số quan trọng đã được kế thừa đầy đủ.

### Thứ tự triển khai đã thống nhất

| Giai đoạn | Phạm vi | Đầu ra chính |
|---|---|---|
| **Giai đoạn 1** | Dashboard **Bàn giao** | RPC `get_handover_dashboard_summary`, các biểu đồ sinh qua `chart-builder`, bảng hành động nhanh, drill-down |
| **Giai đoạn 2** | Dashboard **Kế toán** | RPC `get_accounting_dashboard_summary`, biểu đồ tài sản/nguồn vốn/nhập kho/tuổi TB, kiểm kê QR & độ sạch dữ liệu |
| **Giai đoạn 3** | Nâng cấp Dashboard **Kiểm định** | Mở rộng dữ liệu & UI chế độ dashboard kiểm định (kết quả Đạt/Không đạt, quá hạn, kế hoạch 12 tháng, loại kiểm định, cảnh báo) |
| **Giai đoạn 4** | Gỡ bỏ tab **Mặc định** | Xóa tab `default`, dọn RPC/chart/i18n cũ không còn sử dụng, cập nhật fallback tab mặc định theo quyền |

### Ngoài phạm vi giai đoạn này (để dành cho pha sau)

- Tính toán và hạch toán **khấu hao tài sản** (tỷ lệ khấu hao, hao mòn lũy kế, giá trị còn lại theo kỳ) — sẽ bổ sung vào tab Kế toán khi mô hình khấu hao được đưa vào DB.
- Màn hình **Báo cáo chi tiết & Xuất Excel** riêng cho Bàn giao và Kế toán trong mục `Báo cáo` (`ROUTES.PROJECT.REPORTS`).

---

## 2. Kiến trúc chung & Nguyên tắc thiết kế

### 2.1. Điều hướng tab & đồng bộ bộ lọc trên URL

- Giữ nguyên cấu trúc `PageHeader` với `TabsList` (`variant="line"`) ngay cạnh tiêu đề trang `Tổng quan thiết bị`, đảm bảo thanh tiêu đề và các tab **luôn hiển thị** trong cả 3 trạng thái `Idle`, `Loading`, `Error`.
- Tham số URL dùng chung giữa cả 3 tab:
  - `dashboardView`: `'handover' | 'accounting' | 'inspection'` (trong quá trình chuyển tiếp Giai đoạn 1–3 tạm giữ `'default'`, xóa hoàn toàn ở Giai đoạn 4).
  - `period`, `year`, `startDate`, `endDate`: đồng bộ kỳ thời gian trên URL để người dùng chuyển giữa các tab vẫn giữ nguyên khoảng thời gian đang đối chiếu (theo lịch `Asia/Ho_Chi_Minh`, bao gồm cả hai đầu mút).
  - Các bộ lọc riêng từng tab dùng tiền tố rõ ràng để không xung đột khi chuyển tab.

### 2.2. Quyền truy cập từng tab

| Tab | Điều kiện hiển thị tab | Quy tắc ẩn/hiện cục bộ bên trong tab |
|---|---|---|
| **Bàn giao** (`handover`) | `materials:handover:view` | Luôn lọc đúng phạm vi phiếu & đơn vị người dùng được phép xem. |
| **Kế toán** (`accounting`) | `materials:material:view` **hoặc** `materials:receipt:view` | Các khối Tài sản/Giá trị/Nguồn vốn/Kiểm kê QR hiển thị khi có `materials:material:view`; các khối Nhập mới/Phiếu nhập chờ phân bổ hiển thị khi có `materials:receipt:view`. |
| **Kiểm định** (`inspection`) | `materials:material:view` | Tái sử dụng phạm vi hiển thị vật tư hiện tại của tài khoản. |

*(Lưu ý: hiện tại code cũ đang gắn `canViewAccounting = canViewReceipts`; việc nới điều kiện giúp người có quyền xem thiết bị nhưng không quản lý phiếu nhập vẫn theo dõi được bức tranh tài sản/nguyên giá.)*

### 2.3. Ma trận kế thừa số liệu từ tab `Mặc định`

Đảm bảo không thất thoát bất kỳ thông tin nào khi xóa tab `Mặc định`:

| Thành phần của tab `Mặc định` cũ | Đích kế thừa & nâng cấp |
|---|---|
| Metric `Tổng thiết bị`, `Có sẵn` | Tab **Kế toán** (Tổng SL & Nguyên giá thiết bị đang hoạt động, phân bổ đang dùng vs tồn kho) |
| Metric `Đang mượn` | Tab **Bàn giao** (KPI Thiết bị đang cho mượn + cảnh báo quá hạn trả) |
| Metric `Cần kiểm định` | Tab **Kiểm định** (KPI Chưa kiểm định tách rõ Quá hạn vs Sắp đến hạn) |
| Biểu đồ `Số thiết bị nhập theo tháng` | Tab **Kế toán** (nâng cấp thành cột chồng TSCĐ/CCDC + đường Tổng giá trị nhập) |
| Biểu đồ `Lượt bàn giao theo tháng` | Tab **Bàn giao** (nâng cấp thành cột chồng Bàn giao/Cho mượn/Thu hồi + đường Tổng SL thiết bị) |
| Biểu đồ `Số lượng thiết bị theo đơn vị EPS` | Tab **Kế toán** (tài sản theo Đơn vị/Kho) & Tab **Kiểm định** (tiến độ kiểm định theo Đơn vị/Tổ) |
| Biểu đồ Donut `Kiểm định an toàn tháng` (`Đạt / Không đạt / Đang KĐ`) | Tab **Kiểm định** (Donut Kết quả & Mức độ khẩn cấp trong kỳ) |

### 2.4. Chuẩn UI, Trạng thái & Hiệu năng Backend

- **Thành phần tái sử dụng:**
  - KPI strip: `AdminMetricStrip` (`src/components/ui/admin-metric-strip.tsx`), hỗ trợ hành động click drill-down rõ ràng khi KPI có đích đến.
  - Biểu đồ: tạo thông qua `chart-builder` (`src/builders/chart/`) tuân thủ bảng màu semantic từ `src/styles/globals.css` (`--admin-primary` `#1677ff`, `--admin-success-text` `#388e2f`, `--admin-amber-primary` `#fe9a00`, `--admin-red-primary` `#b42318`, `--admin-violet-primary` `#7f22fe`).
  - Lỗi cục bộ: dùng `ErrorState` đặt trực tiếp trong vùng nội dung, không bọc thêm `Card` lồng nhau, kèm nút `Thử lại`.
  - Định dạng: ngày dùng `formatDate` (`dd/MM/yyyy`), số lượng và tiền VNĐ dùng `intl.formatNumber` với `tabular-nums`, giá trị thiếu hiển thị `—`.
- **Hiệu năng SQL / RPC:**
  - Tổng hợp toàn bộ số liệu trên PostgreSQL trong 1 RPC chuyên biệt cho mỗi tab; không tải danh sách bản ghi về trình duyệt để đếm.
  - Materialize phạm vi quyền xem một lần duy nhất trong mỗi request (`private.current_material_visibility_context()` hoặc phạm vi bàn giao/phiếu nhập tương ứng), tránh gọi hàm kiểm tra quyền lặp theo từng dòng.
  - Danh sách hành động nhanh (Hàng 4) giới hạn tối đa 6–8 bản ghi ưu tiên cao nhất kèm tổng số để hiển thị nút `"Xem tất cả (N)"`.

---

## 3. Thiết kế chi tiết Dashboard **Bàn giao** (`handover`)

### 3.1. Bộ lọc đầu trang

- `ReportPeriodSelect` + `Từ ngày` / `Đến ngày` (mặc định: năm hiện tại; dùng để lọc các chỉ số phát sinh trong kỳ như tổng phiếu, xu hướng theo tháng, top đơn vị).
- Bộ lọc nhanh tùy chọn: `Đơn vị EPS` (`EpsUnitSelect`) hoặc `Kho` (`WarehouseSelect`) để thu hẹp góc nhìn vào một đơn vị/kho cụ thể.
- *Lưu ý ngữ nghĩa thời gian:* Các chỉ số trạng thái tồn đọng hiện hành (`Đang chờ xác nhận`, `Đang cho mượn`, `Quá hạn trả`, và 2 bảng Hành động nhanh ở Hàng 4) phản ánh **tình trạng hiện tại cần xử lý ngay** (có gắn nhãn phụ rõ ràng như `"Hiện hành"`), không bị ẩn đi nếu phiếu được tạo trước kỳ lọc.

### 3.2. Bố cục 4 hàng

#### Hàng 1 — KPI Strip (4 ô)

| # | Nhãn KPI | Giá trị chính | Thông tin phụ (`detail`) | Drill-down khi click |
|---|---|---|---|---|
| 1 | **Tổng phiếu trong kỳ** | Số phiếu (không tính nháp nếu tách hoặc gồm tất cả kèm chú thích) | `X thiết bị luân chuyển` | `/ban-giao?dateFrom=...&dateTo=...` |
| 2 | **Chờ xác nhận** | Số phiếu `status = 'pending'` hiện hành | `Y phiếu cần tôi xử lý` · `Z trễ ngày dự kiến` | `/ban-giao?status=pending` |
| 3 | **Thiết bị đang mượn** | Số thiết bị `materials.status = 'loaned'` hiện hành | Cảnh báo đỏ: `K quá hạn trả` (nếu `K > 0`) | `/thiet-bi?status=loaned` hoặc `/ban-giao?type=loan&status=completed` |
| 4 | **Tỉ lệ hoàn tất** | `% phiếu completed / (completed + rejected + cancelled + pending)` | `TB X,X ngày xác nhận` · `M phiếu từ chối` | `/ban-giao?status=completed&dateFrom=...&dateTo=...` |

#### Hàng 2 — Biểu đồ xu hướng & cơ cấu (Grid 2 cột đều nhau: `lg:grid-cols-2`, tỉ lệ `1 : 1`)

1. **Card trái — Xu hướng bàn giao theo tháng** (`ComposedChart`: Stacked Bar + Line):
   - Trục X: các tháng trong khoảng thời gian chọn (`MM/yyyy`).
   - Trục Y trái (cột chồng theo `type`):
     - `Bàn giao (transfer)` — xanh dương `#1677ff`
     - `Cho mượn (loan)` — tím `#7f22fe`
     - `Thu hồi (return)` — xanh lá `#388e2f`
   - Trục Y phải (đường line): `Tổng thiết bị luân chuyển` (màu cam `#fe9a00`).
   - Tooltip hiển thị rõ số phiếu từng loại và tổng số thiết bị trong tháng.
2. **Card phải — Cơ cấu trạng thái & nguồn phát sinh**:
   - **Phần trên:** Biểu đồ Donut theo `status` (`Hoàn tất`, `Chờ xác nhận`, `Nháp`, `Từ chối`, `Đã hủy`), tổng số phiếu ở tâm, legend kèm số lượng và `%`.
   - **Phần dưới (thanh ngang nhỏ gọn):** Phân bổ theo `mode`:
     - `Bàn giao trực tiếp (standard)`
     - `Phân bổ từ phiếu nhập (warehouse_allocation)`
     - `Đăng ký nhận từ kho (warehouse_request)`
     - Chỉ số phụ: `Phiếu có chuyển tiếp (onward)` (dựa trên `origin_handover_id`).

#### Hàng 3 — Điểm nóng luân chuyển & Chất lượng tiếp nhận (Grid 2 cột `lg:grid-cols-2`)

1. **Card trái — Top Đơn vị / Kho luân chuyển nhiều nhất** (có Tabs nhỏ `Biểu đồ` | `Chi tiết`):
   - `Biểu đồ`: Horizontal Grouped Bar hiển thị Top 8 đơn vị EPS / Kho / Đơn vị ngoài có tổng lưu lượng thiết bị cao nhất trong kỳ, tách 2 cột: `Thiết bị giao đi` vs `Thiết bị nhận về`.
   - `Chi tiết`: Bảng gồm Đơn vị/Kho, Số phiếu giao, Số phiếu nhận, SL thiết bị giao, SL thiết bị nhận, SL đang chờ ký.
2. **Card phải — Chất lượng tiếp nhận & Đối soát QR**:
   - **Tỉ lệ tiếp nhận thiết bị** (`material_handover_items.receiver_outcome` trên các phiếu đã chốt trong kỳ): thanh ngang `Đã nhận (received)` vs `Không nhận (not_received)`.
   - **Tình trạng thiết bị khi bàn giao**: số lượng `Tốt` vs `Hư hỏng`, làm nổi bật số thiết bị **xuống cấp khi nhận** (`sender_condition = 'good'` nhưng `condition = 'damaged'`).
   - **Ứng dụng quét QR bàn giao** (dựa trên `handover_qr_scan_sessions` & `handover_qr_scan_events` với `status = 'accepted'`): hiển thị số phiếu / tỉ lệ `% phiếu có sử dụng quét QR` (tách `Bên giao thêm bằng QR` và `Bên nhận đối chiếu QR`).

#### Hàng 4 — Danh sách hành động nhanh ("Cần xử lý ngay") (Grid 2 cột `lg:grid-cols-2`)

1. **Card trái — Phiếu chờ xác nhận lâu nhất** (tối đa 6 dòng + nút `"Xem tất cả"`):
   - Cột: `Mã phiếu` (link tới chi tiết phiếu), `Loại`, `Bên giao → Bên nhận`, `SL TB`, `Thời gian chờ` (badge đỏ nếu quá `planned_date` hoặc chờ `> 3 ngày`, cam nếu `1–3 ngày`).
   - Ưu tiên sắp xếp phiếu `needsAction` của người dùng hiện tại lên trên, tiếp theo là phiếu chờ lâu nhất.
2. **Card phải — Khoản cho mượn quá hạn & sắp đến hạn trả** (tối đa 6 dòng + nút `"Xem tất cả"`):
   - Cột: `Mã phiếu mượn` (link chi tiết), `Bên mượn`, `SL đang mượn`, `Hạn trả (due_date)`, `Trạng thái hạn` (badge đỏ `Quá hạn X ngày`, badge cam `Còn ≤ 7 ngày`).
   - Chỉ đếm các phiếu `type = 'loan'`, `status = 'completed'` vẫn còn ít nhất 1 thiết bị đang gắn `active_loan_handover_id = handover.id`.

### 3.3. Hợp đồng RPC đề xuất — `public.get_handover_dashboard_summary`

**Tham số đầu vào:**
- `p_start_date date`
- `p_end_date date`
- `p_party_id uuid default null` (lọc theo 1 đơn vị EPS / kho nếu chọn)

**Cấu trúc JSON trả về (`HandoverDashboardSummary`):**

```ts
export interface HandoverDashboardSummary {
  kpis: {
    totalHandoversInPeriod: number;
    totalItemsMovedInPeriod: number;
    pendingCount: number;
    pendingNeedsActionCount: number;
    pendingOverduePlannedCount: number;
    loanedMaterialsCount: number;
    overdueLoanMaterialsCount: number;
    overdueLoanHandoversCount: number;
    completionRate: number; // 0..1
    avgConfirmationHours: number | null;
    rejectedInPeriodCount: number;
  };
  monthlyTrend: Array<{
    month: string; // 'YYYY-MM'
    transferCount: number;
    loanCount: number;
    returnCount: number;
    totalItems: number;
  }>;
  statusBreakdown: {
    completed: number;
    pending: number;
    draft: number;
    rejected: number;
    cancelled: number;
  };
  modeBreakdown: {
    standard: number;
    warehouseAllocation: number;
    warehouseRequest: number;
    withOnwardCount: number;
  };
  partyFlow: Array<{
    partyKey: string;
    partyId: string | null;
    partyName: string;
    partyShortName: string;
    partyKind: 'eps' | 'warehouse' | 'external' | 'other';
    sentHandoverCount: number;
    receivedHandoverCount: number;
    sentItemCount: number;
    receivedItemCount: number;
    pendingCount: number;
  }>;
  qualityMetrics: {
    receivedItemCount: number;
    notReceivedItemCount: number;
    goodConditionCount: number;
    damagedConditionCount: number;
    degradedOnReceiptCount: number;
    handoversUsingQrCount: number;
    senderQrSessionHandoverCount: number;
    receiverQrSessionHandoverCount: number;
    eligibleHandoversForQrCount: number;
  };
  urgentPendingHandovers: Array<{
    id: string;
    code: string;
    type: 'transfer' | 'loan' | 'return';
    senderName: string;
    recipientName: string;
    itemCount: number;
    plannedDate: string | null;
    createdAt: Date;
    waitingDays: number;
    needsMyAction: boolean;
    isOverduePlanned: boolean;
  }>;
  overdueAndUpcomingLoans: Array<{
    handoverId: string;
    handoverCode: string;
    borrowerName: string;
    activeLoanedItemCount: number;
    dueDate: string;
    daysDelta: number; // < 0: quá hạn, >= 0: còn lại
  }>;
}
```

---

## 4. Thiết kế chi tiết Dashboard **Kế toán** (`accounting`)

### 4.1. Quy tắc tính giá trị & Điểm mở rộng cho Khấu hao (Pha sau)

- **Nguyên giá từng thiết bị (hiện tại):**
  $$\text{unitPrice}(m) = \text{COALESCE}(m.\text{unit\_price\_override},\; \text{model}.\text{unit\_price\_default})$$
- Nếu cả hai đều `NULL`, thiết bị vẫn được tính vào **số lượng**, không làm lỗi phép `SUM`, và được đếm vào chỉ số cảnh báo **`missingUnitPriceCount`** để kế toán biết độ phủ dữ liệu tài chính.
- **Thiết kế sẵn cho Khấu hao sau này:**
  - Trong hợp đồng JSON `AccountingDashboardSummary`, tách rõ nhóm `valuation` (hiện chứa `totalOriginalValue`, `fixedAssetOriginalValue`, `toolEquipmentOriginalValue`, `unassignedOriginalValue`, `damagedOriginalValue`, `inactiveOriginalValue`, `pricedMaterialCount`, `missingPriceMaterialCount`).
  - Khi pha Khấu hao triển khai, chỉ cần bổ sung các trường tùy chọn cùng tầng (`accumulatedDepreciation`, `netBookValue`, `monthlyDepreciationTrend`) và thêm toggle `Nguyên giá | Giá trị còn lại` trên các biểu đồ mà không phải viết lại cấu trúc dashboard.

### 4.2. Bộ lọc đầu trang

- `ReportPeriodSelect` + `Từ ngày` / `Đến ngày` (áp dụng cho luồng **Nhập mới trong kỳ** & **Biểu đồ nhập theo tháng**).
- Bộ lọc nhanh trên cùng thanh lọc:
  - `Loại tài sản`: `Tất cả` | `TSCĐ` | `CCDC` | `Chưa phân loại`
  - `Nguồn vốn`: chọn từ `material_capital_sources`
  - `Đơn vị EPS`: chọn từ `EpsUnitSelect`

### 4.3. Bố cục 4 hàng

#### Hàng 1 — KPI Strip (4 ô)

| # | Nhãn KPI | Giá trị chính | Thông tin phụ (`detail`) | Drill-down khi click |
|---|---|---|---|---|
| 1 | **Tổng nguyên giá quản lý** | Tổng VNĐ (định dạng gọn `12,48 tỷ ₫`, tooltip hiện số chính xác) | `X thiết bị hoạt động` · cảnh báo nếu còn `Y` chưa có đơn giá | `/thiet-bi?isActive=true` |
| 2 | **Cơ cấu TSCĐ / CCDC** | `X TSCĐ · Y CCDC` (hoặc tỉ lệ `%` nguyên giá TSCĐ) | Giá trị TSCĐ vs CCDC · `Z chưa phân loại` | `/thiet-bi?assetType=fixed_asset` |
| 3 | **Nhập mới trong kỳ** *(ẩn nếu không có quyền phiếu nhập)* | Tổng giá trị nhập mới (VNĐ) | `N phiếu · M thiết bị` · `% đã phân bổ xong` | `/nhap-thiet-bi?dateFrom=...&dateTo=...` |
| 4 | **Tài sản hư hỏng / Ngưng dùng** | Tổng nguyên giá rủi ro (VNĐ) | `A hư hỏng` · `B ngưng sử dụng` | `/thiet-bi?condition=damaged` |

#### Hàng 2 — Nhập kho theo tháng & Cơ cấu nguồn vốn (Grid 2 cột đều nhau `lg:grid-cols-2`, tỉ lệ `1 : 1`)

1. **Card trái — Nhập thiết bị & Giá trị nhập theo tháng** (`ComposedChart`, hiển thị khi có `materials:receipt:view`):
   - Trục X: các tháng trong kỳ theo `material_receipts.received_on` (loại trừ `status = 'cancelled'`).
   - Trục Y trái (cột chồng theo loại tài sản của dòng nhập): `TSCĐ` (`#1677ff`), `CCDC` (`#388e2f`), `Chưa phân loại` (`#a3a4b0`).
   - Trục Y phải (đường line): `Tổng giá trị nhập (VNĐ)` (màu cam `#fe9a00`).
2. **Card phải — Cơ cấu tài sản theo Nguồn vốn** (`DonutChart` + Toggle `Giá trị | Số lượng`):
   - Phân tách theo `material_capital_sources` (`KHCB Công ty`, `KHCB TCT`, `KHCB đơn vị`, `TBS - Công ty`, ...) + nhóm `Chưa gắn nguồn vốn`.
   - Ở tâm Donut hiển thị tổng tương ứng với chế độ đang bật (tổng VNĐ hoặc tổng SL thiết bị).

#### Hàng 3 — Phân bổ theo Đơn vị/Kho & Nhóm/Tuổi tài sản (Grid 2 cột `lg:grid-cols-2`)

1. **Card trái — Phân bổ tài sản theo Đơn vị EPS & Kho** (Toggle `Giá trị | Số lượng` + Tabs `Biểu đồ | Chi tiết`):
   - `Biểu đồ`: Horizontal Stacked Bar theo từng Đơn vị EPS / Kho / Đơn vị ngoài (`TSCĐ` + `CCDC` + `Chưa phân loại`).
   - `Chi tiết`: Bảng gồm `Đơn vị / Kho`, `SL TSCĐ`, `SL CCDC`, `Hư hỏng`, `Nguyên giá (VNĐ)`, `% quét QR`.
2. **Card phải — Nhóm thiết bị & Thâm niên sử dụng** (Card có 2 tab con):
   - **Tab `Nhóm thiết bị`**: Horizontal Bar top 8 nhóm gốc (`parent_id IS NULL`) theo nguyên giá hoặc số lượng.
   - **Tab `Tuổi tài sản`**: Bar chart theo `placed_into_service_date`: `< 1 năm`, `1–3 năm`, `3–5 năm`, `> 5 năm`, `Chưa có ngày ĐVSD` (hiển thị cả số lượng và tổng nguyên giá trên tooltip).

#### Hàng 4 — Tồn kho phân bổ & Độ sạch hồ sơ kế toán (Grid 2 cột `lg:grid-cols-2`)

1. **Card trái — Tồn kho & Phiếu nhập chờ phân bổ**:
   - **Khối trên (nhỏ gọn):** Phân bổ số lượng thiết bị hiện đang tồn tại từng kho (`material_warehouses` kết hợp `materials.owner_snapshot ->> 'kind' = 'warehouse'`), kèm tổng giá trị tồn kho.
   - **Khối dưới (bảng nhanh tối đa 5 dòng + nút `"Xem tất cả"`):** Các `material_receipts` đang ở trạng thái `handover` hoặc `draft` còn `pending_allocation_items > 0`: `Mã phiếu`, `Kho`, `Ngày nhập`, thanh progress `Đã phân bổ / Tổng SL` (click mở thẳng chi tiết phiếu nhập).
2. **Card phải — Kiểm kê QR & Độ đầy đủ hồ sơ kế toán**:
   - **Khối trên — Kiểm kê thực tế QR**: 2 thanh progress song song:
     - `% thiết bị đã in tem QR` (`material_label_print_snapshots` / `lastPrintedAt`)
     - `% thiết bị đã quét QR` (`material_qr_scan_counts.scan_count > 0`)
     - Kèm nút chuyển nhanh tới `/theo-doi-ma-qr`.
   - **Khối dưới — Danh sách thiếu dữ liệu kế toán (Actionable Checklist)**: mỗi dòng hiển thị nhãn, số lượng thiết bị thiếu, tỷ lệ `%`, và bấm vào mở danh sách thiết bị đã lọc sẵn:
     - Chưa phân loại TSCĐ / CCDC (`asset_type IS NULL`)
     - Chưa có đơn giá (`unit_price_override IS NULL AND model.unit_price_default IS NULL`)
     - Chưa gắn nguồn vốn (`capital_source_id IS NULL`)
     - Chưa có ngày đưa vào sử dụng (`placed_into_service_date IS NULL`)
     - Chưa có mã liên kết ERP/Kế toán (`linked_codes` rỗng)

### 4.4. Hợp đồng RPC đề xuất — `public.get_accounting_dashboard_summary`

**Tham số đầu vào:**
- `p_start_date date`
- `p_end_date date`
- `p_asset_type text default null` (`'fixed_asset' | 'tool_equipment' | 'unassigned'`)
- `p_capital_source_id uuid default null`
- `p_eps_department_id uuid default null`

**Cấu trúc JSON trả về (`AccountingDashboardSummary`):**

```ts
export interface AccountingDashboardSummary {
  permissions: {
    canViewMaterials: boolean;
    canViewReceipts: boolean;
  };
  valuation: {
    activeMaterialCount: number;
    inactiveMaterialCount: number;
    damagedMaterialCount: number;
    pricedMaterialCount: number;
    missingPriceMaterialCount: number;
    totalOriginalValue: number;
    fixedAssetCount: number;
    fixedAssetValue: number;
    toolEquipmentCount: number;
    toolEquipmentValue: number;
    unassignedAssetCount: number;
    unassignedAssetValue: number;
    damagedOriginalValue: number;
    inactiveOriginalValue: number;
    // Điểm mở rộng cho pha Khấu hao sau này:
    // accumulatedDepreciation?: number;
    // netBookValue?: number;
  };
  receiptsInPeriod: {
    receiptCount: number;
    totalItems: number;
    totalValue: number;
    allocatedItems: number;
    pendingAllocationItems: number;
  } | null;
  monthlyReceipts: Array<{
    month: string; // 'YYYY-MM'
    fixedAssetCount: number;
    toolEquipmentCount: number;
    unassignedCount: number;
    totalValue: number;
  }>;
  capitalSourceBreakdown: Array<{
    capitalSourceId: string | null;
    code: string | null;
    name: string;
    materialCount: number;
    totalValue: number;
  }>;
  organizationBreakdown: Array<{
    orgKey: string;
    orgKind: 'eps_department' | 'warehouse' | 'external' | 'other';
    name: string;
    shortName: string;
    fixedAssetCount: number;
    toolEquipmentCount: number;
    unassignedCount: number;
    damagedCount: number;
    totalValue: number;
    qrScannedCount: number;
  }>;
  groupBreakdown: Array<{
    groupId: string;
    groupCode: string;
    groupName: string;
    materialCount: number;
    totalValue: number;
  }>;
  ageBuckets: Array<{
    bucket: 'lt_1y' | '1_3y' | '3_5y' | 'gt_5y' | 'missing_date';
    materialCount: number;
    totalValue: number;
  }>;
  warehouseStock: Array<{
    warehouseId: string;
    warehouseCode: string;
    warehouseName: string;
    materialCount: number;
    totalValue: number;
  }>;
  pendingAllocationReceipts: Array<{
    id: string;
    code: string;
    status: 'draft' | 'handover';
    warehouseName: string;
    receivedOn: string;
    totalItems: number;
    receivedItems: number;
    pendingAllocationItems: number;
  }>;
  dataQuality: {
    totalActive: number;
    qrPrintedCount: number;
    qrScannedCount: number;
    missingAssetTypeCount: number;
    missingUnitPriceCount: number;
    missingCapitalSourceCount: number;
    missingPlacedIntoServiceDateCount: number;
    missingLinkedCodeCount: number;
  };
}
```

---

## 5. Thiết kế nâng cấp Dashboard **Kiểm định** (`inspection`)

### 5.1. Đánh giá hiện trạng khi nhúng trong Tổng quan (`embedded = true`)

Hiện tại `SafetyInspectionReportPage` khi `embedded = true` chỉ hiển thị:
- 1 card chọn kỳ + nút `Xem báo cáo chi tiết`
- 4 KPI cơ bản (`Tổng`, `Đã kiểm định`, `Đang kiểm định`, `Chưa kiểm định`)
- 1 card duy nhất (`Thiết bị trong kỳ theo đơn vị`)

Các điểm còn thiếu khiến dashboard Kiểm định chưa đủ độ sâu vận hành:
1. Không thấy kết quả **Đạt** vs **Không đạt** (dữ liệu này trước nằm ở tab Mặc định).
2. Gộp chung **Quá hạn** và **Chưa đến hạn trong kỳ** vào `Chưa kiểm định`, chưa thể hiện mức độ khẩn cấp.
3. Chưa có **xu hướng / kế hoạch theo 12 tháng** để nhận diện tháng cao điểm.
4. Chưa tận dụng dữ liệu **đa loại kiểm định** (`material_safety_inspection_types`) và **tiến độ theo nhóm thiết bị** bị ẩn mất ở chế độ `embedded`.
5. Không có **danh sách cảnh báo thiết bị quá hạn / sắp đến hạn** để mở ngay phiếu kiểm định.

### 5.2. Bố cục nâng cấp 4 hàng cho Dashboard Kiểm định

*(Vẫn giữ nguyên nút `Xem báo cáo chi tiết` để mở trang full report & Xuất Excel theo mẫu chuẩn tại `ROUTES.PROJECT.SAFETY_INSPECTION_REPORT`.)*

#### Hàng 1 — KPI Strip giàu ngữ nghĩa (4 ô)

| # | Nhãn KPI | Giá trị chính | Thông tin phụ (`detail`) |
|---|---|---|---|
| 1 | **Tổng thiết bị trong kỳ** | `totalMaterials` | `X loại kiểm định đang áp dụng` |
| 2 | **Đã kiểm định** | `completedMaterials` (`%`) | Tách rõ `Đạt: A` · `Không đạt: B` (màu đỏ nếu `B > 0`) |
| 3 | **Đang kiểm định** | `inProgressMaterials` (`%`) | `C phiếu đang thực hiện` |
| 4 | **Chưa kiểm định** | `notInspectedMaterials` (`%`) | Tách rõ `Quá hạn: D` (đỏ) · `Sắp đến hạn ≤ 30 ngày: E` (cam) |

#### Hàng 2 — Kế hoạch theo tháng & Cơ cấu kết quả (Grid 2 cột đều nhau `lg:grid-cols-2`, tỉ lệ `1 : 1`)

1. **Card trái — Kế hoạch & Tiến độ kiểm định theo tháng trong năm** (`StackedBarChart`):
   - Tái sử dụng trực tiếp định dạng của `MaterialSafetyInspectionPlanChart`: 12 tháng (`T1`–`T12`) của năm đang chọn, chồng 3 lớp `Đã kiểm định` (`#388e2f`), `Đang kiểm định` (`#fe9a00`), `Chưa kiểm định` (`#b42318` / `#e0e1e5`).
2. **Card phải — Kết quả & Mức độ khẩn cấp trong kỳ** (`DonutChart`):
   - Tâm Donut hiển thị tổng thiết bị trong kỳ.
   - 5 lát cắt rõ nghĩa: `Đạt` (`#388e2f`), `Không đạt` (`#b42318`), `Đang kiểm định` (`#fe9a00`), `Quá hạn` (`#8e1c16`), `Sắp đến hạn` (`#1677ff`).

#### Hàng 3 — Tiến độ theo Đơn vị EPS / Tổ nhóm (Full width — nâng cấp card hiện có)

- Giữ nguyên nút chuyển `Biểu đồ` | `Chi tiết` đang hoạt động tốt.
- **Nâng cấp tab `Chi tiết`**: bổ sung thêm cột `Quá hạn` và `Không đạt` cạnh cột `Hạn gần nhất cần kiểm định`.
- **Interactive Drill-down**: cho phép bấm vào 1 đơn vị EPS trên biểu đồ/bảng để lọc nhanh sang góc nhìn theo **Tổ/nhóm** của đơn vị đó (kèm breadcrumb/nút quay lại `Tất cả đơn vị`).

#### Hàng 4 — Phân tích theo Loại/Nhóm & Cảnh báo hành động nhanh (Grid 2 cột `lg:grid-cols-2`)

1. **Card trái — Tiến độ theo Loại kiểm định & Nhóm thiết bị** (Tabs `Loại kiểm định | Nhóm thiết bị`):
   - **Loại kiểm định** (`material_safety_inspection_types`): danh sách các loại kiểm định với thanh `Progress` hoàn thành (`Đã KĐ / Tổng trong kỳ`, gắn badge số lượng `Không đạt` / `Quá hạn`).
   - **Nhóm thiết bị**: Top 6 nhóm gốc có tỉ lệ hoàn thành thấp nhất hoặc khối lượng lớn nhất (gọn hơn lưới thẻ mẫu đầy đủ ở trang Báo cáo chi tiết).
2. **Card phải — Cảnh báo quá hạn & Sắp đến hạn gần nhất** (tối đa 6 dòng + nút `"Tới hàng chờ kiểm định"`):
   - Cột: `Thiết bị` (`MaterialIdentity` mã + tên), `Loại kiểm định`, `Đơn vị`, `Hạn kiểm định`, `Mức độ` (`Quá hạn X ngày` màu đỏ / `Còn Y ngày` màu cam).
   - Bấm vào dòng mở trực tiếp màn chi tiết thiết bị / bắt đầu kiểm định.

### 5.3. Mở rộng dữ liệu Backend cho Dashboard Kiểm định

Bổ sung các trường tổng hợp (trong RPC mới nhẹ `get_safety_inspection_dashboard_extras` hoặc mở rộng `get_safety_inspection_report` bảo toàn tương thích ngược):
- `passedMaterials`, `failedMaterials`, `overdueMaterials`, `upcoming30DaysMaterials`
- `monthlyPlan` (12 tháng của năm đang chọn, tôn trọng đúng bộ lọc đơn vị/nhóm hiện hành)
- `inspectionTypeBreakdown` (`typeId`, `typeName`, `totalCount`, `completedCount`, `passedCount`, `failedCount`, `overdueCount`)
- `organizationCounts` bổ sung `overdueMaterialCount`, `failedMaterialCount`
- `urgentSchedules` (Top 6 lịch quá hạn lâu nhất / sắp đến hạn nhất trong phạm vi quyền).

---

## 6. Kiểm thử & Nghiệm thu cho từng giai đoạn

1. **Đúng phạm vi phân quyền (RBAC & Visibility Scope):**
   - Kiểm tra với 3 vai trò đại diện: Toàn quyền (Admin), Lãnh đạo/Nhân viên đơn vị EPS (phạm vi đơn vị/tổ), Thủ kho (phạm vi kho & phiếu nhập).
   - Xác nhận số liệu trên Dashboard khớp tuyệt đối với tổng trên các màn quản lý danh sách khi áp dụng cùng bộ lọc.
2. **3 trạng thái UI & Không vỡ layout:**
   - Kiểm tra `Loading` (skeleton giữ nguyên khung), `Error` (retry cục bộ, không ẩn `PageHeader`/Tabs), `Empty` (kỳ không có dữ liệu).
   - Kiểm tra responsive desktop (`1280px`, `1440px`) và tablet (`768px`) không tràn ngang.
3. **Chất lượng code & Build:**
   - Sinh biểu đồ bằng `chart-builder` và pass test consistency.
   - Chạy `npx tsc --noEmit`, `npm run lint:imports` trên toàn bộ file thay đổi và unit test liên quan.
4. **Dọn dẹp Giai đoạn 4:**
   - Xóa tab `default`, xóa `MaterialDashboard*` chart/hook/API không còn dùng, kiểm tra URL cũ `?dashboardView=default` tự chuyển hợp lệ về tab đầu tiên mà tài khoản có quyền.
