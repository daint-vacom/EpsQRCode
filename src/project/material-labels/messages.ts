export const materialLabelMessagesVi: Record<string, string> = {
  'project.materialLabels.page.title': 'Mẫu tem nhãn QR',
  'project.materialLabels.page.description':
    'Quản lý tệp mẫu nhãn P-touch (.lbx) và ánh xạ dữ liệu thiết bị.',
  'project.materialLabels.page.createTitle': 'Thêm mẫu nhãn P-touch (.lbx)',
  'project.materialLabels.page.editTitle': 'Chỉnh sửa mẫu nhãn P-touch',
  'project.materialLabels.editor.previewTitle': 'Xem trước tem nhãn (.lbx)',
  'project.materialLabels.editor.previewNote':
    'Bản xem trước được dựng từ cấu trúc label.xml bên trong tệp .lbx. Khi in qua máy trạm Windows, bộ in b-PAC của Brother sẽ dựng chuẩn 100% bố cục P-touch Editor.',
  'project.materialLabels.editor.lbxSectionTitle':
    'Tệp mẫu P-touch Editor (.lbx)',
  'project.materialLabels.editor.lbxDropTitle':
    'Chọn hoặc kéo thả tệp .lbx từ Brother P-touch Editor',
  'project.materialLabels.editor.lbxDropHint':
    'Hỗ trợ định dạng .lbx (tối đa 10 MB). Hệ thống tự đọc kích thước nhãn và danh sách Object Name.',
  'project.materialLabels.editor.lbxChoose': 'Chọn tệp .lbx',
  'project.materialLabels.editor.lbxReplace': 'Thay tệp .lbx',
  'project.materialLabels.editor.lbxDownload': 'Tải tệp .lbx',
  'project.materialLabels.editor.lbxCreateSample': 'Dùng tệp mẫu 24mm',
  'project.materialLabels.editor.lbxRequired':
    'Vui lòng tải lên tệp .lbx trước khi lưu mẫu nhãn.',
  'project.materialLabels.editor.lbxMissingFile': 'Chưa gắn tệp .lbx',
  'project.materialLabels.editor.mappingSectionTitle': 'Ánh xạ đối tượng',
  'project.materialLabels.editor.mappingSectionDescription':
    'Gán từng Object Name đã đặt trong P-touch Editor với trường dữ liệu thiết bị tương ứng khi in.',
  'project.materialLabels.editor.mappingEmpty':
    'Tải lên tệp .lbx để hệ thống tự đọc danh sách Object Name cần gán dữ liệu.',
  'project.materialLabels.editor.mappingNoObjects':
    'Không tìm thấy đối tượng văn bản hoặc mã QR/mã vạch nào trong tệp .lbx này.',
  'project.materialLabels.editor.objectNameColumn': 'Tên đối tượng',
  'project.materialLabels.editor.objectKindColumn': 'Loại',
  'project.materialLabels.editor.sampleValueColumn': 'Nội dung gốc',
  'project.materialLabels.editor.bindingColumn': 'Trường dữ liệu',
  'project.materialLabels.editor.templateSettings': 'Thông tin mẫu nhãn',
  'project.materialLabels.editor.recommendationSettings': 'Quy tắc gợi ý mẫu',
  'project.materialLabels.editor.tapeWidth': 'Khổ băng',
  'project.materialLabels.editor.previewModeSvg': 'Xem nhanh (Web)',
  'project.materialLabels.editor.previewModeBpac': 'Chuẩn máy in (b-PAC)',
  'project.materialLabels.editor.bpacPreviewUnavailable':
    'Cần bật EPS QRCode Printer Plugin trên Windows và đã lưu mẫu để dựng xem trước chuẩn b-PAC.',
  'project.materialLabels.bindings.static': 'Giữ nguyên (nội dung tĩnh)',
  'project.materialLabels.objectKinds.text': 'Văn bản',
  'project.materialLabels.objectKinds.qrcode': 'Mã QR',
  'project.materialLabels.objectKinds.barcode': 'Mã vạch',
  'project.materialLabels.objectKinds.image': 'Hình ảnh',
  'project.materialLabels.objectKinds.shape': 'Khung / Hình vẽ',
  'project.materialLabels.page.printTitle': 'In nhãn QR thiết bị',
  'project.materialLabels.page.printDescription':
    'Chọn mẫu nhãn .lbx, cấu hình máy in Brother PT-E560BT và in hàng loạt.',
  'project.materialLabels.print.materialCount': 'Số thiết bị: {count}',
  'project.materialLabels.print.selectedMaterials': 'Thiết bị đã chọn',
  'project.materialLabels.print.filteredCount': '{count} kết quả',
  'project.materialLabels.print.paginationInfo': '{from}–{to} / {count}',
  'project.materialLabels.print.labelNote': 'Ghi chú nhãn',
  'project.materialLabels.print.labelNoteBinding': 'Ghi chú nhãn (nhập khi in)',
  'project.materialLabels.print.labelSize': 'Kích thước nhãn',
  'project.materialLabels.print.tapeWidth': 'Khổ băng nhãn',
  'project.materialLabels.print.displayedInformation': 'Thông số',
  'project.materialLabels.print.copies': 'Số bản sao',
  'project.materialLabels.print.copiesPerMaterial': 'Số nhãn in mỗi thiết bị',
  'project.materialLabels.print.totalLabels': 'Tổng số nhãn in',
  'project.materialLabels.print.totalLabelsHelper': 'Tổng: {count} nhãn',
  'project.materialLabels.print.agentSectionTitle':
    'Kết nối máy in (EPS QRCode Printer Plugin)',
  'project.materialLabels.print.agentConnected': 'Đã kết nối',
  'project.materialLabels.print.agentDisconnected': 'Chưa kết nối',
  'project.materialLabels.print.agentChecking': 'Đang kiểm tra kết nối',
  'project.materialLabels.print.agentMockMode': 'Chế độ mô phỏng',
  'project.materialLabels.print.agentMockToggle':
    'Bật chế độ mô phỏng (không cần máy in thật)',
  'project.materialLabels.print.agentOfflineHint':
    'Hãy mở EPS QRCode Printer Plugin trên máy tính Windows gắn máy in Brother PT-E560BT, hoặc tải bộ cài nếu máy chưa cài đặt.',
  'project.materialLabels.print.printer': 'Máy in',
  'project.materialLabels.print.noPrinters':
    'Không tìm thấy máy in nhãn Brother nào đang kết nối.',
  'project.materialLabels.print.bpacMissingWarning':
    'Máy tính chưa cài Brother b-PAC Client (32-bit). Hãy cài b-PAC Client 32-bit từ Brother để in nhãn .lbx.',
  'project.materialLabels.print.installedTape': 'Băng đang lắp: {width} mm',
  'project.materialLabels.print.tapeMismatchTitle': 'Lệch khổ băng nhãn',
  'project.materialLabels.print.tapeMismatchDescription':
    'Mẫu yêu cầu băng {expected} mm nhưng máy in đang lắp băng {actual} mm. Hãy thay đúng cuộn băng trước khi in.',
  'project.materialLabels.print.cutMode': 'Chế độ cắt băng',
  'project.materialLabels.print.cutModeHalfCutChain':
    'Cắt nửa liên tiếp (Half-Cut + Chain Print · Tiết kiệm băng)',
  'project.materialLabels.print.cutModeAutoCut': 'Cắt đứt từng nhãn (Full Cut)',
  'project.materialLabels.print.cutModeChainOnly':
    'In liên tiếp không cắt giữa',
  'project.materialLabels.print.cutAtEnd': 'Cắt rời hoàn toàn ở nhãn cuối',
  'project.materialLabels.print.progressTitle': 'Tiến độ in hàng loạt',
  'project.materialLabels.print.progressSummary':
    'Đã in {printed}/{total} nhãn{failed, plural, =0 {} other { · # lỗi}}',
  'project.materialLabels.print.statusPending': 'Chờ in',
  'project.materialLabels.print.statusPrinting': 'Đang in',
  'project.materialLabels.print.statusPrinted': 'Đã in',
  'project.materialLabels.print.statusFailed': 'Lỗi',
  'project.materialLabels.print.missingLbxWarning':
    'Mẫu nhãn này chưa được tải lên tệp .lbx. Hãy cập nhật tệp .lbx trong trang Quản lý mẫu tem nhãn trước khi in qua máy Brother.',
  'project.materialLabels.select.templatePlaceholder': 'Chọn mẫu nhãn',
  'project.materialLabels.select.searchTemplates': 'Tìm theo tên hoặc mô tả',
  'project.materialLabels.select.emptyTemplates': 'Không có mẫu nhãn phù hợp.',
  'project.materialLabels.select.noDescription': 'Chưa có mô tả',
  'project.materialLabels.select.recommendedBadge': 'Khuyên dùng',
  'project.materialLabels.select.defaultBadge': 'Mặc định',
  'project.materialLabels.actions.create': 'Thêm mẫu nhãn',
  'project.materialLabels.actions.edit': 'Chỉnh sửa mẫu',
  'project.materialLabels.actions.deactivate': 'Tắt mẫu',
  'project.materialLabels.actions.saving': 'Đang lưu',
  'project.materialLabels.actions.save': 'Lưu mẫu',
  'project.materialLabels.actions.cancel': 'Hủy',
  'project.materialLabels.actions.print': 'In nhãn QR',
  'project.materialLabels.actions.printBulk': 'In nhãn đã chọn',
  'project.materialLabels.actions.startPrint': 'In hàng loạt',
  'project.materialLabels.actions.startPrintWithCount':
    'In hàng loạt {count} nhãn',
  'project.materialLabels.actions.printing': 'Đang in',
  'project.materialLabels.actions.retryFailed': 'In lại {count} nhãn lỗi',
  'project.materialLabels.actions.wakeAgent': 'Mở Printer Plugin',
  'project.materialLabels.actions.downloadPlugin':
    'Tải EPS QRCode Printer Plugin',
  'project.materialLabels.actions.downloadPluginShort': 'Tải bộ cài (.exe)',
  'project.materialLabels.actions.refreshAgent': 'Kiểm tra lại',
  'project.materialLabels.actions.chooseMaterials': 'Chọn thiết bị',
  'project.materialLabels.actions.removeMaterialFromPrint':
    'Bỏ thiết bị khỏi danh sách in',
  'project.materialLabels.actions.previousPage': 'Trang trước',
  'project.materialLabels.actions.nextPage': 'Trang sau',
  'project.materialLabels.actions.retry': 'Thử tải lại',
  'project.materialLabels.actions.choosePreviewMaterial':
    'Chọn thiết bị xem trước',
  'project.materialLabels.actions.changePreviewMaterial': 'Đổi thiết bị',
  'project.materialLabels.actions.clearPreviewMaterial': 'Dùng dữ liệu mẫu',
  'project.materialLabels.fields.lbxFile': 'Tệp .lbx',
  'project.materialLabels.fields.name': 'Tên mẫu',
  'project.materialLabels.fields.description': 'Mô tả',
  'project.materialLabels.fields.width': 'Chiều dài nhãn (mm)',
  'project.materialLabels.fields.height': 'Chiều rộng băng (mm)',
  'project.materialLabels.fields.size': 'Kích thước',
  'project.materialLabels.fields.status': 'Trạng thái',
  'project.materialLabels.fields.default': 'Mẫu mặc định',
  'project.materialLabels.fields.recommendedAssetTypes': 'Áp dụng cho loại',
  'project.materialLabels.fields.defaultForAssetType': 'Mặc định cho loại này',
  'project.materialLabels.fields.recommendedGroups':
    'Khuyên dùng cho nhóm thiết bị',
  'project.materialLabels.fields.recommendedGroupsPlaceholder':
    'Chọn nhóm thiết bị khuyên dùng',
  'project.materialLabels.fields.recommendedGroupsEmpty':
    'Không có nhóm thiết bị.',
  'project.materialLabels.fields.defaultGroups': 'Mặc định cho các nhóm',
  'project.materialLabels.fields.defaultGroupsPlaceholder':
    'Chọn nhóm đặt mẫu này làm mặc định',
  'project.materialLabels.fields.template': 'Mẫu nhãn',
  'project.materialLabels.fields.material': 'Thiết bị',
  'project.materialLabels.fields.searchMaterials': 'Tìm thiết bị',
  'project.materialLabels.fields.previewMaterial': 'Thiết bị xem trước',
  'project.materialLabels.states.active': 'Đang sử dụng',
  'project.materialLabels.states.inactive': 'Đã tắt',
  'project.materialLabels.states.default': 'Mặc định',
  'project.materialLabels.states.loading': 'Đang tải mẫu nhãn',
  'project.materialLabels.states.rendering': 'Đang dựng xem trước',
  'project.materialLabels.empty.title': 'Chưa có mẫu tem nhãn',
  'project.materialLabels.empty.description':
    'Tải lên tệp mẫu .lbx đầu tiên từ P-touch Editor để bắt đầu in nhãn QR cho thiết bị.',
  'project.materialLabels.empty.search': 'Không tìm thấy mẫu tem nhãn phù hợp.',
  'project.materialLabels.empty.searchMaterials':
    'Không tìm thấy thiết bị phù hợp.',
  'project.materialLabels.empty.noMaterials':
    'Chưa có thiết bị được chọn để xem trước và in nhãn.',
  'project.materialLabels.errors.loadTitle': 'Không tải được mẫu tem nhãn',
  'project.materialLabels.errors.loadDescription':
    'Kiểm tra kết nối rồi thử tải lại danh sách mẫu.',
  'project.materialLabels.errors.notFound': 'Không tìm thấy mẫu tem nhãn này.',
  'project.materialLabels.errors.permission':
    'Bạn không có quyền quản lý mẫu tem nhãn.',
  'project.materialLabels.errors.noMaterial':
    'Không có thiết bị để in. Hãy quay lại danh sách và chọn thiết bị.',
  'project.materialLabels.errors.noActiveTemplate':
    'Không có mẫu nhãn đang sử dụng. Hãy bật hoặc tạo một mẫu nhãn.',
  'project.materialLabels.errors.save': 'Không lưu được mẫu tem nhãn.',
  'project.materialLabels.errors.nameRequired': 'Vui lòng nhập tên mẫu nhãn.',
  'project.materialLabels.errors.sizeRange':
    'Chiều dài phải từ 10 đến 500 mm, khổ băng từ 3.5 đến 120 mm.',
  'project.materialLabels.errors.lbxParse': 'Không đọc được tệp .lbx đã chọn.',
  'project.materialLabels.materialFields.code': 'Mã thiết bị',
  'project.materialLabels.materialFields.codeLabel': 'Nhãn mã (TSCĐ / CCDC)',
  'project.materialLabels.materialFields.qrCode': 'Mã QR',
  'project.materialLabels.materialFields.name': 'Tên thiết bị',
  'project.materialLabels.materialFields.modelName': 'Tên mẫu thiết bị',
  'project.materialLabels.materialFields.serialNumber': 'Số sê-ri',
  'project.materialLabels.materialFields.ownerName': 'Đơn vị đang giữ',
  'project.materialLabels.materialFields.ownerCode': 'Mã đơn vị',
  'project.materialLabels.materialFields.placedIntoServiceDate':
    'Ngày đưa vào SD',
  'project.materialLabels.materialFields.expiryDate': 'Hạn kiểm định / hết hạn',
  'project.materialLabels.materialFields.manufacturedDate': 'Ngày sản xuất',
  'project.materialLabels.toasts.saved': 'Đã lưu mẫu tem nhãn.',
  'project.materialLabels.toasts.lbxParsed':
    'Đã phân tích tệp {fileName} ({count} trường).',
  'project.materialLabels.toasts.preferenceSaved':
    'Đã ghi nhận lịch sử in mẫu nhãn.',
  'project.materialLabels.toasts.batchCompleted':
    'Đã hoàn thành in {printed}/{total} nhãn.',
  'project.materialLabels.toasts.batchPartialError':
    'Đã in {printed}/{total} nhãn, có {failed} nhãn gặp lỗi.',
  'project.materialLabels.confirm.deactivateTitle': 'Tắt mẫu tem nhãn?',
  'project.materialLabels.confirm.deactivateDescription':
    'Mẫu này sẽ không xuất hiện khi chọn nhãn để in. Có thể bật lại sau.',
  'project.navigation.materialLabelTemplates': 'Mẫu tem nhãn QR',
};

