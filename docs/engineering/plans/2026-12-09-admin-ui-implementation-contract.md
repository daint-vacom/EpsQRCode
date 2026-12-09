# Contract triển khai nâng cấp giao diện EpsQRCode

## Quyền triển khai và nhịp bàn giao

User đã duyệt hướng thiết kế và yêu cầu sub-agent triển khai theo từng phần, user test sau mỗi giai đoạn. Mỗi giai đoạn có contract đủ chi tiết trước khi giao agent. Chỉ triển khai **giai đoạn 1** trong lượt này; không tự khởi động giai đoạn kế tiếp trước phản hồi test. Không commit/push nếu chưa được yêu cầu.

Tài liệu nền: [audit và thiết kế](2026-12-09-admin-ui-redesign.md). Prototype là minh họa bố cục, không phải feature contract; không được loại field, column, permission hoặc workflow chỉ vì prototype không hiển thị.

## Các giai đoạn

| Giai đoạn | Đầu ra | Điểm user test |
| --- | --- | --- |
| 1 — Bề mặt và khung trang | Semantic spacing; card không shadow thừa; title/content phối hợp; topbar/page header gọn và responsive | Tổng quan, báo cáo, danh sách, detail nội bộ, light/dark, menu đóng/mở |
| 2 — Density và control/bảng | Tách density khỏi font; đồng bộ button/input/select/toolbar/pagination; identity cell nhỏ theo ngữ cảnh | Ba mức density, tên dài, ảnh/QR thật, keyboard, dropdown, bảng ngang |
| 3 — Dashboard và báo cáo | KPI strip, chart có giới hạn theo mục đích, bố cục phân tích, xem đủ dữ liệu | Đối chiếu totals/filters, progress và detail modes, chart nhiều đơn vị, export |
| 4 — List và catalog | Cây lọc, column sizing, renderer chuẩn, thông tin đầy đủ với density mới | Grouped view, lọc/paging, QR, row/bulk actions, quyền |
| 5 — Detail và form | Thông tin trước, gallery hỗ trợ, field grouping và horizontal labels | Create/edit/view, tất cả tab, validation, ảnh, unsaved changes, public QR riêng |
| 6 — Nhân rộng và đóng chuẩn | Áp dụng cho các nhóm phiếu/quản trị còn lại, docs/builder defaults | Smoke các workflow chính, không còn ngoại lệ styling chưa giải thích |

Trước mỗi giai đoạn sau, root phải inventory consumer/contract liên quan và bổ sung danh sách file, semantics, API/state và checklist cụ thể rồi mới giao implementation. Không cho nhiều agent sửa cùng file. Root là người tích hợp và chạy kiểm tra chung.

## Giai đoạn 1 — contract đã sẵn sàng triển khai

### Phạm vi bất biến

- Không đổi query/API/backend, permissions, dữ liệu/metric/status, export, labels hoặc menu destinations.
- Giữ font, root font scaling và persistence của appearance hiện tại. Tách density/font sẽ làm ở giai đoạn 2 cùng control tokens; không để toàn bộ rem cũ phóng lên trong giai đoạn 1.
- Không đổi widths/columns của DataGrid, ảnh/QR, chart geometry, gallery, forms hoặc các builder fixtures trong giai đoạn này.
- Giữ `Card` public props/variant/context và semantics `sectionBorders`. `CardTable` vẫn không có padding mới. Explicit className của caller vẫn có thể override spacing hợp lệ.
- Không sửa public QR/detail presentation, các demo `layout-*` không được dùng hoặc source ở web-template.
- Không tự audit lại backend. Nếu phát hiện lỗi ngoài scope, ghi riêng.

### Token và giá trị

Token được khai báo tại `src/styles/globals.css`, ánh xạ qua `@theme inline` thành utility dùng chung. Các giá trị dưới đây là CSS px, không thay đổi theo root font:

