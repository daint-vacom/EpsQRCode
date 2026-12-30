import { loadAccountPage } from '@/project/accounts/api/accounts.api';
import {
  GLOBAL_SEARCH_LIMIT_PER_SOURCE,
  type GlobalSearchResult,
} from '../model/global-search';

export async function loadGlobalSearch(
  query: string,
  signal?: AbortSignal,
): Promise<GlobalSearchResult> {
  const { items } = await loadAccountPage(
    query,
    1,
    GLOBAL_SEARCH_LIMIT_PER_SOURCE,
    signal,
  );

  return {
    accounts: items.map((account) => ({
      id: account.userId,
      title: account.displayName,
      code: account.username,
      subtitle:
        [account.epsDepartmentName, account.epsTeamName]
          .filter(Boolean)
          .join(' / ') || null,
      status: account.status,
      imageUrl: null,
    })),
  };
}
