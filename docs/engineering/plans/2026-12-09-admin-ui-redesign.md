# Nâng cấp giao diện quản trị EpsQRCode

Ngày khảo sát: 09/12/2026. Checkout: `main`, HEAD `00f19fad`.

## Trạng thái và phạm vi

User đã duyệt hướng thiết kế chung và bước audit + dựng bộ mẫu. Phạm vi đích là toàn hệ thống, không phải chỉnh riêng trang báo cáo. Tài liệu này ghi baseline và phương án triển khai; các thông số đề xuất chưa phải mặc định đã triển khai.

User tiếp tục cho phép triển khai bằng sub-agent và sẽ test sau mỗi giai đoạn. Phạm vi, ownership và điều kiện chuyển giai đoạn được quản lý tại [contract triển khai](2026-12-09-admin-ui-implementation-contract.md). Chỉ thực hiện từng giai đoạn, bàn giao rồi chờ kết quả test.

Bộ mẫu trong chat gồm báo cáo kiểm định, dashboard, danh sách thiết bị, chi tiết và form sửa. Đây là prototype độc lập, không gọi API, không ghi dữ liệu và không phải scaffold sản phẩm. Builder gate đã được đối chiếu: khi đưa vào sản phẩm phải cập nhật fixture/generate/reconcile các surface thuộc builder; không copy HTML của prototype vào React.

## Bằng chứng trực tiếp

Khảo sát bằng browser extension trên phiên đăng nhập đang mở tại `https://localhost:5175`. Browser khả dụng là Edge, không điều khiển desktop. Giữ nguyên dữ liệu, không lưu form, không thay đổi cài đặt tài khoản. Đã reset viewport override và đưa tab gốc về báo cáo sau audit.

Ứng dụng đang có root font **14,4 CSS px**. `AppSettingsProvider` mặc định `density: small`, tính root font bằng `16 × 0.9`. Đây là density của ứng dụng, không kết luận về browser zoom. Không so baseline này với prototype rồi tuyên bố phần trăm cải thiện như một phép thử A/B chuẩn hóa.

| Surface | Baseline quan sát | Nguyên nhân và hướng xử lý |
| --- | --- | --- |
| Báo cáo kiểm định, 1366×768 | Card bộ lọc y≈123, cao≈68; dải KPI y≈205, cao≈92; card chart đầu y≈311, cao≈531; nhóm mẫu bắt đầu y≈856 | Chồng nhiều tầng điều khiển/summary trước dữ liệu; chart full-width và model tile tách thành dãy dọc. Đưa KPI vào một dải, bố trí chart và model table cạnh nhau khi đủ chiều rộng. |
| Báo cáo kiểm định, 1920×1080 | Các mốc dọc gần như không đổi; chart vẫn≈531px; phần nhóm mẫu chỉ bắt đầu gần cuối màn hình | Chiều ngang tăng chưa mang thêm vùng phân tích để so sánh. |
| Dashboard, 1366×768 | KPI cao≈92; hai chart tháng y≈220, cao≈293; hàng dưới y≈527, cao≈420 | Hai chart tháng đang có số 0 nhưng vẫn chiếm gần 300px; hai card hàng dưới bị kéo cao bằng nhau. Giữ dữ liệu 0 và ngữ cảnh thời gian, dùng module có chiều cao theo mục đích. |
| Danh sách thiết bị, 1366×768 | Bảng x≈513, rộng≈1116; header cao36; mỗi hàng dữ liệu≈72,8; thấy khoảng6 hàng đầy đủ trước footer | Sidebar ứng dụng + cây nhóm≈260px làm hẹp vùng bảng. `MaterialIdentity` dùng `size-16` = 4rem =57,6px ở density hiện tại, cộng padding tạo row lớn. Giảm kích thước ảnh hỗ trợ; giữ tên/mã và khả năng mở ảnh. |
| Chi tiết thiết bị, 1366×768 | Gallery lớn ở cột trái, thông số kỹ thuật bắt đầu gần đáy màn hình; thông tin cơ bản, QR và tình trạng chia nhiều card | Layout thiên về trưng bày ảnh. Chuyển định danh/trạng thái lên đầu; thông tin kỹ thuật là vùng chính, ảnh là vùng hỗ trợ mở rộng được. |
| Form sửa, 1366×768 | Gallery chiếm 35% vùng form; trường thông tin xếp một cột trong phần còn lại | Chuyển gallery về cột hỗ trợ giới hạn chiều rộng, ghép trường ngắn thành hai cột khi đủ chỗ, label vẫn ngang. |