export const materialLabelMessagesEn: Record<string, string> = {
  'project.materialLabels.page.title': 'QR label templates',
  'project.materialLabels.page.description':
    'Manage P-touch (.lbx) label templates and material field mappings.',
  'project.materialLabels.page.createTitle':
    'Add P-touch label template (.lbx)',
  'project.materialLabels.page.editTitle': 'Edit P-touch label template',
  'project.materialLabels.editor.previewTitle': 'Label preview (.lbx)',
  'project.materialLabels.editor.previewNote':
    'Preview is generated from label.xml inside the .lbx package. Printing through the Windows agent uses Brother b-PAC for 100% layout fidelity.',
  'project.materialLabels.editor.lbxSectionTitle': 'P-touch Editor file (.lbx)',
  'project.materialLabels.editor.lbxDropTitle':
    'Choose or drop a .lbx file from Brother P-touch Editor',
  'project.materialLabels.editor.lbxDropHint':
    'Supports .lbx files (up to 10 MB). Dimensions and Object Names are extracted automatically.',
  'project.materialLabels.editor.lbxChoose': 'Choose .lbx file',
  'project.materialLabels.editor.lbxReplace': 'Replace .lbx file',
  'project.materialLabels.editor.lbxDownload': 'Download .lbx',
  'project.materialLabels.editor.lbxCreateSample': 'Use 24mm sample .lbx',
  'project.materialLabels.editor.lbxRequired':
    'Please upload a .lbx file before saving the template.',
  'project.materialLabels.editor.lbxMissingFile': 'No .lbx file attached',
  'project.materialLabels.editor.mappingSectionTitle': 'Object field mapping',
  'project.materialLabels.editor.mappingSectionDescription':
    'Map each Object Name defined in P-touch Editor to the material data field populated at print time.',
  'project.materialLabels.editor.mappingEmpty':
    'Upload a .lbx file to inspect its Object Names and bind material fields.',
  'project.materialLabels.editor.mappingNoObjects':
    'No text, QR code, or barcode objects were found in this .lbx file.',
  'project.materialLabels.editor.objectNameColumn': 'Object name',
  'project.materialLabels.editor.objectKindColumn': 'Type',
  'project.materialLabels.editor.sampleValueColumn': 'Original content',
  'project.materialLabels.editor.bindingColumn': 'Material field',
  'project.materialLabels.editor.templateSettings': 'Template details',
  'project.materialLabels.editor.recommendationSettings':
    'Recommendation rules',
  'project.materialLabels.editor.tapeWidth': 'Tape width',
  'project.materialLabels.editor.previewModeSvg': 'Fast preview (Web)',
  'project.materialLabels.editor.previewModeBpac': 'Exact preview (b-PAC)',
  'project.materialLabels.editor.bpacPreviewUnavailable':
    'Start EPS QRCode Printer Plugin on Windows and save the template to render an exact b-PAC preview.',
  'project.materialLabels.bindings.static': 'Keep static text',
  'project.materialLabels.objectKinds.text': 'Text',
  'project.materialLabels.objectKinds.qrcode': 'QR code',
  'project.materialLabels.objectKinds.barcode': 'Barcode',
  'project.materialLabels.objectKinds.image': 'Image',
  'project.materialLabels.objectKinds.shape': 'Frame / Shape',
  'project.materialLabels.page.printTitle': 'Print material QR labels',
  'project.materialLabels.page.printDescription':
    'Choose a .lbx template, configure Brother PT-E560BT options, and batch print.',
  'project.materialLabels.print.materialCount': 'Materials: {count}',
  'project.materialLabels.print.selectedMaterials': 'Selected materials',
  'project.materialLabels.print.filteredCount': '{count} results',
  'project.materialLabels.print.paginationInfo': '{from}–{to} / {count}',
  'project.materialLabels.print.labelNote': 'Label note',
  'project.materialLabels.print.labelNoteBinding':
    'Label note (enter when printing)',
  'project.materialLabels.print.labelSize': 'Label size',
  'project.materialLabels.print.tapeWidth': 'Tape width',
  'project.materialLabels.print.displayedInformation': 'Specifications',
  'project.materialLabels.print.copies': 'Copies',
  'project.materialLabels.print.copiesPerMaterial': 'Labels per material',
  'project.materialLabels.print.totalLabels': 'Total labels',
  'project.materialLabels.print.totalLabelsHelper': 'Total: {count} labels',
  'project.materialLabels.print.agentSectionTitle':
    'Printer connection (EPS QRCode Printer Plugin)',
  'project.materialLabels.print.agentConnected': 'Connected',
  'project.materialLabels.print.agentDisconnected': 'Disconnected',
  'project.materialLabels.print.agentChecking': 'Checking connection',
  'project.materialLabels.print.agentMockMode': 'Simulation mode',
  'project.materialLabels.print.agentMockToggle':
    'Enable simulation mode (no physical printer needed)',
  'project.materialLabels.print.agentOfflineHint':
    'Launch EPS QRCode Printer Plugin on the Windows PC connected to Brother PT-E560BT, or download the installer if not installed yet.',
  'project.materialLabels.print.printer': 'Printer',
  'project.materialLabels.print.noPrinters':
    'No Brother label printers detected.',
  'project.materialLabels.print.bpacMissingWarning':
    'Brother b-PAC Client (32-bit) is not installed on this PC. Install b-PAC Client 32-bit to print .lbx labels.',
  'project.materialLabels.print.installedTape': 'Installed tape: {width} mm',
  'project.materialLabels.print.tapeMismatchTitle': 'Tape width mismatch',
  'project.materialLabels.print.tapeMismatchDescription':
    'This template requires {expected} mm tape, but the printer currently has {actual} mm tape installed.',
  'project.materialLabels.print.cutMode': 'Cut mode',
  'project.materialLabels.print.cutModeHalfCutChain':
    'Half-Cut + Chain Print (Saves tape)',
  'project.materialLabels.print.cutModeAutoCut': 'Full cut every label',
  'project.materialLabels.print.cutModeChainOnly': 'Continuous without cut',
  'project.materialLabels.print.cutAtEnd': 'Full cut at end of last label',
  'project.materialLabels.print.progressTitle': 'Batch print progress',
  'project.materialLabels.print.progressSummary':
    'Printed {printed}/{total} labels{failed, plural, =0 {} other { · # failed}}',
  'project.materialLabels.print.statusPending': 'Pending',
  'project.materialLabels.print.statusPrinting': 'Printing',
  'project.materialLabels.print.statusPrinted': 'Printed',
  'project.materialLabels.print.statusFailed': 'Failed',
  'project.materialLabels.print.missingLbxWarning':
    'This template has no .lbx file attached yet. Upload a .lbx file in Label Templates before printing.',
  'project.materialLabels.select.templatePlaceholder':
    'Choose a label template',
  'project.materialLabels.select.searchTemplates':
    'Search by name or description',
  'project.materialLabels.select.emptyTemplates':
    'No matching label templates.',
  'project.materialLabels.select.noDescription': 'No description',
  'project.materialLabels.select.recommendedBadge': 'Recommended',
  'project.materialLabels.select.defaultBadge': 'Default',
  'project.materialLabels.actions.create': 'Add template',
  'project.materialLabels.actions.edit': 'Edit template',
  'project.materialLabels.actions.deactivate': 'Deactivate template',
  'project.materialLabels.actions.saving': 'Saving',
  'project.materialLabels.actions.save': 'Save template',
  'project.materialLabels.actions.cancel': 'Cancel',
  'project.materialLabels.actions.print': 'Print QR label',
  'project.materialLabels.actions.printBulk': 'Print selected labels',
  'project.materialLabels.actions.startPrint': 'Batch print',
  'project.materialLabels.actions.startPrintWithCount':
    'Batch print {count} labels',
  'project.materialLabels.actions.printing': 'Printing',
  'project.materialLabels.actions.retryFailed': 'Retry {count} failed',
  'project.materialLabels.actions.wakeAgent': 'Launch Printer Plugin',
  'project.materialLabels.actions.downloadPlugin':
    'Download EPS QRCode Printer Plugin',
  'project.materialLabels.actions.downloadPluginShort': 'Download (.exe)',
  'project.materialLabels.actions.refreshAgent': 'Reconnect',
  'project.materialLabels.actions.chooseMaterials': 'Choose materials',
  'project.materialLabels.actions.removeMaterialFromPrint':
    'Remove material from print list',
  'project.materialLabels.actions.previousPage': 'Previous page',
  'project.materialLabels.actions.nextPage': 'Next page',
  'project.materialLabels.actions.retry': 'Retry',
  'project.materialLabels.actions.choosePreviewMaterial':
    'Choose preview material',
  'project.materialLabels.actions.changePreviewMaterial': 'Change material',
  'project.materialLabels.actions.clearPreviewMaterial': 'Use sample data',
  'project.materialLabels.fields.lbxFile': '.lbx file',
  'project.materialLabels.fields.name': 'Template name',
  'project.materialLabels.fields.description': 'Description',
  'project.materialLabels.fields.width': 'Label length (mm)',
  'project.materialLabels.fields.height': 'Tape width (mm)',
  'project.materialLabels.fields.size': 'Size',
  'project.materialLabels.fields.status': 'Status',
  'project.materialLabels.fields.default': 'Default template',
  'project.materialLabels.fields.recommendedAssetTypes':
    'Applies to asset types',
  'project.materialLabels.fields.defaultForAssetType': 'Default for this type',
  'project.materialLabels.fields.recommendedGroups':
    'Recommended material groups',
  'project.materialLabels.fields.recommendedGroupsPlaceholder':
    'Select recommended material groups',
  'project.materialLabels.fields.recommendedGroupsEmpty':
    'No material groups found.',
  'project.materialLabels.fields.defaultGroups': 'Default for groups',
  'project.materialLabels.fields.defaultGroupsPlaceholder':
    'Select groups using this template by default',
  'project.materialLabels.fields.template': 'Label template',
  'project.materialLabels.fields.material': 'Material',
  'project.materialLabels.fields.searchMaterials': 'Search materials',
  'project.materialLabels.fields.previewMaterial': 'Preview material',
  'project.materialLabels.states.active': 'Active',
  'project.materialLabels.states.inactive': 'Inactive',
  'project.materialLabels.states.default': 'Default',
  'project.materialLabels.states.loading': 'Loading label templates',
  'project.materialLabels.states.rendering': 'Rendering preview',
  'project.materialLabels.empty.title': 'No label templates yet',
  'project.materialLabels.empty.description':
    'Upload your first P-touch Editor .lbx template to start printing QR labels.',
  'project.materialLabels.empty.search': 'No matching label templates.',
  'project.materialLabels.empty.searchMaterials': 'No matching materials.',
  'project.materialLabels.empty.noMaterials':
    'No materials selected to preview and print labels.',
  'project.materialLabels.errors.loadTitle': 'Unable to load label templates',
  'project.materialLabels.errors.loadDescription':
    'Check your connection and try loading templates again.',
  'project.materialLabels.errors.notFound': 'Label template not found.',
  'project.materialLabels.errors.permission':
    'You do not have permission to manage label templates.',
  'project.materialLabels.errors.noMaterial':
    'No materials selected for printing. Return to the list and choose materials.',
  'project.materialLabels.errors.noActiveTemplate':
    'No active label template. Enable or create a template first.',
  'project.materialLabels.errors.save': 'Unable to save the label template.',
  'project.materialLabels.errors.nameRequired': 'Please enter a template name.',
  'project.materialLabels.errors.sizeRange':
    'Length must be between 10 and 500 mm, tape width between 3.5 and 120 mm.',
  'project.materialLabels.errors.lbxParse':
    'Could not parse the selected .lbx file.',
  'project.materialLabels.materialFields.code': 'Material code',
  'project.materialLabels.materialFields.codeLabel':
    'Code label (Fixed asset / Tool)',
  'project.materialLabels.materialFields.qrCode': 'QR code',
  'project.materialLabels.materialFields.name': 'Material name',
  'project.materialLabels.materialFields.modelName': 'Model name',
  'project.materialLabels.materialFields.serialNumber': 'Serial number',
  'project.materialLabels.materialFields.ownerName': 'Current holder',
  'project.materialLabels.materialFields.ownerCode': 'Holder code',
  'project.materialLabels.materialFields.placedIntoServiceDate':
    'In-service date',
  'project.materialLabels.materialFields.expiryDate':
    'Inspection / expiry date',
  'project.materialLabels.materialFields.manufacturedDate': 'Manufactured date',
  'project.materialLabels.toasts.saved': 'Label template saved.',
  'project.materialLabels.toasts.lbxParsed':
    'Parsed {fileName} ({count} fields).',
  'project.materialLabels.toasts.preferenceSaved':
    'Recorded printed label template.',
  'project.materialLabels.toasts.batchCompleted':
    'Completed printing {printed}/{total} labels.',
  'project.materialLabels.toasts.batchPartialError':
    'Printed {printed}/{total} labels with {failed} failed.',
  'project.materialLabels.confirm.deactivateTitle': 'Deactivate template?',
  'project.materialLabels.confirm.deactivateDescription':
    'This template will no longer be offered when printing labels. You can reactivate it later.',
  'project.navigation.materialLabelTemplates': 'QR label templates',
};
