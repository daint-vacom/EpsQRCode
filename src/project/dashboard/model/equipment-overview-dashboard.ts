export type EquipmentOwnerBucket = 'eps' | 'warehouse' | 'external' | 'other';

export interface EquipmentOverviewTotals {
  totalCount: number;
  epsCount: number;
  warehouseCount: number;
  externalCount: number;
  otherCount: number;
  loanedCount: number;
}

export interface EquipmentOverviewGrowthPoint {
  label: string;
  year?: number;
  month?: number;
  epsCount: number;
  warehouseCount: number;
  externalCount: number;
  otherCount: number;
  totalCount: number;
  newEpsCount: number;
  newWarehouseCount: number;
  newExternalCount: number;
  newOtherCount: number;
  newTotalCount: number;
}

export interface EquipmentOverviewOrganizationItem {
  orgKey: string;
  orgKind: 'eps_department' | 'warehouse' | 'external' | 'other';
  departmentId: string | null;
  name: string;
  shortName: string;
  totalCount: number;
  goodCount: number;
  damagedCount: number;
  loanedCount: number;
  dueInspectionCount: number;
}

export type EquipmentUrgentInspectionStatus =
  'overdue' | 'due_today' | 'in_progress' | 'upcoming_30d';

export interface EquipmentOverviewInspectionSummary {
  overdueCount: number;
  dueTodayCount: number;
  dueTotalCount: number;
  upcoming30dCount: number;
  inProgressCount: number;
}

export interface EquipmentOverviewUrgentInspectionItem {
  materialId: string;
  materialCode: string;
  materialName: string;
  inspectionTypeId: string;
  inspectionTypeName: string;
  dueDate: string;
  daysDelta: number;
  status: EquipmentUrgentInspectionStatus;
  ownerLabel: string;
}

export interface EquipmentOverviewWarehouseItem {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  totalCount: number;
  availableCount: number;
  loanedCount: number;
  damagedCount: number;
}

export interface EquipmentOverviewWarehouseSummary {
  totalCount: number;
  availableCount: number;
  loanedCount: number;
  damagedCount: number;
  warehouses: EquipmentOverviewWarehouseItem[];
}

export interface EquipmentOverviewDamagedSummary {
  totalCount: number;
  epsCount: number;
  warehouseCount: number;
  externalCount: number;
  otherCount: number;
  availableCount: number;
  loanedCount: number;
}

export interface EquipmentOverviewDashboardSummary {
  selectedYear: number;
  currentYear: number;
  availableYears: number[];
  totals: EquipmentOverviewTotals;
  yearlyGrowth: EquipmentOverviewGrowthPoint[];
  monthlyGrowth: EquipmentOverviewGrowthPoint[];
  organizationBreakdown: EquipmentOverviewOrganizationItem[];
  inspectionSummary: EquipmentOverviewInspectionSummary;
  urgentInspections: EquipmentOverviewUrgentInspectionItem[];
  warehouseSummary: EquipmentOverviewWarehouseSummary;
  damagedSummary: EquipmentOverviewDamagedSummary;
}

/**
 * Mock repair workflow status used ONLY for the damaged-equipment preview UI.
 * Replace with real repair-slip backend data when the Repair Slip feature is implemented.
 */
export type MockDamagedRepairStatus =
  | 'pending_intake'
  | 'waiting_repair'
  | 'in_repair'
  | 'pending_disposal'
  | 'completed';

export interface MockDamagedEquipmentRow {
  id: string;
  materialCode: string;
  materialName: string;
  ownerLabel: string;
  ownerKind: 'eps' | 'warehouse' | 'external';
  issueDescription: string;
  reportedDate: string;
  repairStatus: MockDamagedRepairStatus;
  repairSlipCode: string | null;
  note: string;
}

export const MOCK_DAMAGED_STATUS_PRIORITY: Record<
  MockDamagedRepairStatus,
  number
> = {
  pending_intake: 0,
  waiting_repair: 1,
  in_repair: 2,
  pending_disposal: 3,
  completed: 4,
};