Lưu ý: screenshot ngay sau thay đổi viewport có thể chụp giữa lúc chart resize/animation. Không dùng hình chart đang chuyển tiếp để kết luận lỗi tỷ lệ số liệu.

## Nguồn mã và các owner cần sửa

- `src/providers/app-settings-provider.tsx`: density đang scale toàn bộ rem qua root font. Cần tách **mật độ khoảng cách/kích thước control** khỏi **cỡ chữ người dùng chọn**, không tiếp tục hạ root font để giải quyết layout.
- `src/styles/globals.css`, `src/styles/config.metronic.css`: semantic token về nền, màu, typography, spacing, shell.
- `src/components/ui/page-header.tsx`: header không tự tạo padding lớn; cần sửa cả page wrapper/shell tiêu thụ nó.
- `src/components/ui/card.tsx`: header `px-5 py-3 min-h-12`, content `p-5`; default có nền + border + shadow. Phải thiết kế cách ghép header/content, không chỉ giảm đồng loạt padding.
- `src/project/reports/pages/safety-inspection-report-page.tsx`: wrapper đầu trang `pt-4 pb-4 lg:pt-5 lg:pb-5`; grid mẫu thiết bị và chart cần đổi composition.
- `src/project/dashboard/pages/project-dashboard-page.tsx`: `epsChartHeight = Math.max(288, epsMaterials.length * 38 + 28)` không có trần theo viewport; hàng chart còn dùng stretch.
- `src/components/material-identity.tsx`: owner của ảnh/tên/mã trong cell. Mở rộng ngữ cảnh hiển thị ở đây và cập nhật mọi consumer phù hợp; không thay cell bằng plain text.
- `src/project/materials/table/material.columns.generated.tsx`: dùng `MaterialIdentity`, `MaterialAvailabilityCell`, `MaterialQrCodeButton`, `MaterialConditionBadge`. Đây là nguồn renderer phải giữ khi chỉnh list/grouped view.
- `src/project/materials/components/material-qr-code-button.tsx`: QR thật có hành vi phóng to, size mặc định40px. Không thu QR tới mức không đọc được hoặc thay bằng QR giả.
- `src/project/materials/pages/material-detail-page.tsx`: cần phân biệt detail nội bộ và public detail trước khi đổi gallery/information layout vì file phục vụ cả hai ngữ cảnh.
- `src/project/materials/pages/material-editor-page.tsx`: layout `0.35fr / 0.65fr`; form fixture hiện khai báo toàn bộ trường `width: full`.
- `src/project/materials/forms/material.form.fixture.ts`: owner của cấu trúc trường sinh bởi builder. Đổi fixture rồi generate scratch, reconcile `material-form.generated.tsx`.

Reference đã đối chiếu: `web-template/src/components/ui/page-header.tsx` có cùng dạng header hành động. Không thay đổi repo reference trong đợt khảo sát này.

## Hệ thống thiết kế đề xuất

### Phân cấp và bề mặt

1. Shell và navigation giúp định vị, dùng độ nhấn thấp hơn dữ liệu.
2. Header có title/action, không mô tả lại điều người dùng đã biết.
3. Nhóm số liệu chung phạm vi vào một dải; chia bằng divider nhẹ.
4. Card dành cho cụm độc lập có heading/lifecycle. Nội dung bên trong dùng alignment và divider, không lồng card để trang trí.
5. Border phân vùng/control; shadow chủ yếu cho overlay. Giữ focus/selected dễ nhận biết.
6. Một màu nhấn xuyên suốt. Màu semantic theo trạng thái, không tô màu mọi icon/card. Đặc biệt **chưa kiểm định trong kỳ không đồng nghĩa quá hạn**; nếu giảm mảng đỏ thì giữ label/số lượng rõ và tách màu cảnh báo thực sự.

### Token khởi điểm, cần chốt bằng màn hình thật

| Vai trò | Giá trị thử nghiệm |
| --- | --- |
| Chữ nội dung | 14px, font Be Vietnam Pro hiện có |
| Title trang / section | 18–20px /14–16px |
| Metadata | 12px; không dùng cho nội dung chính |
| Control desktop | 32–36px; touch≈44px |
| Header trang | khoảng48–56px kể cả padding ở trạng thái một dòng |
| Row một dòng / identity hai dòng | khoảng32–36px /48–52px, theo nội dung thực tế |
| Thumbnail trong row | 28–32px, giữ phóng to/preview |
| Khoảng cách cùng nhóm / khác nhóm | 6–8px /12–16px |
| Panel radius | 6–8px |
| Cột ảnh hỗ trợ form | khoảng200–250px; không lấy tỷ lệ 35% |

