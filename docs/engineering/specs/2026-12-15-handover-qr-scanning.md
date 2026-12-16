# Quét mã QR cho phiếu bàn giao (bên giao và bên nhận)

## Mục tiêu & Phạm vi

Bổ sung tính năng quét mã QR vật tư trực tiếp vào quy trình lập, chỉnh sửa và nhận phiếu bàn giao trên nền web, giúp người dùng thao tác nhanh bằng điện thoại hoặc ghép cặp điện thoại với máy tính mà chưa cần phát triển Mobile App riêng.

### Phạm vi triển khai

- **Bên giao / chủ phiếu:** Quét mã QR trên thiết bị thật để tự động kiểm tra điều kiện khả dụng và chèn vào danh sách vật tư cần giao (`HandoverItemsEditorTable` tại màn tạo mới, sửa bản nháp, sửa phiếu đang mở và phiếu kho).
- **Bên nhận:** Quét mã QR như **công cụ phụ trợ** khi đối chiếu nhận (`HandoverRecipientReview` / `HandoverDetailPage`) để khớp đúng thiết bị thực tế từ bên giao, tích xác nhận nhanh và phát hiện quét nhầm thiết bị. Bên nhận vẫn toàn quyền tích, sửa tình trạng và ghi chú thủ công trên web như hiện tại.
- **Hai chế độ quét dùng chung trên nền web:**
  1. **Quét trực tiếp trên thiết bị hiện tại (In-browser Web Camera Scanner):** Mở camera ngay trong dialog/trang web trên trình duyệt điện thoại (hoặc máy tính có camera) để quét liên tục nhiều tem.
  2. **Quét đồng bộ từ xa (PC + Điện thoại / Companion Scan Session):** Mở phiếu trên máy tính, bật phiên quét và quét mã ghép cặp bằng điện thoại một lần; điện thoại quét tem nào thì tự động đẩy vật tư hoặc đánh dấu đối chiếu vào màn hình máy tính theo thời gian thực, không cần bấm Lưu ở điện thoại và không gây xung đột `version`.

### Ngoài phạm vi giai đoạn này

- Phát triển ứng dụng di động native (iOS / Android).
- Thay đổi cấu trúc tem QR đã in (`getMaterialQrUrl` trong `src/project/materials/utils/material-qr.ts`).
- Bắt buộc bên nhận phải quét đủ 100% mã QR mới được ký xác nhận nhận.
- Thay đổi quy trình duyệt/ký hoặc khóa lạc quan `expectedVersion` hiện có của phiếu bàn giao.

---

## Định dạng mã QR & Phân giải vật tư

### Định dạng nguồn

Hiện tại mã QR vật tư được sinh bởi `getMaterialQrUrl` (`src/project/materials/utils/material-qr.ts`) dưới dạng URL:

- `${origin}/vat-tu/${materialId}?open=scan` (khớp route `ROUTES.PROJECT.MATERIAL_DETAIL` = `/vat-tu/:id`).

### Quy tắc phân giải (`parseMaterialQrPayload`)

Khi nhận chuỗi thô từ camera hoặc ô nhập tay / súng bắn mã vạch:

1. Nếu là URL hợp lệ (hoặc đường dẫn tương đối) có pathname khớp `/vat-tu/<uuid>` (bỏ qua query/hash đi kèm như `?open=scan`), trích xuất `<uuid>` làm `materialId`.
2. Nếu chuỗi thô bản thân là `<uuid>` hợp lệ, chấp nhận làm `materialId`.
3. Nếu không khớp các dạng trên (ví dụ URL ngoài hệ thống hoặc văn bản không hợp lệ), trả về lỗi định dạng ngay tại giao diện quét và cho phép quét tiếp tem khác, không chuyển trang.

### Thống kê lượt quét (`material_qr_scan_counts`)

- Quét QR trong ngữ cảnh lập/nhận phiếu bàn giao là thao tác nghiệp vụ nội bộ và **không gọi** `record_material_qr_scan` mặc định, nhằm tránh làm sai lệch số lượt quét xem thông tin công khai của tem vật tư.

---

## Luồng nghiệp vụ

### 1. Bên giao / chủ phiếu (thêm vật tư vào phiếu)