| CSS variable | Giá trị | Utility semantic |
| --- | --- | --- |
| `--admin-topbar-height` | 48px | giữ `admin-topbar` |
| `--admin-topbar-mobile-height` | 56px | `admin-topbar-mobile` |
| `--admin-page-padding-x` | 16px; 12px dưới640px | `admin-page-x` |
| `--admin-page-padding-y` | 12px | `admin-page-y` |
| `--admin-page-header-padding-y` | 8px | `admin-page-header-y` |
| `--admin-page-section-gap` | 12px ở mọi desktop width | giữ `admin-page-section` |
| `--admin-card-padding` | 14px | `admin-card` |
| `--admin-card-header-padding-y` | 8px | `admin-card-header-y` |
| `--admin-card-header-min-height` | 40px | `admin-card-header` |
| `--admin-card-content-gap` | 8px | `admin-card-content-gap` |

Giữ semantic colors/status palette hiện tại; chưa đổi màu biểu đồ. Không đổi global radius ảnh/controls. Card dùng radius shared8px (token riêng `--radius-admin-card:8px`). Sidebar width224px/collapsed64px giữ nguyên để tránh cắt tên menu dài hơn.

### A — Token owner

Chỉ sửa `src/styles/globals.css`. Thêm token/utility mapping phía trên, loại override desktop khiến `admin-page-section-gap` tăng16px. Không sửa font-size, colors hoặc unrelated styles. Nếu cần một quy tắc adjacency dùng chung cho Card, thống nhất tên với B trước; ưu tiên custom property cho padding-top để className override vẫn đúng.

### B — Shared component owner

Chỉ sửa `src/components/ui/card.tsx`, `src/components/ui/page-header.tsx` và focused test cạnh hai component nếu có lý do kiểm chứng hành vi.

- Card default: nền + border, bỏ shadow. Accent giữ inset và nền có ý nghĩa, bỏ shadow trang trí; không bỏ variant.
- CardHeader: px14, py8, min-height40, gap8; CardContent: p14 khi đứng riêng.
- Khi CardHeader **không có section border** nối trực tiếp CardContent: khoảng cách từ nội dung header tới nội dung content là header bottom8 + content top0. Không áp pt0 cho card chỉ có content hoặc sau wrapper/tab khác. Header có border giữ content top14.
- CardFooter: px14, py8, min-height40. CardTable giữ contract cũ.
- Class override `p-0`, `pt-0`, `p-5` tại caller vẫn đúng. Kiểm tra plain content, header+content, bordered sections, accent và header có actions wrap.
- PageHeader giữ API. Cho title dài wrap trong vùng khả dụng thay vì `shrink-0` đẩy tràn; icon/back không co; actions wrap có chủ đích, không bị mất/cắt. Không tự thêm padding trang vào component header để tránh cộng dồn.

### C — Shell owner

Chỉ sửa:

- `src/components/layouts/main-layout/index.tsx`
- `src/components/layouts/main-layout/components/header.tsx` nếu cần geometry/header alignment, không đổi logic menu/auth
- `src/components/layouts/detail-entry-layout/` sau khi xác minh file render thực tế; chỉ spacing nội bộ, không public detail
- `src/project/reports/pages/safety-inspection-report-page.tsx`: chỉ wrapper header và outer gutters/gaps
- `src/project/dashboard/pages/project-dashboard-page.tsx`: chỉ outer gutters/gaps, không đổi chart/KPI

MainLayout height vars trỏ token `--admin-topbar-height`/mobile, sidebar widths giữ nguyên. Header topbar không height nhỏ hơn48px desktop hoặc56px mobile. Report header dùng px-admin-page-x + py-admin-page-header-y; vùng nội dung dùng cùng gutter. Dashboard outer p dùng page-x/page-y. Detail-entry wrapper chỉ đổi nếu có wrapper dùng chung rõ ràng, giữ toolbar persistent và back behavior.

### Tích hợp và validation

