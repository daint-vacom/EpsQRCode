export const dashboardMessagesVi: Record<string, string> = {
  'project.dashboard.title': 'Tổng quan',
  'project.dashboard.views.overview': 'Tổng quan thiết bị',
  'project.dashboard.views.handover': 'Bàn giao',
  'project.dashboard.views.accounting': 'Kế toán',
  'project.dashboard.views.inspection': 'Kiểm định',
  'project.dashboard.errors.noViewAccessTitle':
    'Bạn chưa được cấp quyền xem nội dung tổng quan',
  'project.dashboard.errors.noViewAccess':
    'Liên hệ quản trị viên để được cấp quyền phù hợp.',
  'project.dashboard.common.viewAllCount': 'Xem tất cả ({count})',
  'project.dashboard.handover.errors.loadTitle':
    'Không thể tải tổng quan bàn giao',
  'project.dashboard.handover.types.transfer': 'Bàn giao',
  'project.dashboard.handover.types.loan': 'Cho mượn',
  'project.dashboard.handover.types.return': 'Thu hồi',
  'project.dashboard.handover.status.completed': 'Hoàn tất',
  'project.dashboard.handover.status.pending': 'Chờ xác nhận',
  'project.dashboard.handover.status.draft': 'Nháp',
  'project.dashboard.handover.status.rejected': 'Từ chối',
  'project.dashboard.handover.status.cancelled': 'Đã hủy',
  'project.dashboard.handover.kpis.totalInPeriod': 'Tổng phiếu trong kỳ',
  'project.dashboard.handover.kpis.itemsMoved': '{count} thiết bị luân chuyển',
  'project.dashboard.handover.kpis.pending': 'Chờ xác nhận',
  'project.dashboard.handover.kpis.needsMyAction': '{count} cần tôi xử lý',
  'project.dashboard.handover.kpis.overduePlanned': '{count} trễ dự kiến',
  'project.dashboard.handover.kpis.loaned': 'Thiết bị đang mượn',
  'project.dashboard.handover.kpis.overdueLoans': '{count} quá hạn trả',
  'project.dashboard.handover.kpis.noOverdueLoans': 'Không có khoản quá hạn',
  'project.dashboard.handover.kpis.completionRate': 'Tỉ lệ hoàn tất',
  'project.dashboard.handover.kpis.avgHours': 'TB {value} giờ xác nhận',
  'project.dashboard.handover.kpis.avgDays': 'TB {value} ngày xác nhận',
  'project.dashboard.handover.kpis.rejectedCount': '{count} từ chối',
  'project.dashboard.handover.charts.monthlyTrend.title':
    'Xu hướng bàn giao theo tháng',
  'project.dashboard.handover.charts.monthlyTrend.empty':
    'Chưa có phiếu bàn giao nào trong khoảng thời gian này.',
  'project.dashboard.handover.charts.statusBreakdown.title':
    'Cơ cấu trạng thái & nguồn phát sinh',
  'project.dashboard.handover.charts.statusBreakdown.empty':
    'Chưa có dữ liệu trạng thái phiếu trong kỳ.',
  'project.dashboard.handover.charts.statusBreakdown.unit': 'phiếu',
  'project.dashboard.handover.modes.standard': 'Trực tiếp: {count}',
  'project.dashboard.handover.modes.warehouseAllocation':
    'Phân bổ phiếu nhập: {count}',
  'project.dashboard.handover.modes.warehouseRequest': 'Đăng ký kho: {count}',
  'project.dashboard.handover.modes.withOnward': 'Chuyển tiếp: {count}',
  'project.dashboard.handover.charts.partyFlow.title':
    'Top đơn vị / kho luân chuyển nhiều nhất',
  'project.dashboard.handover.charts.partyFlow.empty':
    'Chưa có dữ liệu luân chuyển giữa các đơn vị trong kỳ.',
  'project.dashboard.handover.partyTable.party': 'Đơn vị / Kho',
  'project.dashboard.handover.partyTable.sentItems': 'TB giao đi',
  'project.dashboard.handover.partyTable.receivedItems': 'TB nhận về',
  'project.dashboard.handover.partyTable.pending': 'Chờ ký',
  'project.dashboard.handover.quality.title':
    'Chất lượng tiếp nhận & Đối soát QR',
  'project.dashboard.handover.quality.receptionRate': 'Tỉ lệ tiếp nhận đầy đủ',
  'project.dashboard.handover.quality.receptionDetail':
    '{received} thiết bị đã nhận · {notReceived} không nhận',
  'project.dashboard.handover.quality.conditionRate':
    'Thiết bị đạt tình trạng tốt khi nhận',
  'project.dashboard.handover.quality.conditionDetail':
    '{good} tốt · {damaged} hư hỏng',
  'project.dashboard.handover.quality.degradedAlert':
    '{count} TB hư hỏng phát sinh khi bàn giao',
  'project.dashboard.handover.quality.qrAdoption':
    'Phiếu có đối soát bằng quét QR',
  'project.dashboard.handover.quality.qrDetail':
    '{usingCount}/{totalCount} phiếu · Bên giao QR: {senderPercent} · Bên nhận QR: {receiverPercent}',
  'project.dashboard.handover.urgentPending.title':
    'Phiếu chờ xác nhận lâu nhất',
  'project.dashboard.handover.urgentPending.empty':
    'Không có phiếu bàn giao nào đang chờ xác nhận.',
  'project.dashboard.handover.urgentPending.code': 'Mã phiếu',
  'project.dashboard.handover.urgentPending.parties': 'Bên giao → Bên nhận',
  'project.dashboard.handover.urgentPending.items': 'SL',
  'project.dashboard.handover.urgentPending.waiting': 'Thời gian chờ',
  'project.dashboard.handover.urgentPending.waitingDays': '{days} ngày',
  'project.dashboard.handover.urgentPending.overduePlannedBadge':
    'Trễ ngày dự kiến',
  'project.dashboard.handover.loanAlerts.title':
    'Cho mượn quá hạn & sắp đến hạn trả',
  'project.dashboard.handover.loanAlerts.empty':
    'Không có khoản cho mượn nào đang mở.',
  'project.dashboard.handover.loanAlerts.code': 'Mã phiếu',
  'project.dashboard.handover.loanAlerts.borrower': 'Bên mượn',
  'project.dashboard.handover.loanAlerts.items': 'SL',
  'project.dashboard.handover.loanAlerts.dueDate': 'Hạn trả',
  'project.dashboard.handover.loanAlerts.status': 'Trạng thái',
  'project.dashboard.handover.loanAlerts.overdueDays': 'Quá hạn {days} ngày',
  'project.dashboard.handover.loanAlerts.dueToday': 'Đến hạn hôm nay',
  'project.dashboard.handover.loanAlerts.remainingDays': 'Còn {days} ngày',
  'project.dashboard.accounting.errors.loadTitle':
    'Không thể tải tổng quan kế toán tài sản',
  'project.dashboard.accounting.filters.assetType': 'Loại tài sản',
  'project.dashboard.accounting.filters.allAssetTypes': 'Tất cả loại tài sản',
  'project.dashboard.accounting.filters.capitalSource': 'Nguồn vốn',
  'project.dashboard.accounting.filters.allCapitalSources': 'Tất cả nguồn vốn',
  'project.dashboard.accounting.metricMode.value': 'Giá trị',
  'project.dashboard.accounting.metricMode.count': 'Số lượng',
  'project.dashboard.accounting.kpis.totalOriginalValue':
    'Tổng nguyên giá quản lý',
  'project.dashboard.accounting.kpis.activeCount': '{count} TB hoạt động',
  'project.dashboard.accounting.kpis.missingPrice': '{count} chưa có giá',
  'project.dashboard.accounting.kpis.assetStructure': 'Cơ cấu TSCĐ / CCDC',
  'project.dashboard.accounting.kpis.assetStructureValue':
    '{fixed} TSCĐ · {tool} CCDC',
  'project.dashboard.accounting.kpis.fixedAssetShare':
    'TSCĐ chiếm {percent} giá trị',
  'project.dashboard.accounting.kpis.unassignedCount': '{count} chưa phân loại',
  'project.dashboard.accounting.kpis.receiptsInPeriod': 'Nhập mới trong kỳ',
  'project.dashboard.accounting.kpis.receiptsDetail':
    '{receipts} phiếu · {items} TB · {allocatedPercent} đã phân bổ',
  'project.dashboard.accounting.kpis.riskAssets':
    'Tài sản hư hỏng / Ngưng dùng',
  'project.dashboard.accounting.kpis.riskDetail':
    '{damaged} hư hỏng · {inactive} ngưng sử dụng',
  'project.dashboard.accounting.charts.monthlyReceipts.title':
    'Nhập thiết bị & Giá trị nhập theo tháng',
  'project.dashboard.accounting.charts.monthlyReceipts.empty':
    'Chưa có phiếu nhập nào trong khoảng thời gian này.',
  'project.dashboard.accounting.charts.capitalSources.title':
    'Cơ cấu tài sản theo Nguồn vốn',
  'project.dashboard.accounting.charts.capitalSources.empty':
    'Chưa có dữ liệu phân bổ nguồn vốn.',
  'project.dashboard.accounting.charts.capitalSources.totalValueLabel':
    'tổng nguyên giá',
  'project.dashboard.accounting.charts.capitalSources.totalCountLabel':
    'thiết bị',
  'project.dashboard.accounting.charts.organization.title':
    'Phân bổ tài sản theo Đơn vị & Kho',
  'project.dashboard.accounting.charts.organization.empty':
    'Chưa có thiết bị thuộc phạm vi tài khoản.',
  'project.dashboard.accounting.orgTable.org': 'Đơn vị / Kho',
  'project.dashboard.accounting.orgTable.damaged': 'Hư hỏng',
  'project.dashboard.accounting.orgTable.value': 'Nguyên giá',
  'project.dashboard.accounting.orgTable.qrPercent': '% QR',
  'project.dashboard.accounting.charts.groupAndAge.title':
    'Nhóm thiết bị & Tuổi tài sản',
  'project.dashboard.accounting.charts.groupAndAge.groupsTab': 'Nhóm thiết bị',
  'project.dashboard.accounting.charts.groupAndAge.ageTab': 'Tuổi tài sản',
  'project.dashboard.accounting.charts.groupAndAge.emptyGroups':
    'Chưa có dữ liệu nhóm thiết bị.',
  'project.dashboard.accounting.charts.groupAndAge.emptyAge':
    'Chưa có dữ liệu tuổi tài sản.',
  'project.dashboard.accounting.age.lt1y': '< 1 năm',
  'project.dashboard.accounting.age.1to3y': '1–3 năm',
  'project.dashboard.accounting.age.3to5y': '3–5 năm',
  'project.dashboard.accounting.age.gt5y': '> 5 năm',
  'project.dashboard.accounting.age.missingDate': 'Chưa có ngày',
  'project.dashboard.accounting.stockAndReceipts.title':
    'Tồn kho & Phiếu nhập chờ phân bổ',
  'project.dashboard.accounting.stockAndReceipts.viewReceipts':
    'Xem phiếu nhập',
  'project.dashboard.accounting.stockAndReceipts.emptyReceipts':
    'Không có phiếu nhập nào đang chờ phân bổ.',
  'project.dashboard.accounting.stockAndReceipts.code': 'Mã phiếu',
  'project.dashboard.accounting.stockAndReceipts.warehouse': 'Kho',
  'project.dashboard.accounting.stockAndReceipts.progress': 'Tiến độ phân bổ',
  'project.dashboard.accounting.dataQuality.title':
    'Kiểm kê QR & Độ đầy đủ hồ sơ kế toán',
  'project.dashboard.accounting.dataQuality.viewQrTracking': 'Theo dõi mã QR',
  'project.dashboard.accounting.dataQuality.qrPrinted': 'Đã in tem QR',
  'project.dashboard.accounting.dataQuality.qrScanned': 'Đã quét kiểm kê QR',
  'project.dashboard.accounting.dataQuality.missingAssetType':
    'Chưa phân loại TSCĐ / CCDC',
  'project.dashboard.accounting.dataQuality.missingUnitPrice':
    'Chưa cập nhật đơn giá',
  'project.dashboard.accounting.dataQuality.missingCapitalSource':
    'Chưa gắn nguồn vốn',
  'project.dashboard.accounting.dataQuality.missingPlacedDate':
    'Chưa có ngày đưa vào sử dụng',
  'project.dashboard.accounting.dataQuality.missingLinkedCode':
    'Chưa gắn mã liên kết ERP',
  'project.dashboard.overview.errors.loadTitle':
    'Không thể tải tổng quan thiết bị',
  'project.dashboard.overview.filters.year': 'Năm thống kê',
  'project.dashboard.overview.filters.hint':
    'Chỉ tính thiết bị đang hoạt động · Mốc năm theo ngày đưa vào sử dụng (hoặc ngày tạo)',
  'project.dashboard.overview.kpis.totalCompany': 'Tổng thiết bị Công ty',
  'project.dashboard.overview.kpis.totalCompanyMeta':
    '{eps} EPS · {warehouse} kho · {external} ngoài',
  'project.dashboard.overview.kpis.totalCompanyMetaWithOther':
    '{eps} EPS · {warehouse} kho · {external} ngoài · {other} khác',
  'project.dashboard.overview.kpis.dueInspection': 'Tới hạn kiểm định',
  'project.dashboard.overview.kpis.dueInspectionMeta':
    '{overdue} quá hạn · {dueToday} hôm nay · {upcoming} sắp tới (30 ngày)',
  'project.dashboard.overview.kpis.dueInspectionNote': 'Không gồm thiết bị kho',
  'project.dashboard.overview.kpis.warehouse': 'Thiết bị kho',
  'project.dashboard.overview.kpis.warehouseMeta':
    '{available} sẵn sàng · {loaned} đang mượn · {warehouses} kho',
  'project.dashboard.overview.kpis.damaged': 'Thiết bị hư hỏng',
  'project.dashboard.overview.kpis.damagedMeta':
    '{eps} EPS · {warehouse} kho · {external} ngoài',
  'project.dashboard.overview.charts.growth.title':
    'Tổng thiết bị Công ty theo năm',
  'project.dashboard.overview.charts.growth.byYear': 'Theo năm',
  'project.dashboard.overview.charts.growth.byMonth': 'Theo tháng {year}',
  'project.dashboard.overview.charts.growth.empty':
    'Chưa có dữ liệu thiết bị đang hoạt động.',
  'project.dashboard.overview.charts.growth.emptyMonth':
    'Chưa có dữ liệu theo tháng cho năm {year}.',
  'project.dashboard.overview.charts.growth.eps': 'Đơn vị EPS',
  'project.dashboard.overview.charts.growth.warehouse': 'Thiết bị kho',
  'project.dashboard.overview.charts.growth.external': 'Đơn vị ngoài',
  'project.dashboard.overview.charts.growth.other': 'Khác',
  'project.dashboard.overview.charts.growth.totalTooltip': 'Tổng tích lũy',
  'project.dashboard.overview.charts.growth.newInPeriodTooltip':
    'Tăng mới trong kỳ',
  'project.dashboard.overview.charts.org.title':
    'Thiết bị theo đơn vị đang quản lý',
  'project.dashboard.overview.charts.org.subtitle':
    'Đơn vị EPS đã gộp tổ/nhóm · Kho và đơn vị ngoài tách bar riêng',
  'project.dashboard.overview.charts.org.chartTab': 'Biểu đồ',
  'project.dashboard.overview.charts.org.tableTab': 'Bảng',
  'project.dashboard.overview.charts.org.empty':
    'Chưa có thiết bị nào trong phạm vi hiển thị.',
  'project.dashboard.overview.charts.org.good': 'Tình trạng tốt',
  'project.dashboard.overview.charts.org.damaged': 'Hư hỏng',
  'project.dashboard.overview.orgTable.unit': 'Đơn vị / Nhóm quản lý',
  'project.dashboard.overview.orgTable.total': 'Tổng',
  'project.dashboard.overview.orgTable.good': 'Tốt',
  'project.dashboard.overview.orgTable.loaned': 'Đang mượn',
  'project.dashboard.overview.orgTable.damaged': 'Hư hỏng',
  'project.dashboard.overview.orgTable.dueInspection': 'Tới hạn KĐ',
  'project.dashboard.overview.inspection.title': 'Thiết bị tới hạn kiểm định',
  'project.dashboard.overview.inspection.excludedBadge':
    'Không gồm thiết bị kho',
  'project.dashboard.overview.inspection.viewQueue': 'Xem hàng đợi',
  'project.dashboard.overview.inspection.buckets.due': 'Quá hạn & đến hạn',
  'project.dashboard.overview.inspection.buckets.dueDetail':
    '{overdue} quá hạn · {dueToday} hôm nay',
  'project.dashboard.overview.inspection.buckets.upcoming':
    'Sắp tới hạn (30 ngày)',
  'project.dashboard.overview.inspection.buckets.upcomingDetail':
    'Từ ngày mai đến 30 ngày tới',
  'project.dashboard.overview.inspection.buckets.inProgress': 'Đang kiểm định',
  'project.dashboard.overview.inspection.buckets.inProgressDetail':
    'Phiếu kiểm định đang thực hiện',
  'project.dashboard.overview.inspection.table.material': 'Thiết bị',
  'project.dashboard.overview.inspection.table.owner': 'Đơn vị',
  'project.dashboard.overview.inspection.table.type': 'Loại kiểm định',
  'project.dashboard.overview.inspection.table.dueDate': 'Hạn KĐ',
  'project.dashboard.overview.inspection.table.status': 'Trạng thái',
  'project.dashboard.overview.inspection.status.overdue': 'Quá hạn {days} ngày',
  'project.dashboard.overview.inspection.status.dueToday': 'Đến hạn hôm nay',
  'project.dashboard.overview.inspection.status.inProgress': 'Đang kiểm định',
  'project.dashboard.overview.inspection.status.upcoming': 'Còn {days} ngày',
  'project.dashboard.overview.inspection.empty':
    'Không có thiết bị nào quá hạn, đang kiểm định hoặc sắp tới hạn trong 30 ngày.',
  'project.dashboard.overview.warehouse.title': 'Thiết bị kho',
  'project.dashboard.overview.warehouse.viewAll': 'Mở Thiết bị kho',
  'project.dashboard.overview.warehouse.note':
    'Thông tin và hạn kiểm định của thiết bị kho vẫn được lưu trữ đầy đủ nhưng không đưa vào báo cáo tới hạn kiểm định.',
  'project.dashboard.overview.warehouse.available': 'Sẵn sàng',
  'project.dashboard.overview.warehouse.loaned': 'Đang mượn',
  'project.dashboard.overview.warehouse.damaged': 'Hư hỏng',
  'project.dashboard.overview.warehouse.empty':
    'Hiện chưa có thiết bị nào đang lưu tại kho.',
  'project.dashboard.overview.warehouse.table.warehouse': 'Kho',
  'project.dashboard.overview.warehouse.table.total': 'Tổng',
  'project.dashboard.overview.warehouse.table.available': 'Sẵn sàng',
  'project.dashboard.overview.warehouse.table.damaged': 'Hư hỏng',
  'project.dashboard.overview.damaged.title':
    'Thiết bị hư hỏng theo trạng thái xử lý',
  'project.dashboard.overview.damaged.mockBadge':
    'Dữ liệu mẫu · Chờ chức năng Phiếu sửa chữa',
  'project.dashboard.overview.damaged.mockNote':
    'Bảng theo dõi trạng thái xử lý sửa chữa bên dưới đang là mock UI để thống nhất giao diện. Dữ liệu thật ({count} thiết bị đang đánh dấu hư hỏng) sẽ được liên kết sau khi bổ sung chức năng Phiếu sửa chữa.',
  'project.dashboard.overview.damaged.viewRealList': 'Xem TB hư hỏng thực tế',
  'project.dashboard.overview.damaged.sortLabel': 'Sắp xếp',
  'project.dashboard.overview.damaged.sort.statusPriority':
    'Trạng thái (ưu tiên xử lý)',
  'project.dashboard.overview.damaged.sort.statusAlpha': 'Trạng thái (A → Z)',
  'project.dashboard.overview.damaged.sort.reportedDesc':
    'Ngày báo hỏng mới nhất',
  'project.dashboard.overview.damaged.sort.owner': 'Đơn vị quản lý',
  'project.dashboard.overview.damaged.filter.all': 'Tất cả',
  'project.dashboard.overview.damaged.status.pending_intake': 'Chờ tiếp nhận',
  'project.dashboard.overview.damaged.status.waiting_repair': 'Chờ sửa chữa',
  'project.dashboard.overview.damaged.status.in_repair': 'Đang sửa chữa',
  'project.dashboard.overview.damaged.status.pending_disposal': 'Chờ thanh lý',
  'project.dashboard.overview.damaged.status.completed': 'Đã hoàn tất',
  'project.dashboard.overview.damaged.table.material': 'Thiết bị',
  'project.dashboard.overview.damaged.table.owner': 'Đơn vị quản lý',
  'project.dashboard.overview.damaged.table.issue': 'Mô tả hư hỏng',
  'project.dashboard.overview.damaged.table.reportedDate': 'Ngày báo hỏng',
  'project.dashboard.overview.damaged.table.status': 'Trạng thái xử lý',
  'project.dashboard.overview.damaged.table.slip': 'Phiếu sửa chữa',
  'project.dashboard.overview.damaged.empty':
    'Không có thiết bị mẫu nào ở trạng thái đã chọn.',
};

