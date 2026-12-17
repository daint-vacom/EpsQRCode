export const dashboardMessagesVi: Record<string, string> = {
  'project.dashboard.title': 'Tổng quan thiết bị',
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
};

export const dashboardMessagesEn: Record<string, string> = {
  'project.dashboard.title': 'Materials overview',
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
};
