import { epsGraphql } from '@/features/eps/api/eps-api-client';
import type {
  HandoverDashboardFilters,
  HandoverDashboardSummary,
} from '../model/handover-dashboard';

const DASHBOARD_QUERY = `
  query HandoverDashboardSummary($from: LocalDate!, $to: LocalDate!, $partyId: UUID) {
    handoverDashboardSummary(from: $from, to: $to, partyId: $partyId) {
      kpis {
        totalHandoversInPeriod totalItemsMovedInPeriod pendingCount
        pendingNeedsActionCount pendingOverduePlannedCount loanedMaterialsCount
        overdueLoanMaterialsCount overdueLoanHandoversCount completionRate
        avgConfirmationHours rejectedInPeriodCount
      }
      monthlyTrend { month transferCount loanCount returnCount totalItems }
      statusBreakdown { completed pending draft rejected cancelled }
      modeBreakdown {
        standard warehouseAllocation warehouseRequest withOnwardCount
      }
      partyFlow {
        partyKey partyId partyName partyShortName partyKind sentHandoverCount
        receivedHandoverCount sentItemCount receivedItemCount pendingCount
      }
      qualityMetrics {
        receivedItemCount notReceivedItemCount goodConditionCount
        damagedConditionCount degradedOnReceiptCount handoversUsingQrCount
        senderQrSessionHandoverCount receiverQrSessionHandoverCount
        eligibleHandoversForQrCount
      }
      urgentPendingHandovers {
        id code type senderName recipientName itemCount plannedDate createdAt
        waitingDays needsMyAction isOverduePlanned
      }
      overdueAndUpcomingLoans {
        handoverId handoverCode borrowerName activeLoanedItemCount dueDate
        daysDelta
      }
    }
  }
`;

export async function loadHandoverDashboardSummary(
  { startDate, endDate, partyId }: HandoverDashboardFilters,
  signal?: AbortSignal,
): Promise<HandoverDashboardSummary> {
  const { handoverDashboardSummary } = await epsGraphql<{
    handoverDashboardSummary: HandoverDashboardSummary;
  }>(
    DASHBOARD_QUERY,
    { from: startDate, to: endDate, partyId: partyId || null },
    signal,
  );
  return handoverDashboardSummary;
}