export const MOCK_DAMAGED_EQUIPMENT_ROWS: MockDamagedEquipmentRow[] = [
  {
    id: 'mock-dmg-1',
    materialCode: 'VT-TB-0142',
    materialName: 'Máy đo cách điện Megger MIT515',
    ownerLabel: 'PX Sửa chữa Điện',
    ownerKind: 'eps',
    issueDescription: 'Màn hình hiển thị mờ, không giữ được điện áp thử nghiệm',
    reportedDate: '2026-12-22',
    repairStatus: 'pending_intake',
    repairSlipCode: null,
    note: 'Chờ tạo phiếu sửa chữa & chuyển tổ kỹ thuật kiểm tra',
  },
  {
    id: 'mock-dmg-2',
    materialCode: 'VT-TB-0289',
    materialName: 'Pa lăng xích tay 3 tấn Vital',
    ownerLabel: 'PX Sửa chữa Cơ khí',
    ownerKind: 'eps',
    issueDescription: 'Xích tải có dấu hiệu mài mòn vượt giới hạn an toàn',
    reportedDate: '2026-12-18',
    repairStatus: 'waiting_repair',
    repairSlipCode: 'PSC-2026-041',
    note: 'Đang chờ vật tư xích thay thế nhập kho',
  },
  {
    id: 'mock-dmg-3',
    materialCode: 'VT-TB-0076',
    materialName: 'Máy hàn TIG 315A Jasic',
    ownerLabel: 'PX Sửa chữa Nhiệt',
    ownerKind: 'eps',
    issueDescription: 'Hỏng bo mạch đánh lửa cao tần khi vận hành tải cao',
    reportedDate: '2026-12-12',
    repairStatus: 'in_repair',
    repairSlipCode: 'PSC-2026-038',
    note: 'Đã gửi nhà cung cấp bảo trì, dự kiến bàn giao 05/01/2027',
  },
  {
    id: 'mock-dmg-4',
    materialCode: 'VT-TB-0315',
    materialName: 'Bơm thủy lực cầm tay 700 bar',
    ownerLabel: 'Thiết bị kho',
    ownerKind: 'warehouse',
    issueDescription: 'Rò rỉ dầu tại cụm phớt xylanh chính',
    reportedDate: '2026-12-09',
    repairStatus: 'waiting_repair',
    repairSlipCode: 'PSC-2026-035',
    note: 'Lưu giữ tại kho khu vực B, tạm khóa điều chuyển',
  },
  {
    id: 'mock-dmg-5',
    materialCode: 'VT-TB-0194',
    materialName: 'Ampe kìm Fluke 376 FC',
    ownerLabel: 'PX Kiểm thử & Thí nghiệm',
    ownerKind: 'eps',
    issueDescription: 'Kẹp đo nứt vỏ cách điện, sai số dòng AC > 5%',
    reportedDate: '2026-11-28',
    repairStatus: 'pending_disposal',
    repairSlipCode: 'PSC-2026-029',
    note: 'Chi phí sửa chữa cao hơn giá trị còn lại, đề xuất thanh lý',
  },
  {
    id: 'mock-dmg-6',
    materialCode: 'VT-TB-0401',
    materialName: 'Súng siết bu-lông khí nén 1 inch',
    ownerLabel: 'Đơn vị ngoài',
    ownerKind: 'external',
    issueDescription: 'Gãy chốt truyền động đầu khẩu sau đợt bảo dưỡng tổ máy',
    reportedDate: '2026-12-02',
    repairStatus: 'in_repair',
    repairSlipCode: 'PSC-2026-031',
    note: 'Đang đối chiếu trách nhiệm sửa chữa theo biên bản bàn giao',
  },
  {
    id: 'mock-dmg-7',
    materialCode: 'VT-TB-0108',
    materialName: 'Cân lực điện tử 500 Nm',
    ownerLabel: 'PX Sửa chữa Cơ khí',
    ownerKind: 'eps',
    issueDescription: 'Trôi điểm 0 sau khi hiệu chuẩn định kỳ',
    reportedDate: '2026-11-20',
    repairStatus: 'completed',
    repairSlipCode: 'PSC-2026-024',
    note: 'Đã thay cảm biến và hiệu chuẩn đạt, chờ cập nhật lại tình trạng Tốt',
  },
];