- **Điểm vào UI:** Trên thanh công cụ của `HandoverItemsEditorTable` (`src/project/handover/table/handover-items-editor-table.generated.tsx`), hiển thị khi `!readOnly`:
  - Nút / hành động **Quét mã QR**: mở dialog camera quét trực tiếp trên thiết bị đang dùng.
  - Nút / hành động **Quét bằng điện thoại**: tạo phiên quét đồng bộ từ xa và hiển thị mã QR ghép cặp cho điện thoại quét.
- **Điều kiện áp dụng bộ lọc:** Mọi vật tư quét được phải đi qua đúng phạm vi lọc hiện hành của phiếu (`materialFilters` trong `handover-editor-page.tsx`, `excludeReserved = true`, và `allowReservedByHandoverId` khi đang sửa phiếu đã có).
- **Xử lý khi nhận được `materialId`:**
  1. **Đã có trong danh sách `items` của phiếu hiện tại:** Không thêm trùng; hiển thị trạng thái thông báo nhẹ *"Vật tư [Mã] đã có trong phiếu"*.
  2. **Chưa có trong phiếu:** Gọi API tra cứu/xác thực một vật tư theo `materialId` kèm `materialFilters` và `allowReservedByHandoverId`.
     - **Hợp lệ:** Cập nhật danh sách `dialogMaterials` của `HandoverItemsEditorTable` và `append` vào `form` (`items`). Nếu đang bật `groupByModel`, tự gộp vào `groupId` cùng `modelSnapshot.id` đã có trên phiếu hoặc tạo `groupId` mới (`crypto.randomUUID()`). Khởi tạo `condition = material.condition`, `note = material.note ?? ''`.
     - **Không hợp lệ** (ngừng hoạt động, không thuộc phạm vi bên giao/kho/phiếu nhập, đang bị giữ ở phiếu khác, hoặc không tồn tại/không đủ quyền): Không chèn vào phiếu và hiển thị rõ lý do ngay trong khu vực phản hồi của trình quét.
- **Lưu phiếu:** Dữ liệu vẫn tuân theo luồng lưu chuẩn hiện tại của `handover-editor-page.tsx` (`saveHandover`, `saveWarehouseHandover`, `saveOpenHandoverEdit`). Khi người dùng chuyển sang bước xác nhận hoặc rời màn chỉnh sửa, đóng phiên quét từ xa (nếu đang mở).

### 2. Bên nhận (đối chiếu phụ trợ khi nhận bàn giao)

- **Điểm vào UI:** Trong `HandoverDetailPage` (`src/project/handover/pages/handover-detail-page.tsx`) và `HandoverRecipientReview` (`src/project/handover/components/handover-recipient-review.tsx`) khi bên nhận đang ở trạng thái được phép đối chiếu/xác nhận (`canConfirm && !pendingEditMode && !isActionPending`).
  - Hiển thị nút **Quét QR đối chiếu** (quét trực tiếp) và **Quét bằng điện thoại** (ghép cặp từ xa).
  - Hiển thị chỉ báo tiến độ đối chiếu phụ trợ: *"Đã đối chiếu QR: X / Y vật tư"* và huy hiệu trạng thái trên từng dòng vật tư đã được quét khớp.
- **Xử lý khi nhận được `materialId`:**
  1. **Thuộc danh sách `items` của phiếu và chưa đối chiếu trong phiên:**
     - Đánh dấu `materialId` vào tập đã đối chiếu QR (`qrVerifiedMaterialIds`).
     - Đảm bảo dòng tương ứng ở trạng thái nhận (`received = true` trong `reviewResults`, giữ nguyên `condition`, `note`, `groupId` và `onwardRecipientPartyId` hiện tại trừ khi người dùng tự sửa).
     - Phản hồi thành công và tự mở/highlight nhóm hoặc dòng vừa khớp (nếu cần) để bên nhận tiện nhập tình trạng/ghi chú.
  2. **Thuộc danh sách `items` và đã đối chiếu trước đó:**
     - Thông báo nhẹ *"Vật tư [Mã] đã được đối chiếu"*, không ghi đè chỉnh sửa tình trạng/ghi chú mà người dùng đã nhập tay.
  3. **Không thuộc danh sách `items` của phiếu:**
     - Cảnh báo nổi bật màu đỏ: *"Vật tư này không thuộc phiếu bàn giao {code}"* (nếu tra cứu được mã vật tư thì hiển thị kèm mã để dễ nhận biết).
