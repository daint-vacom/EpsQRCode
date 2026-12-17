export const reportMessagesVi: Record<string, string> = {
  'reports.page.title': 'Báo cáo',
  'reports.safetyInspection.title': 'Thống kê kiểm định thiết bị an toàn',
  'reports.safetyInspection.menu.description':
    'Thống kê thiết bị cần kiểm định hoặc đã kiểm định trong kỳ theo nhóm, mẫu thiết bị và đơn vị EPS.',
  'reports.safetyInspection.back': 'Quay lại báo cáo',
  'reports.safetyInspection.viewDetails': 'Xem báo cáo chi tiết',
  'reports.safetyInspection.export': 'Xuất Excel tổng hợp',
  'reports.safetyInspection.exporting': 'Đang xuất',
  'reports.safetyInspection.exportSuccess': 'Đã xuất báo cáo kiểm định.',
  'reports.safetyInspection.errors.exportMismatch':
    'Dữ liệu chi tiết không khớp với số liệu thống kê. Vui lòng tải lại báo cáo rồi thử lại.',
  'reports.safetyInspection.errors.templateInvalid':
    'Biểu mẫu Excel không có đủ cấu trúc để xuất báo cáo mà vẫn giữ nguyên mẫu. Vui lòng kiểm tra sheet thống kê và các sheet thiết bị.',
  'reports.safetyInspection.errors.templateGroupNotFound':
    'Biểu mẫu Excel chưa có sheet được ánh xạ cho một nhóm thiết bị trong báo cáo.',
  'reports.safetyInspection.filters.group': 'Nhóm thiết bị',
  'reports.safetyInspection.filters.expand': 'Mở rộng bộ lọc',
  'reports.safetyInspection.filters.collapse': 'Thu gọn bộ lọc',
  'reports.safetyInspection.filters.advanced': 'Nâng cao',
  'reports.safetyInspection.filters.allGroups': 'Tất cả nhóm thiết bị',
  'reports.safetyInspection.filters.selectGroup': 'Chọn nhóm thiết bị',
  'reports.safetyInspection.filters.model': 'Mẫu thiết bị',
  'reports.safetyInspection.filters.chooseModel': 'Chọn',
  'reports.safetyInspection.filters.clearModel': 'Bỏ lọc mẫu thiết bị',
  'reports.safetyInspection.filters.allModels': 'Tất cả mẫu trong nhóm',
  'reports.safetyInspection.filters.selectGroupFirst':
    'Chọn nhóm thiết bị trước',
  'reports.safetyInspection.filters.startDate': 'Từ ngày',
  'reports.safetyInspection.filters.endDate': 'Đến ngày',
  'reports.safetyInspection.filters.period': 'Khoảng thời gian',
  'reports.safetyInspection.filters.quickSelect': 'Chọn nhanh',
  'reports.safetyInspection.filters.periodMonth': 'Tháng {month}',
  'reports.safetyInspection.filters.periodQuarter': 'Quý {quarter}',
  'reports.safetyInspection.filters.periodCurrentYear': 'Cả năm',
  'reports.safetyInspection.filters.previousYearButton': 'Năm trước',
  'reports.safetyInspection.filters.nextYearButton': 'Năm sau',
  'reports.safetyInspection.filters.invalidRange':
    'Vui lòng chọn khoảng thời gian hợp lệ.',
  'reports.safetyInspection.table.group': 'Nhóm thiết bị',
  'reports.safetyInspection.table.model': 'Mẫu thiết bị',
  'reports.safetyInspection.table.quantity': 'Tổng trong kỳ',
  'reports.safetyInspection.table.completed': 'Đã kiểm định',
  'reports.safetyInspection.table.due': 'Cần kiểm định',
  'reports.safetyInspection.table.total': 'Tổng số',
  'reports.safetyInspection.table.empty':
    'Không có thiết bị đến hạn hoặc được kiểm định trong khoảng thời gian này.',
  'reports.safetyInspection.cards.groupCode': 'Mã nhóm',
  'reports.safetyInspection.cards.organizationCountsTitle':
    'Thiết bị trong kỳ theo đơn vị',
  'reports.safetyInspection.cards.teamCountsTitle':
    'Thiết bị trong kỳ theo tổ/nhóm',
  'reports.safetyInspection.cards.unassignedTeam': 'Chưa phân tổ/nhóm',
  'reports.safetyInspection.cards.detailView': 'Chi tiết',
  'reports.safetyInspection.cards.viewSelector': 'Cách hiển thị thống kê',
  'reports.safetyInspection.cards.externalOrganizations': 'Các đơn vị ngoài',
  'reports.safetyInspection.cards.totalMaterialsInPeriod':
    'Tổng thiết bị trong kỳ',
  'reports.safetyInspection.details.unit': 'Đơn vị',
  'reports.safetyInspection.details.team': 'Tổ/nhóm',
  'reports.safetyInspection.details.materialCount': 'SL thiết bị kiểm định',
  'reports.safetyInspection.details.inspectedPercent': '% đã kiểm định',
  'reports.safetyInspection.details.nearestDueDate':
    'Hạn gần nhất cần kiểm định',
  'reports.safetyInspection.cards.inspectedPercent': 'Đã kiểm định: {percent}%',
  'reports.safetyInspection.chart.statusCountLabel': 'Thiết bị',
  'reports.safetyInspection.chart.statusTotalLabel': 'Thiết bị trong kỳ',
  'reports.safetyInspection.chart.view': 'Biểu đồ',
  'reports.safetyInspection.chart.completed': 'Đã kiểm định',
  'reports.safetyInspection.chart.inProgress': 'Đang kiểm định',
  'reports.safetyInspection.chart.notInspected': 'Chưa kiểm định',
  'reports.safetyInspection.summary.total': 'Tổng số thiết bị kiểm định',
  'reports.safetyInspection.summary.completed': 'Đã kiểm định',
  'reports.safetyInspection.summary.inProgress': 'Đang kiểm định',
  'reports.safetyInspection.summary.notInspected': 'Chưa kiểm định',
  'reports.safetyInspection.results.total':
    'Tổng thiết bị trong kỳ (không trùng)',
  'reports.safetyInspection.results.completed': 'Đã kiểm định trong kỳ',
  'reports.safetyInspection.results.due': 'Cần kiểm định trong kỳ',
  'reports.safetyInspection.results.emptyTitle': 'Chưa có số liệu kiểm định',
  'reports.safetyInspection.results.emptyDescription':
    'Không có thiết bị đến hạn hoặc có phiếu kiểm định hoàn thành trong khoảng thời gian đã chọn.',
  'reports.safetyInspection.results.selectGroupTitle':
    'Chưa chọn nhóm thiết bị',
  'reports.safetyInspection.results.selectGroupDescription':
    'Chọn nhóm thiết bị để xem thống kê kiểm định.',
  'reports.safetyInspection.errors.loadTitle':
    'Không tải được báo cáo kiểm định an toàn',
  'reports.safetyInspection.errors.groupsTitle':
    'Không tải được danh sách nhóm thiết bị',
  'reports.safetyInspection.errors.modelsTitle':
    'Không tải được danh sách mẫu thiết bị',
  'reports.safetyInspection.dashboard.typesApplied':
    '{count} loại kiểm định áp dụng',
  'reports.safetyInspection.dashboard.passedFailed':
    'Đạt {passed} · Không đạt {failed}',
  'reports.safetyInspection.dashboard.overdueUpcoming':
    'Quá hạn {overdue} · Sắp hạn {upcoming}',
  'reports.safetyInspection.dashboard.monthlyPlanTitle':
    'Kế hoạch & tiến độ kiểm định theo tháng ({year})',
  'reports.safetyInspection.dashboard.monthlyPlanEmpty':
    'Chưa có dữ liệu kế hoạch kiểm định trong năm này.',
  'reports.safetyInspection.dashboard.resultUrgencyTitle':
    'Kết quả & Mức độ khẩn cấp',
  'reports.safetyInspection.dashboard.resultUrgencyEmpty':
    'Chưa có số liệu kiểm định trong kỳ.',
  'reports.safetyInspection.dashboard.statusPassed': 'Đạt',
  'reports.safetyInspection.dashboard.statusFailed': 'Không đạt',
  'reports.safetyInspection.dashboard.statusInProgress': 'Đang kiểm định',
  'reports.safetyInspection.dashboard.statusOverdue': 'Quá hạn',
  'reports.safetyInspection.dashboard.statusUpcoming': 'Sắp đến hạn',
  'reports.safetyInspection.dashboard.backToAllUnits': 'Tất cả đơn vị',
  'reports.safetyInspection.dashboard.typeAndGroupTitle':
    'Tiến độ theo Loại kiểm định & Nhóm thiết bị',
  'reports.safetyInspection.dashboard.typesTab': 'Loại kiểm định',
  'reports.safetyInspection.dashboard.groupsTab': 'Nhóm thiết bị',
  'reports.safetyInspection.dashboard.typesEmpty':
    'Chưa có loại kiểm định phát sinh trong kỳ.',
  'reports.safetyInspection.dashboard.groupsEmpty':
    'Chưa có nhóm thiết bị phát sinh trong kỳ.',
  'reports.safetyInspection.dashboard.modelCount': '{count} mẫu',
  'reports.safetyInspection.dashboard.overdueBadge': '{count} quá hạn',
  'reports.safetyInspection.dashboard.failedBadge': '{count} không đạt',
  'reports.safetyInspection.dashboard.urgentTitle':
    'Cảnh báo quá hạn & Sắp đến hạn',
  'reports.safetyInspection.dashboard.urgentEmpty':
    'Không có thiết bị nào quá hạn hoặc sắp đến hạn trong 30 ngày tới.',
  'reports.safetyInspection.dashboard.goToQueue': 'Tới hàng chờ kiểm định',
  'reports.safetyInspection.dashboard.colMaterial': 'Thiết bị',
  'reports.safetyInspection.dashboard.colType': 'Loại KĐ',
  'reports.safetyInspection.dashboard.colUnit': 'Đơn vị',
  'reports.safetyInspection.dashboard.colDueDate': 'Hạn KĐ',
  'reports.safetyInspection.dashboard.colStatus': 'Trạng thái',
  'reports.safetyInspection.dashboard.overdueDays': 'Quá hạn {days} ngày',
  'reports.safetyInspection.dashboard.dueToday': 'Đến hạn hôm nay',
  'reports.safetyInspection.dashboard.remainingDays': 'Còn {days} ngày',
};