- Root kiểm tra diff, ownership và utility mapping sau các agent. Không sửa đè công việc user hoặc agent khác.
- Mỗi agent không chạy full build; root chạy một build khi tích hợp xong vì đây là thay đổi shared primitives/shell. Focused import lint cho TS thay đổi; `tsc` cuối trước browser; chạy focused tests hiện hữu liên quan nếu có.
- Browser chỉ kiểm tra các thay đổi geometry ở1366×768 và1920×1080; header/report/card không tràn, collapse sidebar không che bảng. Không thực hiện save/mutation dữ liệu để test spacing.
- Ghi rõ trường hợp chưa kiểm chứng, không dùng build thay thế bằng chứng thị giác.

### Tiêu chí bàn giao user giai đoạn 1

1. Topbar desktop48px, mobile56px, không che content hoặc toolbar.
2. Header báo cáo giảm khoảng trắng trên/dưới; title/actions còn dùng được ở title dài và màn hình hẹp.
3. Card không có bóng trang trí; title/content gần nhau hơn ở default borderless section, content-only vẫn có padding đủ.
4. Không thay đổi số liệu, tab, filters, navigation, nút thao tác hoặc quyền.
5. Card/toolbar ở density hiện tại và theme đang dùng không có overlap; các mode khác có checklist cho user test.
6. Báo cáo rõ chart/row/gallery vẫn thuộc giai đoạn sau, không gọi giai đoạn1 là hoàn tất redesign.

## Giai đoạn 2 — mật độ, control và bảng

Giai đoạn 1 đã được user xác nhận. Giai đoạn 2 làm trên shared primitives hiện có; registry builder không có đầu ra nào cần scaffold hay regenerate. Bảng tiếp tục mặc định dense và `dense: false` tiếp tục là ngoại lệ chủ động. Ba lựa chọn mật độ và dữ liệu lưu trong Appearance giữ nguyên định dạng.

| Token (giá trị rem quy đổi theo mặc định trình duyệt) | Nhỏ | Vừa | Lớn |
| --- | --- | --- | --- |
| `--admin-control-height-sm` | 26px | 28px | 32px |
| `--admin-control-height-md` | 32px | 34px | 38px |
| `--admin-control-height-lg` | 36px | 40px | 44px |
| `--admin-grid-header-height` | 30px | 34px | 38px |
| `--admin-grid-cell-padding-y` | 4px | 6px | 8px |
| `--admin-grid-toolbar-gap` | 8px | 10px | 12px |
| `--admin-grid-identity-size` | 32px | 36px | 44px |