- **Xác nhận hoàn tất (tính chất phụ trợ):**
  - Bên nhận vẫn có thể tự tích nhận/không nhận, sửa tình trạng (`good` / `damaged`), ghi chú, tách nhóm hoặc chuyển giao tiếp trên web hoàn toàn độc lập với việc quét QR.
  - Không khóa nút **Xác nhận** khi chưa quét đủ QR. Trong hộp thoại xác nhận (`confirmOpen`), có thể hiển thị thêm một dòng thông tin nhắc nhẹ nếu còn vật tư chưa quét QR (ví dụ: *"Còn {count} vật tư chưa đối chiếu qua QR"*).

---

## Kiến trúc Quét đồng bộ từ xa (PC + Điện thoại)

Cơ chế này giải quyết trường hợp người dùng mở phiếu trên màn hình lớn PC (kể cả phiếu tạo mới chưa lưu ở `/phieu-ban-giao/tao-moi`) và cầm điện thoại đi quét thiết bị.

### Mô hình dữ liệu tạm thời (PostgreSQL / Supabase)

Tuân thủ kiến trúc single-workspace (không `tenant_id`, không phụ thuộc Supabase Auth ngoài UUID `auth.uid()`):

1. **Bảng `public.handover_qr_scan_sessions`:**
   - `id uuid primary key default gen_random_uuid()`
   - `token text unique not null` (token ngẫu nhiên đủ dài dùng cho URL ghép cặp `/phieu-ban-giao/quet/:token`)
   - `created_by uuid not null references auth.users(id) on delete cascade`
   - `handover_id uuid null references public.material_handovers(id) on delete cascade` (`null` khi tạo phiếu mới chưa lưu)
   - `mode text not null check (mode in ('sender_add', 'receiver_verify'))`
   - `context jsonb not null default '{}'::jsonb` (lưu `materialFilters`, `allowReservedByHandoverId`, mã phiếu/nhãn hiển thị hoặc danh sách `allowedMaterialIds` khi ở chế độ `receiver_verify`)
   - `status text not null default 'active' check (status in ('active', 'closed'))`
   - `expires_at timestamptz not null` (TTL mặc định 2 giờ)
   - `created_at timestamptz not null default timezone('utc', now())`
   - `updated_at timestamptz not null default timezone('utc', now())`

2. **Bảng `public.handover_qr_scan_events`:**
   - `seq bigint generated always as identity primary key`
   - `session_id uuid not null references public.handover_qr_scan_sessions(id) on delete cascade`
   - `material_id uuid not null`
   - `scanned_by uuid not null references auth.users(id) on delete cascade`
   - `status text not null` (kết quả kiểm tra phía server tại thời điểm quét, ví dụ `'accepted' | 'rejected'`)
   - `message text null` (lý do nếu bị từ chối)
   - `created_at timestamptz not null default timezone('utc', now())`
   - Index trên `(session_id, seq)` để PC truy vấn delta nhanh.

### Quyền hạn & Bảo mật

- Thu hồi toàn bộ quyền truy cập trực tiếp bảng từ `anon`, `authenticated`, `public`; chỉ thao tác qua `SECURITY DEFINER` RPCs.
- **Yêu cầu đăng nhập trên cả hai thiết bị:** Mọi RPC (`create_handover_qr_scan_session`, `get_handover_qr_scan_session_by_token`, `submit_handover_qr_scan_event`, `poll_handover_qr_scan_events`, `close_handover_qr_scan_session`) đều kiểm tra `auth.uid() IS NOT NULL` và `public.has_permission('materials:handover:manage')`.
- **Giới hạn chủ sở hữu phiên:** Phiên quét chỉ cho phép chính `created_by = auth.uid()` gửi và đọc sự kiện (một người dùng mở đồng thời trên PC và điện thoại bằng cùng tài khoản). Không mở endpoint `anon`.
- **Giới hạn truy cập vật tư:** Khi điện thoại gửi `materialId`, RPC kiểm tra quyền xem vật tư (`public.can_view_material_current`) và áp dụng bộ lọc từ `session.context` (với `sender_add`) hoặc kiểm tra thuộc `allowedMaterialIds` (với `receiver_verify`) ngay trên server trước khi ghi sự kiện, đảm bảo kết quả phản hồi ngay trên điện thoại khớp với dữ liệu nhận về trên PC.

### Luồng đồng bộ giữa PC và Điện thoại

