import type { HandoverType } from '@/project/handover/model/handover';

export interface HandoverDashboardFilters {
  startDate: string;
  endDate: string;
  partyId?: string;
}

export interface HandoverDashboardKpis {
  totalHandoversInPeriod: number;
  totalItemsMovedInPeriod: number;
  pendingCount: number;
  pendingNeedsActionCount: number;
  pendingOverduePlannedCount: number;
  loanedMaterialsCount: number;
  overdueLoanMaterialsCount: number;
  overdueLoanHandoversCount: number;
  completionRate: number;
  avgConfirmationHours: number | null;
  rejectedInPeriodCount: number;
}

export interface HandoverDashboardMonthlyRawPoint {
  month: string;
  transferCount: number;
  loanCount: number;
  returnCount: number;
  totalItems: number;
}

export interface HandoverDashboardMonthlyPoint extends HandoverDashboardMonthlyRawPoint {
  label: string;
}

export interface HandoverDashboardStatusBreakdown {
  completed: number;
  pending: number;
  draft: number;
  rejected: number;
  cancelled: number;
}

export interface HandoverDashboardStatusPoint {
  name: string;
  value: number;
  fill: string;
}

export interface HandoverDashboardModeBreakdown {
  standard: number;
  warehouseAllocation: number;
  warehouseRequest: number;
  withOnwardCount: number;
}

export interface HandoverDashboardPartyFlowPoint {
  partyKey: string;
  partyId: string | null;
  partyName: string;
  partyShortName: string;
  partyKind: 'eps' | 'warehouse' | 'external' | 'other';
  sentHandoverCount: number;
  receivedHandoverCount: number;
  sentItemCount: number;
  receivedItemCount: number;
  pendingCount: number;
}

export interface HandoverDashboardQualityMetrics {
  receivedItemCount: number;
  notReceivedItemCount: number;
  goodConditionCount: number;
  damagedConditionCount: number;
  degradedOnReceiptCount: number;
  handoversUsingQrCount: number;
  senderQrSessionHandoverCount: number;
  receiverQrSessionHandoverCount: number;
  eligibleHandoversForQrCount: number;
}

export interface HandoverDashboardUrgentPendingItem {
  id: string;
  code: string;
  type: HandoverType;
  senderName: string;
  recipientName: string;
  itemCount: number;
  plannedDate: string | null;
  createdAt: Date;
  waitingDays: number;
  needsMyAction: boolean;
  isOverduePlanned: boolean;
}

export interface HandoverDashboardLoanAlertItem {
  handoverId: string;
  handoverCode: string;
  borrowerName: string;
  activeLoanedItemCount: number;
  dueDate: string;
  daysDelta: number;
}

export interface HandoverDashboardSummary {
  kpis: HandoverDashboardKpis;
  monthlyTrend: HandoverDashboardMonthlyRawPoint[];
  statusBreakdown: HandoverDashboardStatusBreakdown;
  modeBreakdown: HandoverDashboardModeBreakdown;
  partyFlow: HandoverDashboardPartyFlowPoint[];
  qualityMetrics: HandoverDashboardQualityMetrics;
  urgentPendingHandovers: HandoverDashboardUrgentPendingItem[];
  overdueAndUpcomingLoans: HandoverDashboardLoanAlertItem[];
}