- Giữ baseline chữ và mọi rem ngoài phạm vi mật độ ở 90% kích thước mặc định trình duyệt (14.4px với mặc định 16px). Dùng `font-size: 90%` thay cho inline font size theo density. Chọn mật độ chỉ đổi hình học của các thành phần ở bảng trên. Dùng `data-app-density` trên html, mặc định CSS là Nhỏ. Kích thước token dùng rem tương ứng với baseline 14.4px để đi theo cỡ chữ do người dùng đặt. Áp token khi html chứa shell admin nội bộ (đánh dấu `data-admin-density-scope` ở MainLayout và DetailEntryLayout) để overlay portal trong admin cũng nhận token, các màn hình ngoài shell dùng fallback cũ. Không đổi schema, theme, mặc định sidebar, dữ liệu, quyền hay luồng lọc/xuất.
- A sở hữu globals.css, provider và test provider, marker ở hai shell. Test kế thừa đang mong auto-collapse mặc định true trong khi runtime false. Sửa kỳ vọng theo runtime, không đổi hành vi. Giữ tên/giá trị lưu small/medium/large.
- B sở hữu Button, Input (cả nhóm/phụ kiện đã dùng variant), Select, MultiSelect và các shared trigger tương đương thực sự có kích thước mặc định tương ứng (kiểm tra SelectSearch/combobox). Áp token vào h/min-h và cả chiều rộng action vuông nếu cùng variant; dùng arbitrary var utility với fallback theo kích thước gốc cho màn ngoài admin. Giữ API variants, explicit caller overrides, các ô tag/trigger nhiều dòng co giãn, keyboard, focus, loading, label, icon, padding ngang và typography. Ngoại lệ control chuyên dụng giữ kích thước hiện tại. So khớp SelectSearch ở list và pagination với control cùng size; không đổi h của list option trong popup.
- C sở hữu DataGridTable, DataGridHeader, DataGridPagination, MaterialIdentity và test tập trung nếu cần. Áp chiều cao header và padding dọc vào nhánh dense, dùng chung cho skeleton/body. Giữ padding ngang, đo kích thước cột, sticky/pinning và action width. Toolbar/pagination chỉ đổi gap và đồng bộ skeleton, giữ responsive và thứ tự. MaterialIdentity dùng token ảnh/placeholder và thu icon tương ứng **chỉ trong dense DataGridTable**: gắn data attribute biểu thị dense trên table, CSS đặt biến theo ancestor bằng selector theo ngữ cảnh trên identity (C phối hợp A hoặc dùng Tailwind arbitrary variant). Giữ ảnh thật, tên/mã và hành vi; các thẻ ở report/label, editor riêng, QR và màn detail giữ hình học hiện tại. Không sửa code generated hay column definitions. Hàng được phép cao thêm với tên dài/nhiều dòng; không ép fixed height.
- Root cập nhật nhãn mật độ ở hai catalog ngôn ngữ, bỏ phần trăm zoom đã lỗi thời. Kiểm tra tập trung provider/import/TypeScript/build, và nếu browser khả dụng đo cùng cỡ chữ ở ba mật độ và hình học ở 1366/1920. Bàn giao user kiểm tra Settings chọn Nhỏ/Vừa/Lớn sau reload, danh sách thiết bị có ảnh thật/tên dài, toolbar lọc và pagination, dropdown tìm kiếm, bảng cuộn ngang với cột ghim, dialog form và các tab nội bộ. Chờ user test trước giai đoạn 3.

## Giai đoạn 3 — Tổng quan và Báo cáo kiểm định

Chỉnh bố cục hai màn trên dữ liệu hiện có. Giữ nguyên quyền từng chart, số tháng, từng thang đo nhập/bàn giao, tên viết tắt EPS trên trục và tên đầy đủ trong tooltip. Báo cáo giữ bộ lọc (kể cả nâng cao), ngày, export, tổng/tỷ lệ/tiến độ, chế độ Chart và Chi tiết, cột hạn kiểm định gần nhất, danh sách đủ đơn vị và mẫu. Không đổi query/RPC, không dùng dữ liệu client để thay đổi nghiệp vụ tổng hợp. Toolbar hiện suốt loading/error/empty. Với dashboard dùng một ErrorState trong vùng nội dung dữ liệu chung, vì một request cấp toàn bộ cụm. Không giấu zeros hay cắt dữ liệu để rút ngắn màn.

