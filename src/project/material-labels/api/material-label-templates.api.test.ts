import { epsApi } from '@/features/eps/api/eps-api-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MaterialLabelTemplate } from '../model/material-label-template';
import { saveMaterialLabelTemplatePreferences } from './material-label-templates.api';

vi.mock('@/features/eps/api/eps-api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  epsApi: { post: vi.fn() },
}));

describe('saveMaterialLabelTemplatePreferences', () => {
  beforeEach(() => vi.mocked(epsApi.post).mockReset());

  it('sends at most 100 materials per request with their own previews', async () => {
    const ids = Array.from({ length: 101 }, (_, index) => `m${index}`);
    const previews = Object.fromEntries(
      ids.map((id) => [id, `<svg id="${id}"/>`]),
    );
    const template = { id: 't1' } as MaterialLabelTemplate;

    await saveMaterialLabelTemplatePreferences(ids, template, previews);

    expect(epsApi.post).toHaveBeenCalledTimes(2);
    expect(epsApi.post).toHaveBeenLastCalledWith(
      '/material-label-print-snapshots',
      {
        materialIds: ['m100'],
        templateId: 't1',
        templateSnapshot: template,
        materialPreviews: { m100: previews.m100 },
      },
    );
  });
});