1. **Tạo phiên trên PC:** PC gọi `create_handover_qr_scan_session` -> nhận `sessionId`, `token`, `expiresAt`. PC hiển thị mã QR chứa URL `${origin}/phieu-ban-giao/quet/${token}`.
2. **Ghép cặp trên điện thoại:** Điện thoại quét mã QR trên màn hình PC để mở route `ROUTES.PROJECT.HANDOVER_QR_SCAN` (`/phieu-ban-giao/quet/:token`).
   - Route này nằm trong `ProtectedRoute` chuẩn của ứng dụng (nếu điện thoại chưa đăng nhập, điều hướng qua đăng nhập rồi quay lại đúng URL `:token`).
   - Giao diện điện thoại hiển thị chế độ (`Thêm vật tư vào phiếu` hoặc `Đối chiếu nhận phiếu`), mã phiếu (nếu có) và khung camera quét liên tục.
3. **Gửi sự kiện từ điện thoại:** Khi camera trên điện thoại đọc được QR vật tư và parse ra `materialId`:
   - Điện thoại gọi `submit_handover_qr_scan_event(p_token, p_material_id)`.
   - Server kiểm tra phiên còn `active` và chưa quá `expires_at`, kiểm tra tính hợp lệ của vật tư theo `context`, ghi sự kiện vào `handover_qr_scan_events` và trả kết quả ngay cho điện thoại hiển thị phản hồi tức thì (xanh/đỏ) mà **không cần bấm Lưu**.
4. **PC nhận cập nhật theo thời gian thực:**
   - Trong lúc dialog **Quét bằng điện thoại** trên PC đang mở, PC dùng short-polling có điều kiện qua `poll_handover_qr_scan_events(p_session_id, p_after_seq)` mỗi `1500ms` (hỗ trợ `AbortSignal`, tự dừng khi đóng dialog hoặc phiên đóng/hết hạn).
   - Mỗi lần nhận danh sách sự kiện mới (`seq > lastSeq` và `status = 'accepted'`), PC tuần tự đưa từng `materialId` qua hàm xử lý `append` (bên giao) hoặc `markVerified` (bên nhận) giống hệt quét trực tiếp, chống trùng `materialId` và cập nhật `lastSeq`.
5. **Đóng phiên:** Khi người dùng đóng dialog trên PC hoặc hoàn tất Lưu/Gửi/Xác nhận phiếu, PC gọi `close_handover_qr_scan_session(p_session_id)`. Ở lượt thao tác tiếp theo, màn hình điện thoại nhận trạng thái `closed` và dừng quét.

---

## Thiết kế Frontend & Trải nghiệm quét trên di động

### Thành phần UI dự kiến

- **Thư viện quét camera:** Dùng thư viện web nhẹ (như `@zxing/browser` hoặc `html5-qrcode`) bọc trong component dùng chung đặt tại `src/components/qr-scanner/` (hoặc trong `src/project/handover/components/` nếu chỉ dùng riêng cho bàn giao trước).
- **Quản lý vòng đời Camera:**
  - Chỉ khởi động `getUserMedia` khi vùng quét hiển thị; ưu tiên camera sau (`facingMode: 'environment'`).
  - Dừng triệt để mọi `MediaStreamTrack` khi đóng dialog, chuyển route hoặc unmount để giải phóng đèn/camera trên iOS Safari và Android Chrome.
  - Lưu ý môi trường HTTPS: trình duyệt di động chỉ cấp quyền camera ở Secure Context (`HTTPS` hoặc `localhost`); môi trường dev đã có sẵn `tools/ensure-dev-cert.mjs`.
- **Chống quét lặp (Cooldown):** Áp dụng cooldown theo từng `materialId` (ví dụ `2500ms`) ở client để một tem đứng trước ống kính không bắn request trùng liên tiếp ở tốc độ khung hình video, trong khi vẫn cho phép quét liên tiếp ngay các tem khác nhau.
- **Phản hồi khi quét:**
  - Hiển thị banner kết quả cố định bên dưới/trên khung camera (tránh toast che mất vùng ngắm camera).
  - Phát âm báo ngắn qua Web Audio API (thành công vs cảnh báo/lỗi) và `navigator.vibrate?.(...)` nếu trình duyệt hỗ trợ.
