import {
  epsApi,
  epsGraphql,
  patchEps,
} from '@/features/eps/api/eps-api-client';
import type {
  SavedView,
  SavedViewConfig,
  SavedViewResource,
} from '../model/saved-view';

export async function loadSavedViews<TFilters extends object>(
  resource: SavedViewResource,
  signal?: AbortSignal,
): Promise<SavedView<TFilters>[]> {
  const { savedViews } = await epsGraphql<{
    savedViews: SavedView<TFilters>[];
  }>(
    `query ($resource: String!) {
      savedViews(resource: $resource) {
        id resource name config isDefault version
        createdBy updatedBy createdAt updatedAt
      }
    }`,
    { resource },
    signal,
  );
  return savedViews;
}

export function createSavedView<TFilters extends object>(
  resource: SavedViewResource,
  name: string,
  config: SavedViewConfig<TFilters>,
): Promise<SavedView<TFilters>> {
  return epsApi.post('/saved-views', {
    resource,
    name: name.trim(),
    config,
    isDefault: false,
  });
}

export function updateSavedView<TFilters extends object>(
  view: SavedView<TFilters>,
  name: string,
  config: SavedViewConfig<TFilters>,
): Promise<SavedView<TFilters>> {
  return patchEps(
    `/saved-views/${view.id}`,
    { name: name.trim(), config },
    view.version,
  );
}

export async function deleteSavedView(viewId: string): Promise<void> {
  await epsApi.delete(`/saved-views/${viewId}`);
}
