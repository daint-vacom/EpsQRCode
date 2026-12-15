# Nhóm vật tư và bàn giao tiếp từ phiếu bàn giao

## Luồng nghiệp vụ

Hai bước **Vật tư bên giao** và **Bên nhận hiệu chỉnh** dùng cùng bảng mở rộng hai cấp. Cấp 1 hiển thị mẫu vật tư, số lượng, tình trạng và ghi chú của nhóm. Cấp 2 hiển thị danh sách vật tư, mã, serial, tình trạng và ghi chú từng vật tư. Nhóm có một vật tư vẫn mở rộng được. Một mẫu có thể xuất hiện ở nhiều nhóm. Mỗi nhóm có ID riêng và giữ thứ tự trên phiếu. Với dữ liệu giống nhau, dòng nhóm dùng cùng cách hiển thị với dòng vật tư. Giá trị hỗn hợp hiện `…`, giá trị hoàn toàn trống hiện `—`.

### Vật tư bên giao

- Bên giao thêm vật tư bằng bộ chọn hiện có, trong phạm vi bên giao hoặc kho và nguồn phiếu nhập khi áp dụng. Vật tư mới được gom theo mẫu ban đầu.
- Thay hành động **Xem mẫu** ở dòng nhóm bằng **Chọn vật tư**. Dialog lọc trên máy chủ theo mẫu, phạm vi, nguồn và điều kiện bàn giao hiện hành. Loại những vật tư đã có trên phiếu. Các vật tư được chọn được thêm đúng vào nhóm đã mở dialog.
- Chọn một số dòng con và dùng **Tách nhóm** để tạo dòng mới cùng mẫu. Khi xóa vật tư cuối, xóa dòng nhóm. Mỗi mã vật tư chỉ được chọn một lần trên phiếu. Giữ thao tác xem chi tiết ở từng vật tư.
- Lưu danh sách và cách chia nhóm cùng phiếu. Khi bên giao đã gửi hoặc tài khoản chỉ có quyền xem, hiển thị bảng theo các quyền chỉnh sửa và trạng thái hiện có.

### Bên nhận hiệu chỉnh

- Khi bắt đầu hiệu chỉnh, khởi tạo nhóm từ bước bên giao. Dùng cùng hình thức bảng, thao tác mở rộng và tách nhóm. Bên nhận đổi tình trạng, ghi chú, chọn đối tượng nhận theo nhóm. Mặc định là bên nhận đứng tên trên phiếu, kể cả khi người thao tác là người đại diện.
- Chia nhóm bằng cách chuyển chính các dòng vật tư đã có. Hai bước phải có đúng cùng tập ID, mỗi ID đúng một lần. Bước bên nhận không có thao tác thêm hoặc xóa vật tư.
- Dùng bộ chọn đối tượng hiện có với các đích có định danh và đủ điều kiện nhận theo luồng bàn giao chuẩn. Danh sách giữ lại mặc định có tên đối tượng bên nhận của phiếu.
- Phiếu cho mượn vẫn cho phép hiệu chỉnh và tách nhóm. Vật tư đang mượn thuộc quyền sở hữu của bên cho mượn nên bước nhận của phiếu này chỉ có đích mặc định.
- Giữ cách xử lý **Không nhận** ở luồng kho. Vật tư không nhận vẫn hiện để đối soát và không được đưa vào phiếu tiếp. Dữ liệu bên giao và kết quả bên nhận được lưu độc lập, kể cả khi hai cách chia nhóm giống nhau.

### Ký và phiếu phát sinh

- Hộp xác nhận hiển thị số lượng vật tư giữ lại, số lượng không nhận nếu có và danh sách đối tượng sẽ có phiếu nháp kèm số lượng.
- Hoàn tất phiếu gốc theo quy trình ký hiện hành. Với các vật tư thực nhận được phân cho đối tượng khác, tạo đúng một phiếu bàn giao tiếp loại bàn giao và trạng thái **Nháp** cho mỗi đối tượng. Bên giao của phiếu tiếp là bên nhận đứng tên trên phiếu gốc. Giữ các nhóm trong cùng một phiếu nháp và chuyển tiếp tình trạng, ghi chú đã hiệu chỉnh.
- Liên kết nguồn phiếu gốc vào các phiếu nháp phát sinh. Trên phiếu gốc hiển thị các liên kết phiếu tiếp theo quyền truy cập hiện có.
- Ví dụ mẫu A gồm năm vật tư. Bên nhận chia hai vật tư giữ lại và ba vật tư cho Đội B. Phiếu gốc vẫn ghi nhận đủ năm vật tư, kèm một phiếu nháp giao ba vật tư cho Đội B. Nếu tách ba vật tư của Đội B thành hai nhóm, Đội B vẫn có một phiếu nháp với hai nhóm.