- **Dự phòng không có Camera / Bị từ chối quyền:**
  - Hiển thị hướng dẫn cấp quyền camera rõ ràng bằng `ErrorState` hoặc thông báo trạng thái ngay trong khung scanner.
  - Kèm ô nhập/dán mã vật tư hoặc URL QR thủ công (hỗ trợ cả súng bắn mã vạch USB/Bluetooth ở chế độ bàn phím HID).
- **Trang Companion trên điện thoại (`/phieu-ban-giao/quet/:token`):**
  - Tuân thủ đầy đủ 3 trạng thái chuẩn của ứng dụng (**Idle**, **Loading**, **Error** với `ErrorState` và giữ nguyên header điều hướng/ngữ cảnh phiên).
  - Hiển thị danh sách lịch sử các vật tư vừa quét trong phiên hiện tại cùng trạng thái phản hồi từ server.

---

## Hợp đồng API & Kiểm thử dự kiến

### Backend RPCs (proposed)

1. `get_handover_scan_material(p_material_id uuid, p_filters jsonb, p_allow_reserved_by_handover_id uuid default null)` — trả về đầy đủ `Material` (khớp shape của `list_materials` / `get_material`) nếu hợp lệ trong phạm vi giao, hoặc trả lỗi nghiệp vụ cụ thể nếu bị giữ/sai chủ sở hữu/ngừng hoạt động.
2. `create_handover_qr_scan_session(p_handover_id uuid, p_mode text, p_context jsonb)` — tạo phiên quét mới cho `auth.uid()`.
3. `get_handover_qr_scan_session_by_token(p_token text)` — lấy thông tin phiên cho giao diện điện thoại (từ chối nếu sai chủ phiên, đã đóng hoặc hết hạn).
4. `submit_handover_qr_scan_event(p_token text, p_material_id uuid)` — xác thực vật tư, ghi nhận sự kiện và trả trạng thái cho điện thoại.
5. `poll_handover_qr_scan_events(p_session_id uuid, p_after_seq bigint)` — trả danh sách sự kiện mới cùng trạng thái phiên cho PC.
6. `close_handover_qr_scan_session(p_session_id uuid)` — đóng phiên chủ động.

*(Giữ nguyên tầng frontend gọi qua Axios `supabaseApi` trong `src/project/handover/api/` để UI độc lập với Supabase SDK.)*

### Tiêu chí nghiệm thu

1. **Phân giải QR:** Quét tem vật tư đang lưu hành (`.../vat-tu/<uuid>?open=scan`) đọc đúng `materialId`; quét QR rác/ngoài hệ thống báo lỗi tại chỗ và không làm thoát khỏi màn quét.
2. **Bên giao — quét trực tiếp:** Mở `/phieu-ban-giao/tao-moi` hoặc bản nháp trên điện thoại, quét liên tiếp 3 vật tư hợp lệ -> cả 3 tự động xuất hiện đúng nhóm trong `HandoverItemsEditorTable`; quét lại vật tư thứ 1 -> không bị nhân đôi; quét vật tư đang thuộc phiếu khác hoặc sai chủ sở hữu -> bị chặn và hiển thị lý do.
3. **Bên giao — quét đồng bộ từ xa (PC + Điện thoại):** Mở `/phieu-ban-giao/tao-moi` (chưa lưu) trên PC, bật **Quét bằng điện thoại**, quét ghép cặp bằng điện thoại và quét 2 tem vật tư -> bảng trên PC tự cập nhật đủ 2 dòng mà không cần bấm Lưu ở điện thoại; bấm Lưu phiếu trên PC thành công bình thường.
4. **Bên nhận — đối chiếu phụ trợ:** Mở phiếu ở trạng thái `pending` cho bên nhận, quét đúng 2/3 vật tư -> tiến độ cập nhật `2/3`, dòng tương ứng hiện trạng thái đã quét QR; quét nhầm 1 vật tư không có trên phiếu -> cảnh báo đỏ và không thay đổi dữ liệu phiếu; vật tư thứ 3 không quét vẫn tích/chỉnh tình trạng thủ công và bấm **Xác nhận** hoàn tất phiếu bình thường.
5. **Bảo mật & Vòng đời tài nguyên:** Tài khoản chưa đăng nhập hoặc không có quyền `materials:handover:manage` hoặc khác `created_by` không thể gửi/đọc sự kiện của phiên; đóng dialog quét tắt hoàn toàn luồng camera và dừng polling.