Không biến tất cả thành fixed height: label dài, zoom, validation và bản dịch phải được wrap. Không ép row hai dòng/ảnh vào chuẩn row một dòng.

### Chart và dữ liệu dài

- Mỗi chart cần một câu hỏi rõ: số lượng, tỷ trọng, xu hướng hoặc tiến độ. Không dùng một loại chart cho mọi câu hỏi.
- Chart tổng quan không tăng chiều cao vô hạn theo bản ghi. Trên tập lớn phải có đường xem đầy đủ: phân trang, lọc theo cấp hoặc detail table. Top N cần nhãn phạm vi, tổng số và cách mở toàn bộ.
- Prototype báo cáo dùng **số lượng theo đơn vị** để kiểm chứng bố cục. Đây là view thay thế được đề xuất; khi triển khai phải **giữ khả năng xem tiến độ theo đơn vị** đang có, có thể bằng switch/tab cùng footprint. Không âm thầm bỏ chart phần trăm hoặc detail mode.
- Prototype gom model tiles thành bảng, giữ tên/số lượng/tỷ lệ. Khi triển khai vẫn dùng renderer nghiệp vụ, đầy đủ mã/ảnh/tooltip và truy cập detail tương ứng.
- Dashboard phải giữ riêng số thiết bị nhập và lượt bàn giao, thang đo và đơn vị rõ ràng. Không gộp hai đại lượng.
- Không ép chiều cao hai panel bằng nhau khi panel nhỏ không cần khoảng trống. Có thể nhóm các panel phụ vào cùng một cột.

### List, detail và form

- List giữ DataGrid, sticky header/actions và pagination chung. Cây lọc có thể thu gọn, không luôn lấy một cột rộng khi catalog rất nhỏ.
- Prototype thử QR là cột bật theo nhu cầu; khi triển khai giữ tùy chọn hiện QR và hành vi hiện có. Đây là quyết định hiển thị, không bỏ chức năng.
- Prototype minh họa subset cột, không thay contract đầy đủ: cột nhóm, đơn vị, switch trạng thái, grouped view, multi-select/bulk actions, menu row và quyền phải được bảo toàn qua renderer/query hiện có.
- Đơn vị viết tắt chỉ dùng khi read model có giá trị chuẩn và luôn có tên đầy đủ qua tooltip/chi tiết; không tạo acronym bằng frontend.
- Detail: header định danh/trạng thái, nội dung nghiệp vụ trước; ảnh hỗ trợ. Không áp thiết kế desktop nội bộ vào public QR/mobile mà chưa đánh giá riêng.
- Form: label ngang; hai cột cho trường ngắn; trường tên/mô tả dài chiếm toàn hàng. Vùng chỉ đọc dùng label/value khi phù hợp. Giữ toàn bộ field, validation, quyền và thứ tự nghiệp vụ hiện có; prototype chỉ minh họa một phần general tab.
- Các tab kỹ thuật, kiểm định, lịch sử và workflow không bị bỏ khi chuyển từ mẫu sang sản phẩm.

### Loading, error và empty

- Header, toolbar và heading tĩnh còn nguyên. Skeleton theo vùng thay vì chỉ spinner ở giữa trang.
- Lỗi cluster trong dashboard/report nằm tại cluster đó, dùng `ErrorState` trực tiếp trong parent hiện có.
- Detail chỉ lỗi toàn vùng nội dung khi core record thất bại; tab độc lập lỗi cục bộ.
- Empty vẫn giữ scope/filter; rõ không có dữ liệu hay filter không khớp. Không biến lỗi thành số0.
- Khi background refresh, giữ dữ liệu cũ và ngữ cảnh; prototype không mô phỏng mạng thật nên hành vi này phải kiểm tra khi tích hợp.

## Benchmark dùng cho quyết định

- SAP Fiori content density: https://www.sap.com/design-system/fiori-design-web/v1-154/foundations/visual/cozy-compact — thống nhất density ở cấp ứng dụng, phù hợp kiểu tương tác.
- Carbon tables: https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines — phối hợp row, toolbar và pagination, dành đủ chiều ngang cho dữ liệu.
- NN/g visual hierarchy: https://www.nngroup.com/articles/visual-hierarchy-ux-definition/ — nhóm bằng proximity, tương phản và tỷ lệ; container dùng có chọn lọc.
- UI Skills interface-design: https://www.ui-skills.com/skills/dammyjay93/interface-design — thiết kế theo người dùng/tác vụ, thống nhất typography/layout/navigation.
- UI Skills better-ui: https://www.ui-skills.com/skills/jakubkrehel/better-ui — polish sau interaction, border cho cấu trúc và shadow cho elevation.
- W3C target size: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum — không đánh đổi khả năng thao tác khi tăng density.

