import { epsGraphql } from '@/features/eps/api/eps-api-client';
import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/providers/user-provider';

export const pendingDocumentCountsKey = [
  'project',
  'my-pending-document-counts',
] as const;

interface PendingDocumentCounts {
  safetyInspections: number;
  handovers: number;
  materialReceipts: number;
}

export function useMyPendingDocumentCounts() {
  const { userId } = useUser();
  return useQuery({
    queryKey: [...pendingDocumentCountsKey, userId],
    enabled: Boolean(userId),
    queryFn: async ({ signal }) => {
      const { myPendingDocumentCounts } = await epsGraphql<{
        myPendingDocumentCounts: PendingDocumentCounts;
      }>(
        `{
          myPendingDocumentCounts {
            safetyInspections handovers materialReceipts
          }
        }`,
        undefined,
        signal,
      );
      return myPendingDocumentCounts;
    },
  });
}
