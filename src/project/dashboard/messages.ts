export const dashboardMessagesVi: Record<string, string> = {
  'project.dashboard.title': 'Tổng quan thiết bị',
  'project.dashboard.views.default': 'Mặc định',
  'project.dashboard.views.handover': 'Bàn giao',
  'project.dashboard.views.accounting': 'Kế toán',
  'project.dashboard.views.inspection': 'Kiểm định',
  'project.dashboard.views.placeholderTitle': 'Báo cáo đang được chuẩn bị',
  'project.dashboard.views.placeholderDescription':
    'Nội dung báo cáo {view} sẽ được bổ sung sau.',
  'project.dashboard.errors.noViewAccessTitle':
    'Bạn chưa được cấp quyền xem nội dung tổng quan',
  'project.dashboard.errors.noViewAccess':
    'Liên hệ quản trị viên để được cấp quyền phù hợp.',
  'project.dashboard.metrics.total': 'Tổng thiết bị',
  'project.dashboard.metrics.available': 'Có sẵn',
  'project.dashboard.metrics.loaned': 'Đang mượn',
  'project.dashboard.metrics.needsInspection': 'Cần kiểm định',
  'project.dashboard.charts.receipts.title': 'Số thiết bị nhập theo tháng',
  'project.dashboard.charts.handovers.title': 'Lượt bàn giao theo tháng',
  'project.dashboard.charts.monthly.sectionLabel':
    'Biểu đồ nhập và bàn giao theo tháng',
  'project.dashboard.charts.eps.title': 'Số lượng thiết bị theo đơn vị EPS',
  'project.dashboard.charts.eps.checked': 'Đã kiểm định',
  'project.dashboard.charts.eps.needsInspection': 'Cần kiểm định',
  'project.dashboard.charts.inspection.title':
    'Kiểm định an toàn tháng {month}/{year}',
  'project.dashboard.charts.inspection.totalLabel': 'lượt kiểm định',
  'project.dashboard.charts.inspection.passed': 'Đạt',
  'project.dashboard.charts.inspection.failed': 'Không đạt',
  'project.dashboard.charts.inspection.inProgress': 'Đang kiểm định',
  'project.dashboard.charts.inspection.empty':
    'Chưa có lượt kiểm định trong tháng này.',
  'project.dashboard.charts.eps.empty':
    'Chưa có thiết bị thuộc các đơn vị EPS trong phạm vi tài khoản.',
  'project.dashboard.errors.loadTitle': 'Không thể tải tổng quan thiết bị',
};

export const dashboardMessagesEn: Record<string, string> = {
  'project.dashboard.title': 'Materials overview',
  'project.dashboard.views.default': 'Default',
  'project.dashboard.views.handover': 'Handover',
  'project.dashboard.views.accounting': 'Accounting',
  'project.dashboard.views.inspection': 'Inspection',
  'project.dashboard.views.placeholderTitle': 'Report coming soon',
  'project.dashboard.views.placeholderDescription':
    'The {view} report will be added in a later step.',
  'project.dashboard.errors.noViewAccessTitle':
    'You do not have access to overview content',
  'project.dashboard.errors.noViewAccess':
    'Contact an administrator to request access.',
  'project.dashboard.metrics.total': 'Total materials',
  'project.dashboard.metrics.available': 'Available',
  'project.dashboard.metrics.loaned': 'On loan',
  'project.dashboard.metrics.needsInspection': 'Needs inspection',
  'project.dashboard.charts.receipts.title': 'Materials received by month',
  'project.dashboard.charts.handovers.title': 'Handovers by month',
  'project.dashboard.charts.monthly.sectionLabel':
    'Monthly receipt and handover charts',
  'project.dashboard.charts.eps.title': 'Materials by EPS unit',
  'project.dashboard.charts.eps.checked': 'Checked',
  'project.dashboard.charts.eps.needsInspection': 'Needs inspection',
  'project.dashboard.charts.inspection.title':
    'Safety inspection {month}/{year}',
  'project.dashboard.charts.inspection.totalLabel': 'inspections',
  'project.dashboard.charts.inspection.passed': 'Passed',
  'project.dashboard.charts.inspection.failed': 'Failed',
  'project.dashboard.charts.inspection.inProgress': 'In progress',
  'project.dashboard.charts.inspection.empty':
    'There are no inspections this month.',
  'project.dashboard.charts.eps.empty':
    'There are no EPS materials in this account scope.',
  'project.dashboard.errors.loadTitle': 'Unable to load the materials overview',
};