Nguồn được đọc trong bước nghiên cứu trước. Đây là nguyên tắc tham khảo, không phải chứng nhận UI đạt chuẩn hoặc căn cứ chép nguyên bộ kích thước của hệ thống khác.

## Thứ tự triển khai và kiểm chứng

1. **Nền tảng:** chốt token density tách typography, semantic surface, page wrapper; áp dụng shell/header. Kiểm tra toàn bộ consumer quan trọng và các chế độ appearance đang hỗ trợ.
2. **Component:** Card composition, toolbar, input/button, DataGrid, MaterialIdentity/QR/semantic badges. Giữ API tương thích trừ khi có thay đổi contract được chủ động thống nhất; không tạo lớp tương thích dữ liệu legacy.
3. **Mẫu báo cáo/dashboard:** sửa layout, chart bounds và cơ chế xem toàn bộ; giữ số liệu/filters/query keys/permissions. Nếu cần summary/batch/pagination mới thì thiết kế backend contract riêng, không tải tất cả rồi đếm ở browser.
4. **Mẫu list:** cập nhật fixture và regenerate/reconcile; giữ renderer nghiệp vụ, thông tin đầy đủ và bộ lọc. Kiểm tra cây lọc đóng/mở không gây vòng lặp resize.
5. **Mẫu detail/form:** đồng bộ cấu trúc thông tin, gallery hỗ trợ, horizontal form; kiểm tra tab, validation, unsaved changes, loading/error.
6. **Nhân rộng:** inventories theo các nhóm vật tư, danh mục, phiếu và quản trị; xác nhận từng nhóm không còn page-specific size/spacing patch dư thừa. Cập nhật docs và builder defaults để trang mới không quay lại mẫu cũ.

Mỗi đợt cần kiểm tra 1366×768 và 1920×1080 ở cùng density/zoom, dữ liệu ít/nhiều, tên tiếng Việt dài, keyboard/focus, scroll/overlay và loading/error. Khi sửa source TS: focused import lint, TypeScript; test tập trung theo hành vi; build ở mốc hoàn thành đợt shared/feature, không chạy lại sau mỗi chỉnh pixel.

## Tiêu chí nghiệm thu

- Màn hình laptop đọc được KPI và ít nhất một cụm phân tích hoàn chỉnh mà không phải cuộn qua header/filter lớn.
- Tập 9–10 đơn vị hiện tại không làm một chart tổng quan vượt màn hình; tập lớn vẫn truy cập đầy đủ dữ liệu, không cắt thầm.
- Bảng identity hai dòng tăng số hàng hữu ích nhìn thấy mà vẫn đọc tên/mã và thực hiện thao tác được. Đo trên row thật có ảnh/QR, không chỉ trên placeholder prototype.
- Form thấy được nhiều trường hơn với cùng cỡ chữ; không thiếu tab, field hoặc validation so với phiên bản cũ.
- Loading/error giữ context; lỗi cục bộ không giấu toàn dashboard.
- Không phát sinh global horizontal overflow; bảng quá rộng có vùng cuộn riêng và pinned actions không che mất nội dung đang cần đọc.
- Không tuyên bố đạt WCAG đầy đủ chỉ từ kiểm tra viewport; cần kiểm tra contrast, keyboard và semantics khi tích hợp thật.

## Kiểm tra đã thực hiện với prototype

- Local DOM execution: 16 tổ hợp 4 màn hình × 4 trạng thái; không có lỗi JavaScript.
- Tìm kiếm mã trong 8 record mẫu; lọc active/inactive; chuyển list→detail→edit→cancel; submit chỉ hiển thị thông báo, không gửi dữ liệu.
- Kiểm tra tổng 8 đơn vị và 10 mẫu đều bằng 973; số liệu là snapshot quan sát, không tự cập nhật.
- Browser kiểm tra bố cục ở1366 và 1920, error→retry, và reflow tại 320px. Bảng rộng được giữ trong vùng cuộn riêng.
- Ảnh trong prototype là slot có nhãn, không phải asset thật. Các thao tác upload/export/QR chỉ mô tả vị trí và thông báo giới hạn.
- Chưa triển khai/test API hay backend; chưa chạy production build vì chưa sửa source ứng dụng.

Không dùng số đo prototype để cam kết tốc độ thao tác hoặc mức tăng density thực tế trước khi tích hợp và đo lại trên cùng môi trường.