## Hợp đồng dữ liệu

- Giữ payload danh sách vật tư theo từng mã. Mỗi vật tư khi lưu bên giao có thêm `groupId` (UUID). Chi tiết phiếu trả `senderGroupId`, `receiverGroupId`, định danh mẫu `modelId` khi xác định được, và `onwardRecipientPartyId` theo từng vật tư. Thứ tự vật tư tại lúc lưu hoặc một trường thứ tự chuyên dụng phải phục hồi được thứ tự nhóm và dòng. Phiếu gốc trả `onwardHandovers` gồm ít nhất `id`, `code`, `status`, `recipientPartyId` theo quyền. Phiếu tiếp giữ `originHandoverId`.
- Xác nhận bên nhận dùng RPC `confirm_handover_with_distribution` với `p_id`, `p_expected_version`, `p_note`, `p_item_results`. Mỗi kết quả gồm `materialId`, `groupId`, `condition`, `note`, `outcome` và `onwardRecipientPartyId` nullable. Giá trị null nghĩa là giữ tại bên nhận gốc. Phản hồi trả ID phiếu gốc và các phiếu phát sinh. Luồng chuẩn chỉ chấp nhận `received`. Luồng kho giữ quy tắc nhận hiện hành.
- Backend xác thực cùng tập ID, mỗi nhóm chỉ chứa một mẫu và mỗi nhóm hiệu chỉnh có một đích. Kiểm tra quyền ký, phiên bản, quyền lập phiếu tiếp, bên giao, đối tượng nhận và tính hợp lệ của vật tư bằng quy tắc hiện có. Giữ hành vi phiếu mượn, trả, ký ngoài hệ thống và các chuyển trạng thái ngoài ký nhận.
- Khóa phiếu gốc và các vật tư qua quy trình hiện có. Ký, ghi kết quả và tạo toàn bộ nháp trong một giao dịch PostgreSQL. Mọi lỗi đều rollback. Chống phát sinh trùng theo phiếu gốc và đích. Khi kết quả ký đã commit, lời gọi lặp cùng phiên bản và nội dung của người ký trả kết quả đã lưu. Yêu cầu khác nội dung hoặc phiên bản cũ phải báo lỗi theo quy tắc xung đột hiện có.
- Migration xử lý dữ liệu cũ ở backend, ưu tiên ID mẫu hiện có và bản chụp mẫu khi cần. Phiếu đã hoàn tất trước thay đổi không phát sinh phiếu nháp hồi tố. Các RPC cũ phải bảo toàn dữ liệu nhóm khi chỉnh sửa từ điểm vào hiện có. Giữ nguyên xác thực và chính sách RLS.

## Tiêu chí nghiệm thu

1. Tạo hai nhóm cùng mẫu. Thêm vật tư bằng nút ở nhóm thứ hai, lưu rồi mở lại. Hai nhóm đúng thành viên, thứ tự và số lượng.
2. Tách năm vật tư thành hai nhóm 2/3 ở bước nhận. Không thêm được mã ngoài phiếu, không lặp hoặc làm mất mã. Phiếu kho có thể đánh dấu không nhận theo quy trình hiện hành.
3. Ký phiếu có nhiều nhóm và nhiều đích. Mỗi đích khác nhận đúng một phiếu nháp, đủ nhóm, đúng ghi chú và tình trạng. Vật tư giữ lại và vật tư không nhận không xuất hiện trong phiếu nháp.
4. Hai lượt ký đồng thời hoặc thử lại sau mất kết nối không tạo trùng. Nếu một phiếu tiếp không lập được, phiếu gốc chưa hoàn tất và không có phiếu tiếp được tạo.
5. Người chỉ xem mở được hai bảng theo dữ liệu tương ứng. Phiếu cũ mở được. Kiểm tra luồng phiếu thường, phiếu kho và đường vào từ phiếu nhập.