- Root sở hữu `src/components/ui/admin-metric-strip.tsx`: một Card riêng cho mỗi KPI, 4 cột từ md, 2 cột dưới đó; không fixed height, tiêu đề wrap, dùng số tabular, mỗi mục nhận key, label, value, optional icon/detail dạng ReactNode để caller sở hữu localization, loading và màu semantic. API `AdminMetricStrip({label, items})`, `label: string`, `items: readonly { key: string; label: ReactNode; value: ReactNode; icon?: ReactNode; detail?: ReactNode }[]`.
- A sở hữu `src/project/dashboard/**` giao diện. Dùng KPI strip chung; cặp chart tháng hai cột từ lg, một chart có quyền trải hết hàng, plot 176px, 12 tháng giữ đủ điểm và số 0, tick không chồng ở cửa sổ hẹp. Hàng dưới hai cột từ lg, card căn đầu hàng. EPS nội dung khoảng 30px mỗi đơn vị, viewport tối đa 240px có cuộn được bằng bàn phím, giữ legend ngoài viewport và tooltip đầy đủ. Donut và legend gọn, side by side khi đủ chỗ; loading dùng cấu trúc và chiều cao gần nội dung thật, error retry và successful missing summary có empty state. Dùng message ID sẵn hoặc cả vi/en cho copy mới.
- B sở hữu `src/project/reports/**` giao diện. Dùng KPI strip chung; Chart/Chi tiết theo đơn vị chiếm toàn chiều ngang. Các nhóm/mẫu nối tiếp bên dưới, mỗi nhóm có card riêng. Chart viewport tối đa 300px có scroll focus nếu nhiều đơn vị, khoảng 30px mỗi đơn vị, giữ đủ dữ liệu, legend 3 trạng thái dễ thấy và tabs nằm ngoài vùng cuộn. Giữ bảng chi tiết scroll ngang độc lập, mọi cột và tooltip; tránh buộc scroll ngang toàn trang và giữ nguyên semantics. Giữ mẫu thiết bị dưới dạng thẻ trong mỗi nhóm, với lưới 1/2/4 cột theo chiều rộng màn hình. Mỗi thẻ hiển thị tên, mã, số lượng và tiến độ kiểm định. Không chỉnh mã export, API, hành vi bộ lọc. Thực hiện check cả ít/nhiều đơn vị. Dùng message ID sẵn hoặc cả vi/en cho copy mới.
- Dùng builder cho chart mới hoặc khi cần đổi spec, regenerate vào scratch rồi reconcile; ưu tiên compose các chart đã scaffold qua props hoặc cuộn ở caller. Nếu đổi chiều cao chart đã tùy chỉnh, giữ options/series và tooltip; chỉnh spec nếu đó là giá trị đang được spec sở hữu. Không tạo chart thứ hai chỉ để dàn trang.
- Root tích hợp, chạy import lint, production build và test tập trung. Nếu browser đã đăng nhập khả dụng, đo ở 1366×768 và 1920×1080, kiểm tra màn hẹp và tab/scroll. Mục tiêu ở 1366×768 là thấy trọn KPI và ít nhất một cụm phân tích. Sau bàn giao, chờ user test trước giai đoạn 4.

## Nhật ký bàn giao

### Checklist user test giai đoạn 1

- [ ] `/bao-cao/kiem-dinh-thiet-bi-an-toan`: title/Xuất Excel/bộ lọc còn đầy đủ; khoảng trắng đầu trang và title–content gọn hơn; thử mở bộ lọc nâng cao.
- [ ] `/`: topbar, tiêu đề và card không overlap; số liệu và chart giữ nguyên.
- [ ] `/vat-tu`: menu thu gọn/mở lại không che bảng; search, pagination và thao tác row giữ vị trí hợp lý. Row ảnh/QR chưa được thu nhỏ ở giai đoạn này.
- [ ] Mở chi tiết hoặc form sửa trong tab nội bộ: toolbar/back/action không bị cắt, có thể đọc tiêu đề dài và cuộn nội dung.
- [ ] Màn hình laptop và màn hình rộng: kiểm tra gutter, title/actions, Card có/không border; thử theme và density đang sử dụng.
- [ ] Gửi lỗi kèm route và thao tác gây lỗi; root sửa giai đoạn 1 trước khi giao giai đoạn 2.

- 09/12/2026: contract giai đoạn 1 chốt trước khi giao ba sub-agent; đã tích hợp token, Card/PageHeader và shell. Chờ user test trước giai đoạn 2.
- Kiểm tra đạt: 4/4 Card tests (bao gồm caller override `p-0`, `p-5`, `pt-0`), import lint trên toàn bộ TS thay đổi, `git diff --check`, production build (TypeScript + Vite). Build có cảnh báo chunk lớn hơn 3000 kB; không xử lý bundling trong phạm vi giao diện.
- Card dùng arbitrary utilities tham chiếu semantic CSS variables vì tailwind-merge hiện tại không nhận diện xung đột giữa `p-admin-card` và padding override của caller. Không hard-code giá trị riêng ở component.
- Chưa kiểm chứng trực quan bản triển khai ở 1366/1920px, mobile, dark mode và density khác: browser connector trả về `Local browser access is unavailable for this chat`. Audit/prototype trước đó không thay thế kiểm chứng bản code mới. Checklist phía trên dành cho lần test này.
- Ngoài phạm vi: dashboard có nhánh query thành công nhưng thiếu `summary` có thể để trống content; giữ nguyên trong giai đoạn 1, cần xử lý khi làm dashboard ở giai đoạn 3.