export const dashboardMessagesEn: Record<string, string> = {
  'project.dashboard.title': 'Overview',
  'project.dashboard.views.overview': 'Equipment overview',
  'project.dashboard.views.handover': 'Handover',
  'project.dashboard.views.accounting': 'Accounting',
  'project.dashboard.views.inspection': 'Inspection',
  'project.dashboard.errors.noViewAccessTitle':
    'You do not have access to overview content',
  'project.dashboard.errors.noViewAccess':
    'Contact an administrator to request access.',
  'project.dashboard.common.viewAllCount': 'View all ({count})',
  'project.dashboard.handover.errors.loadTitle':
    'Unable to load the handover overview',
  'project.dashboard.handover.types.transfer': 'Transfer',
  'project.dashboard.handover.types.loan': 'Loan',
  'project.dashboard.handover.types.return': 'Return',
  'project.dashboard.handover.status.completed': 'Completed',
  'project.dashboard.handover.status.pending': 'Pending confirmation',
  'project.dashboard.handover.status.draft': 'Draft',
  'project.dashboard.handover.status.rejected': 'Rejected',
  'project.dashboard.handover.status.cancelled': 'Cancelled',
  'project.dashboard.handover.kpis.totalInPeriod': 'Total handovers in period',
  'project.dashboard.handover.kpis.itemsMoved': '{count} items moved',
  'project.dashboard.handover.kpis.pending': 'Pending confirmation',
  'project.dashboard.handover.kpis.needsMyAction': '{count} needs my action',
  'project.dashboard.handover.kpis.overduePlanned': '{count} past planned date',
  'project.dashboard.handover.kpis.loaned': 'Materials on loan',
  'project.dashboard.handover.kpis.overdueLoans': '{count} overdue return',
  'project.dashboard.handover.kpis.noOverdueLoans': 'No overdue loans',
  'project.dashboard.handover.kpis.completionRate': 'Completion rate',
  'project.dashboard.handover.kpis.avgHours': 'Avg {value} hrs to confirm',
  'project.dashboard.handover.kpis.avgDays': 'Avg {value} days to confirm',
  'project.dashboard.handover.kpis.rejectedCount': '{count} rejected',
  'project.dashboard.handover.charts.monthlyTrend.title':
    'Monthly handover trend',
  'project.dashboard.handover.charts.monthlyTrend.empty':
    'No handover documents in this date range.',
  'project.dashboard.handover.charts.statusBreakdown.title':
    'Status & source breakdown',
  'project.dashboard.handover.charts.statusBreakdown.empty':
    'No handover status data in this period.',
  'project.dashboard.handover.charts.statusBreakdown.unit': 'slips',
  'project.dashboard.handover.modes.standard': 'Direct: {count}',
  'project.dashboard.handover.modes.warehouseAllocation':
    'Receipt allocation: {count}',
  'project.dashboard.handover.modes.warehouseRequest':
    'Warehouse request: {count}',
  'project.dashboard.handover.modes.withOnward': 'Onward transfers: {count}',
  'project.dashboard.handover.charts.partyFlow.title':
    'Top units & warehouses by transfer volume',
  'project.dashboard.handover.charts.partyFlow.empty':
    'No unit transfer activity in this period.',
  'project.dashboard.handover.partyTable.party': 'Unit / Warehouse',
  'project.dashboard.handover.partyTable.sentItems': 'Sent items',
  'project.dashboard.handover.partyTable.receivedItems': 'Received items',
  'project.dashboard.handover.partyTable.pending': 'Pending',
  'project.dashboard.handover.quality.title':
    'Reception quality & QR verification',
  'project.dashboard.handover.quality.receptionRate': 'Complete reception rate',
  'project.dashboard.handover.quality.receptionDetail':
    '{received} received · {notReceived} not received',
  'project.dashboard.handover.quality.conditionRate':
    'Items in good condition on receipt',
  'project.dashboard.handover.quality.conditionDetail':
    '{good} good · {damaged} damaged',
  'project.dashboard.handover.quality.degradedAlert':
    '{count} items damaged during handover',
  'project.dashboard.handover.quality.qrAdoption':
    'Handovers verified with QR scan',
  'project.dashboard.handover.quality.qrDetail':
    '{usingCount}/{totalCount} slips · Sender QR: {senderPercent} · Receiver QR: {receiverPercent}',
  'project.dashboard.handover.urgentPending.title':
    'Longest pending confirmations',
  'project.dashboard.handover.urgentPending.empty':
    'No handovers are currently awaiting confirmation.',
  'project.dashboard.handover.urgentPending.code': 'Code',
  'project.dashboard.handover.urgentPending.parties': 'Sender → Recipient',
  'project.dashboard.handover.urgentPending.items': 'Qty',
  'project.dashboard.handover.urgentPending.waiting': 'Waiting',
  'project.dashboard.handover.urgentPending.waitingDays': '{days}d',
  'project.dashboard.handover.urgentPending.overduePlannedBadge':
    'Past planned date',
  'project.dashboard.handover.loanAlerts.title':
    'Overdue & upcoming loan returns',
  'project.dashboard.handover.loanAlerts.empty':
    'No active loan handovers found.',
  'project.dashboard.handover.loanAlerts.code': 'Code',
  'project.dashboard.handover.loanAlerts.borrower': 'Borrower',
  'project.dashboard.handover.loanAlerts.items': 'Qty',
  'project.dashboard.handover.loanAlerts.dueDate': 'Due date',
  'project.dashboard.handover.loanAlerts.status': 'Status',
  'project.dashboard.handover.loanAlerts.overdueDays': 'Overdue {days}d',
  'project.dashboard.handover.loanAlerts.dueToday': 'Due today',
  'project.dashboard.handover.loanAlerts.remainingDays': '{days}d left',
  'project.dashboard.accounting.errors.loadTitle':
    'Unable to load the accounting overview',
  'project.dashboard.accounting.filters.assetType': 'Asset type',
  'project.dashboard.accounting.filters.allAssetTypes': 'All asset types',
  'project.dashboard.accounting.filters.capitalSource': 'Capital source',
  'project.dashboard.accounting.filters.allCapitalSources':
    'All capital sources',
  'project.dashboard.accounting.metricMode.value': 'Value',
  'project.dashboard.accounting.metricMode.count': 'Count',
  'project.dashboard.accounting.kpis.totalOriginalValue':
    'Total managed asset value',
  'project.dashboard.accounting.kpis.activeCount': '{count} active materials',
  'project.dashboard.accounting.kpis.missingPrice': '{count} missing price',
  'project.dashboard.accounting.kpis.assetStructure': 'Fixed asset / Tool mix',
  'project.dashboard.accounting.kpis.assetStructureValue':
    '{fixed} FA · {tool} Tools',
  'project.dashboard.accounting.kpis.fixedAssetShare':
    'Fixed assets account for {percent} of value',
  'project.dashboard.accounting.kpis.unassignedCount': '{count} unassigned',
  'project.dashboard.accounting.kpis.receiptsInPeriod': 'Receipts in period',
  'project.dashboard.accounting.kpis.receiptsDetail':
    '{receipts} slips · {items} items · {allocatedPercent} allocated',
  'project.dashboard.accounting.kpis.riskAssets': 'Damaged / Inactive assets',
  'project.dashboard.accounting.kpis.riskDetail':
    '{damaged} damaged · {inactive} inactive',
  'project.dashboard.accounting.charts.monthlyReceipts.title':
    'Monthly material receipts & value',
  'project.dashboard.accounting.charts.monthlyReceipts.empty':
    'No receipts recorded in this period.',
  'project.dashboard.accounting.charts.capitalSources.title':
    'Assets by capital source',
  'project.dashboard.accounting.charts.capitalSources.empty':
    'No capital source breakdown available.',
  'project.dashboard.accounting.charts.capitalSources.totalValueLabel':
    'total value',
  'project.dashboard.accounting.charts.capitalSources.totalCountLabel':
    'materials',
  'project.dashboard.accounting.charts.organization.title':
    'Assets by unit & warehouse',
  'project.dashboard.accounting.charts.organization.empty':
    'No materials in this account scope.',
  'project.dashboard.accounting.orgTable.org': 'Unit / Warehouse',
  'project.dashboard.accounting.orgTable.damaged': 'Damaged',
  'project.dashboard.accounting.orgTable.value': 'Original value',
  'project.dashboard.accounting.orgTable.qrPercent': '% QR',
  'project.dashboard.accounting.charts.groupAndAge.title':
    'Material groups & asset age',
  'project.dashboard.accounting.charts.groupAndAge.groupsTab':
    'Material groups',
  'project.dashboard.accounting.charts.groupAndAge.ageTab': 'Asset age',
  'project.dashboard.accounting.charts.groupAndAge.emptyGroups':
    'No material group data available.',
  'project.dashboard.accounting.charts.groupAndAge.emptyAge':
    'No asset age data available.',
  'project.dashboard.accounting.age.lt1y': '< 1 year',
  'project.dashboard.accounting.age.1to3y': '1–3 years',
  'project.dashboard.accounting.age.3to5y': '3–5 years',
  'project.dashboard.accounting.age.gt5y': '> 5 years',
  'project.dashboard.accounting.age.missingDate': 'No date',
  'project.dashboard.accounting.stockAndReceipts.title':
    'Warehouse stock & pending allocation receipts',
  'project.dashboard.accounting.stockAndReceipts.viewReceipts': 'View receipts',
  'project.dashboard.accounting.stockAndReceipts.emptyReceipts':
    'No receipts are pending allocation.',
  'project.dashboard.accounting.stockAndReceipts.code': 'Code',
  'project.dashboard.accounting.stockAndReceipts.warehouse': 'Warehouse',
  'project.dashboard.accounting.stockAndReceipts.progress':
    'Allocation progress',
  'project.dashboard.accounting.dataQuality.title':
    'QR inventory & accounting completeness',
  'project.dashboard.accounting.dataQuality.viewQrTracking': 'QR tracking',
  'project.dashboard.accounting.dataQuality.qrPrinted': 'QR labels printed',
  'project.dashboard.accounting.dataQuality.qrScanned': 'QR scanned',
  'project.dashboard.accounting.dataQuality.missingAssetType':
    'Missing asset type (FA / Tool)',
  'project.dashboard.accounting.dataQuality.missingUnitPrice':
    'Missing unit price',
  'project.dashboard.accounting.dataQuality.missingCapitalSource':
    'Missing capital source',
  'project.dashboard.accounting.dataQuality.missingPlacedDate':
    'Missing placed-into-service date',
  'project.dashboard.accounting.dataQuality.missingLinkedCode':
    'Missing ERP linked code',
  'project.dashboard.overview.errors.loadTitle':
    'Unable to load the equipment overview',
  'project.dashboard.overview.filters.year': 'Year',
  'project.dashboard.overview.filters.hint':
    'Active equipment only · Grouped by placed-into-service date (or created date)',
  'project.dashboard.overview.kpis.totalCompany': 'Total company equipment',
  'project.dashboard.overview.kpis.totalCompanyMeta':
    '{eps} EPS · {warehouse} warehouse · {external} external',
  'project.dashboard.overview.kpis.totalCompanyMetaWithOther':
    '{eps} EPS · {warehouse} warehouse · {external} external · {other} other',
  'project.dashboard.overview.kpis.dueInspection': 'Due for inspection',
  'project.dashboard.overview.kpis.dueInspectionMeta':
    '{overdue} overdue · {dueToday} today · {upcoming} upcoming (30d)',
  'project.dashboard.overview.kpis.dueInspectionNote': 'Excludes warehouse',
  'project.dashboard.overview.kpis.warehouse': 'Warehouse equipment',
  'project.dashboard.overview.kpis.warehouseMeta':
    '{available} available · {loaned} loaned · {warehouses} warehouses',
  'project.dashboard.overview.kpis.damaged': 'Damaged equipment',
  'project.dashboard.overview.kpis.damagedMeta':
    '{eps} EPS · {warehouse} warehouse · {external} external',
  'project.dashboard.overview.charts.growth.title': 'Company equipment by year',
  'project.dashboard.overview.charts.growth.byYear': 'By year',
  'project.dashboard.overview.charts.growth.byMonth': 'Monthly {year}',
  'project.dashboard.overview.charts.growth.empty':
    'No active equipment data available.',
  'project.dashboard.overview.charts.growth.emptyMonth':
    'No monthly data available for {year}.',
  'project.dashboard.overview.charts.growth.eps': 'EPS units',
  'project.dashboard.overview.charts.growth.warehouse': 'Warehouse',
  'project.dashboard.overview.charts.growth.external': 'External units',
  'project.dashboard.overview.charts.growth.other': 'Other',
  'project.dashboard.overview.charts.growth.totalTooltip': 'Cumulative total',
  'project.dashboard.overview.charts.growth.newInPeriodTooltip':
    'Added in period',
  'project.dashboard.overview.charts.org.title': 'Equipment by managing unit',
  'project.dashboard.overview.charts.org.subtitle':
    'EPS teams rolled up to units · Warehouse and external shown as separate bars',
  'project.dashboard.overview.charts.org.chartTab': 'Chart',
  'project.dashboard.overview.charts.org.tableTab': 'Table',
  'project.dashboard.overview.charts.org.empty':
    'No equipment found in the current scope.',
  'project.dashboard.overview.charts.org.good': 'Good condition',
  'project.dashboard.overview.charts.org.damaged': 'Damaged',
  'project.dashboard.overview.orgTable.unit': 'Unit / Group',
  'project.dashboard.overview.orgTable.total': 'Total',
  'project.dashboard.overview.orgTable.good': 'Good',
  'project.dashboard.overview.orgTable.loaned': 'Loaned',
  'project.dashboard.overview.orgTable.damaged': 'Damaged',
  'project.dashboard.overview.orgTable.dueInspection': 'Due insp.',
  'project.dashboard.overview.inspection.title': 'Equipment due for inspection',
  'project.dashboard.overview.inspection.excludedBadge': 'Excludes warehouse',
  'project.dashboard.overview.inspection.viewQueue': 'View queue',
  'project.dashboard.overview.inspection.buckets.due': 'Overdue & due today',
  'project.dashboard.overview.inspection.buckets.dueDetail':
    '{overdue} overdue · {dueToday} today',
  'project.dashboard.overview.inspection.buckets.upcoming':
    'Upcoming (30 days)',
  'project.dashboard.overview.inspection.buckets.upcomingDetail':
    'Tomorrow through next 30 days',
  'project.dashboard.overview.inspection.buckets.inProgress': 'In progress',
  'project.dashboard.overview.inspection.buckets.inProgressDetail':
    'Active inspection drafts',
  'project.dashboard.overview.inspection.table.material': 'Equipment',
  'project.dashboard.overview.inspection.table.owner': 'Unit',
  'project.dashboard.overview.inspection.table.type': 'Inspection type',
  'project.dashboard.overview.inspection.table.dueDate': 'Due date',
  'project.dashboard.overview.inspection.table.status': 'Status',
  'project.dashboard.overview.inspection.status.overdue': 'Overdue {days}d',
  'project.dashboard.overview.inspection.status.dueToday': 'Due today',
  'project.dashboard.overview.inspection.status.inProgress': 'In progress',
  'project.dashboard.overview.inspection.status.upcoming': 'In {days}d',
  'project.dashboard.overview.inspection.empty':
    'No equipment is overdue, in progress, or due within 30 days.',
  'project.dashboard.overview.warehouse.title': 'Warehouse equipment',
  'project.dashboard.overview.warehouse.viewAll': 'Open warehouse stock',
  'project.dashboard.overview.warehouse.note':
    'Warehouse equipment retains its inspection metadata and due dates but is excluded from inspection-due reports.',
  'project.dashboard.overview.warehouse.available': 'Available',
  'project.dashboard.overview.warehouse.loaned': 'Loaned',
  'project.dashboard.overview.warehouse.damaged': 'Damaged',
  'project.dashboard.overview.warehouse.empty':
    'No equipment is currently stored in warehouses.',
  'project.dashboard.overview.warehouse.table.warehouse': 'Warehouse',
  'project.dashboard.overview.warehouse.table.total': 'Total',
  'project.dashboard.overview.warehouse.table.available': 'Available',
  'project.dashboard.overview.warehouse.table.damaged': 'Damaged',
  'project.dashboard.overview.damaged.title':
    'Damaged equipment by repair status',
  'project.dashboard.overview.damaged.mockBadge':
    'Mock data · Pending Repair Slip feature',
  'project.dashboard.overview.damaged.mockNote':
    'The repair workflow list below is mock UI for layout review. Real records ({count} currently marked damaged) will connect once the Repair Slip feature is added.',
  'project.dashboard.overview.damaged.viewRealList': 'View real damaged list',
  'project.dashboard.overview.damaged.sortLabel': 'Sort by',
  'project.dashboard.overview.damaged.sort.statusPriority': 'Status (priority)',
  'project.dashboard.overview.damaged.sort.statusAlpha': 'Status (A → Z)',
  'project.dashboard.overview.damaged.sort.reportedDesc':
    'Newest reported date',
  'project.dashboard.overview.damaged.sort.owner': 'Managing unit',
  'project.dashboard.overview.damaged.filter.all': 'All',
  'project.dashboard.overview.damaged.status.pending_intake': 'Pending intake',
  'project.dashboard.overview.damaged.status.waiting_repair': 'Waiting repair',
  'project.dashboard.overview.damaged.status.in_repair': 'In repair',
  'project.dashboard.overview.damaged.status.pending_disposal':
    'Pending disposal',
  'project.dashboard.overview.damaged.status.completed': 'Completed',
  'project.dashboard.overview.damaged.table.material': 'Equipment',
  'project.dashboard.overview.damaged.table.owner': 'Managing unit',
  'project.dashboard.overview.damaged.table.issue': 'Issue description',
  'project.dashboard.overview.damaged.table.reportedDate': 'Reported date',
  'project.dashboard.overview.damaged.table.status': 'Repair status',
  'project.dashboard.overview.damaged.table.slip': 'Repair slip',
  'project.dashboard.overview.damaged.empty':
    'No sample records match the selected status.',
};