export const reportMessagesEn: Record<string, string> = {
  'reports.page.title': 'Reports',
  'reports.safetyInspection.title': 'Safety inspection equipment statistics',
  'reports.safetyInspection.menu.description':
    'View material due or inspected during a period by group, model, and EPS unit.',
  'reports.safetyInspection.back': 'Back to reports',
  'reports.safetyInspection.viewDetails': 'View detailed report',
  'reports.safetyInspection.export': 'Export summary Excel',
  'reports.safetyInspection.exporting': 'Exporting',
  'reports.safetyInspection.exportSuccess':
    'Safety inspection report exported.',
  'reports.safetyInspection.errors.exportMismatch':
    'The detail rows do not match the report totals. Reload the report and try again.',
  'reports.safetyInspection.errors.templateInvalid':
    'The Excel template is missing required report structure. Check the summary and material worksheets.',
  'reports.safetyInspection.errors.templateGroupNotFound':
    'The Excel template does not map a worksheet to one of the material groups in this report.',
  'reports.safetyInspection.filters.group': 'Material group',
  'reports.safetyInspection.filters.expand': 'Expand filters',
  'reports.safetyInspection.filters.collapse': 'Collapse filters',
  'reports.safetyInspection.filters.advanced': 'Advanced',
  'reports.safetyInspection.filters.allGroups': 'All material groups',
  'reports.safetyInspection.filters.selectGroup': 'Choose a material group',
  'reports.safetyInspection.filters.model': 'Material model',
  'reports.safetyInspection.filters.chooseModel': 'Choose',
  'reports.safetyInspection.filters.clearModel': 'Clear material model filter',
  'reports.safetyInspection.filters.allModels': 'All models in group',
  'reports.safetyInspection.filters.selectGroupFirst':
    'Choose a material group first',
  'reports.safetyInspection.filters.startDate': 'From date',
  'reports.safetyInspection.filters.endDate': 'To date',
  'reports.safetyInspection.filters.period': 'Date range',
  'reports.safetyInspection.filters.quickSelect': 'Quick select',
  'reports.safetyInspection.filters.periodMonth': 'Month {month}',
  'reports.safetyInspection.filters.periodQuarter': 'Quarter {quarter}',
  'reports.safetyInspection.filters.periodCurrentYear': 'Full year',
  'reports.safetyInspection.filters.previousYearButton': 'Previous year',
  'reports.safetyInspection.filters.nextYearButton': 'Next year',
  'reports.safetyInspection.filters.invalidRange': 'Choose a valid date range.',
  'reports.safetyInspection.table.group': 'Material group',
  'reports.safetyInspection.table.model': 'Material model',
  'reports.safetyInspection.table.quantity': 'Total in period',
  'reports.safetyInspection.table.completed': 'Inspected',
  'reports.safetyInspection.table.due': 'Due for inspection',
  'reports.safetyInspection.table.total': 'Total',
  'reports.safetyInspection.table.empty':
    'No materials were due or inspected during this date range.',
  'reports.safetyInspection.cards.groupCode': 'Group code',
  'reports.safetyInspection.cards.organizationCountsTitle':
    'Materials in period by organization',
  'reports.safetyInspection.cards.teamCountsTitle':
    'Materials in period by team',
  'reports.safetyInspection.cards.unassignedTeam': 'Unassigned team',
  'reports.safetyInspection.cards.detailView': 'Details',
  'reports.safetyInspection.cards.viewSelector': 'Statistics view',
  'reports.safetyInspection.cards.externalOrganizations':
    'External organizations',
  'reports.safetyInspection.cards.totalMaterialsInPeriod':
    'Total materials in period',
  'reports.safetyInspection.details.unit': 'Organization',
  'reports.safetyInspection.details.team': 'Team',
  'reports.safetyInspection.details.materialCount': 'Inspected equipment qty',
  'reports.safetyInspection.details.inspectedPercent': 'Inspected %',
  'reports.safetyInspection.details.nearestDueDate':
    'Nearest inspection due date',
  'reports.safetyInspection.cards.inspectedPercent': 'Inspected: {percent}%',
  'reports.safetyInspection.chart.statusCountLabel': 'Materials',
  'reports.safetyInspection.chart.statusTotalLabel': 'Materials in period',
  'reports.safetyInspection.chart.view': 'Chart',
  'reports.safetyInspection.chart.completed': 'Inspected',
  'reports.safetyInspection.chart.inProgress': 'In progress',
  'reports.safetyInspection.chart.notInspected': 'Not inspected',
  'reports.safetyInspection.summary.total': 'Total inspected equipment',
  'reports.safetyInspection.summary.completed': 'Inspected',
  'reports.safetyInspection.summary.inProgress': 'In progress',
  'reports.safetyInspection.summary.notInspected': 'Not inspected',
  'reports.safetyInspection.results.total': 'Unique materials in period',
  'reports.safetyInspection.results.completed': 'Inspected in period',
  'reports.safetyInspection.results.due': 'Due for inspection in period',
  'reports.safetyInspection.results.emptyTitle': 'No inspection data',
  'reports.safetyInspection.results.emptyDescription':
    'No materials were due or had a completed inspection during the selected date range.',
  'reports.safetyInspection.results.selectGroupTitle':
    'No material group selected',
  'reports.safetyInspection.results.selectGroupDescription':
    'Choose a material group to view inspection statistics.',
  'reports.safetyInspection.errors.loadTitle':
    'Could not load the safety inspection report',
  'reports.safetyInspection.errors.groupsTitle':
    'Could not load material groups',
  'reports.safetyInspection.errors.modelsTitle':
    'Could not load material models',
  'reports.safetyInspection.dashboard.typesApplied':
    '{count} inspection types active',
  'reports.safetyInspection.dashboard.passedFailed':
    'Passed {passed} · Failed {failed}',
  'reports.safetyInspection.dashboard.overdueUpcoming':
    'Overdue {overdue} · Upcoming {upcoming}',
  'reports.safetyInspection.dashboard.monthlyPlanTitle':
    'Monthly inspection plan & progress ({year})',
  'reports.safetyInspection.dashboard.monthlyPlanEmpty':
    'No inspection plan data for this year.',
  'reports.safetyInspection.dashboard.resultUrgencyTitle':
    'Results & Urgency breakdown',
  'reports.safetyInspection.dashboard.resultUrgencyEmpty':
    'No inspection data in this period.',
  'reports.safetyInspection.dashboard.statusPassed': 'Passed',
  'reports.safetyInspection.dashboard.statusFailed': 'Failed',
  'reports.safetyInspection.dashboard.statusInProgress': 'In progress',
  'reports.safetyInspection.dashboard.statusOverdue': 'Overdue',
  'reports.safetyInspection.dashboard.statusUpcoming': 'Upcoming',
  'reports.safetyInspection.dashboard.backToAllUnits': 'All units',
  'reports.safetyInspection.dashboard.typeAndGroupTitle':
    'Progress by Inspection Type & Material Group',
  'reports.safetyInspection.dashboard.typesTab': 'Inspection types',
  'reports.safetyInspection.dashboard.groupsTab': 'Material groups',
  'reports.safetyInspection.dashboard.typesEmpty':
    'No inspection types in this period.',
  'reports.safetyInspection.dashboard.groupsEmpty':
    'No material groups in this period.',
  'reports.safetyInspection.dashboard.modelCount': '{count} models',
  'reports.safetyInspection.dashboard.overdueBadge': '{count} overdue',
  'reports.safetyInspection.dashboard.failedBadge': '{count} failed',
  'reports.safetyInspection.dashboard.urgentTitle':
    'Overdue & upcoming inspection alerts',
  'reports.safetyInspection.dashboard.urgentEmpty':
    'No equipment is overdue or due within the next 30 days.',
  'reports.safetyInspection.dashboard.goToQueue': 'Go to inspection queue',
  'reports.safetyInspection.dashboard.colMaterial': 'Equipment',
  'reports.safetyInspection.dashboard.colType': 'Type',
  'reports.safetyInspection.dashboard.colUnit': 'Unit',
  'reports.safetyInspection.dashboard.colDueDate': 'Due date',
  'reports.safetyInspection.dashboard.colStatus': 'Status',
  'reports.safetyInspection.dashboard.overdueDays': 'Overdue {days}d',
  'reports.safetyInspection.dashboard.dueToday': 'Due today',
  'reports.safetyInspection.dashboard.remainingDays': '{days}d left',
};