### Checklist user test giai đoạn 2

- [ ] `/cai-dat`: chọn Nhỏ, Vừa và Lớn. Kiểm tra cỡ chữ giữ ổn định giữa ba mức, control thay đổi độ cao và lựa chọn vẫn đúng sau tải lại.
- [ ] `/vat-tu`: so số hàng nhìn được ở cùng kích thước cửa sổ. Dùng cả thiết bị có ảnh thật và tên dài. Thử lọc, đổi trang, cuộn ngang và dùng cột thao tác ghim bên phải.
- [ ] Mở danh sách chọn thiết bị, dialog có bộ chọn nhiều mục và trang sửa nội bộ. Gõ tìm, điều hướng bằng bàn phím, chọn nhiều mục và kiểm tra chiều cao trigger có thể mở rộng khi cần.
- [ ] Thử ở 1366px và 1920px, kiểm tra riêng thanh phân trang ở cửa sổ hẹp.

- 09/12/2026: user xác nhận giai đoạn 1. Giai đoạn 2 đã tích hợp ba phần theo contract. Nút thao tác nhỏ dạng icon trong bảng giữ hộp 28px vì kích thước cột đã dành sẵn cho từng nút.
- Kiểm tra tập trung đạt 55/56. Lỗi có sẵn duy nhất là test màu chữ placeholder của MultiSelect. Đã đối chiếu HEAD: test đòi `text-muted-foreground/80` trong khi component dùng `text-muted-foreground`. Import lint và `git diff --check` đạt.
- Production build (TypeScript + Vite) đạt. Đã đối chiếu CSS xuất ra có baseline chữ, selector của ba mức mật độ, kích thước control, padding ô bảng và selector ảnh thiết bị trong bảng dense.
- Chưa kiểm tra trực quan trên browser đăng nhập vì chat không có kết nối trình duyệt local. Bàn giao theo checklist phía trên.

### Checklist user test giai đoạn 3

- [ ] Tổng quan: bốn KPI và hai biểu đồ tháng cùng hiện trong khung laptop. Đối chiếu số liệu và đơn vị ở tooltip. Nếu chỉ có quyền một loại phiếu, biểu đồ được phép xem dùng hết hàng.
- [ ] Báo cáo kiểm định: đổi kỳ và lọc nâng cao, đối chiếu tổng/tỷ lệ với Excel, chuyển Biểu đồ ↔ Chi tiết và kiểm tra cột hạn gần nhất. Thử phạm vi có nhiều đơn vị để cuộn đến dòng cuối.
- [ ] Kiểm tra bốn card KPI riêng, phần theo đơn vị toàn chiều ngang và các nhóm/mẫu xếp bên dưới ở cả desktop và cửa sổ hẹp.

- Giai đoạn 3 đã tích hợp. Production build, import lint, diff check và 19 test Card/chart builder đạt.
- Edge phiên đăng nhập: đo Tổng quan và Báo cáo ở 1366×768/1920×1080. Tổng quan có dải KPI 59px và hai biểu đồ tháng 176px. Báo cáo hai cột ở desktop, một cột ở 390px; vùng biểu đồ 300px với nội dung 318px, phím End cuộn đến cuối, tab Chi tiết hiện đủ bốn cột. Chưa chạy xuất Excel, đối chiếu tổng qua file hoặc kiểm tra bằng tài khoản hạn chế quyền trong lượt này.

- Theo mốc user xác nhận lại: đã kiểm tra 4 card KPI riêng trên Tổng quan và Báo cáo. Phần theo đơn vị và các nhóm cùng chiều rộng tại 1366px và 390px. Tab Chi tiết giữ đủ 4 cột, bảng tự cuộn ngang ở trong card khi cần.
