import { epsApi, epsGraphql } from '@/features/eps/api/eps-api-client';

export type CodeGenerationEntityKey =
  | 'material_group'
  | 'material_model'
  | 'material_specification';

export interface CodeGenerationPattern {
  entityKey: CodeGenerationEntityKey;
  pattern: string;
  updatedAt: Date | null;
}

export async function loadCodeGenerationPatterns(
  signal?: AbortSignal,
): Promise<CodeGenerationPattern[]> {
  const { codeGenerationPatterns } = await epsGraphql<{
    codeGenerationPatterns: CodeGenerationPattern[];
  }>(
    '{ codeGenerationPatterns { entityKey pattern updatedAt } }',
    undefined,
    signal,
  );
  return codeGenerationPatterns;
}

export async function saveCodeGenerationPatterns(
  patterns: Pick<CodeGenerationPattern, 'entityKey' | 'pattern'>[],
): Promise<void> {
  await epsApi.put('/code-generation-patterns', {
    patterns: patterns.map(({ entityKey, pattern }) => ({
      entityKey,
      pattern: pattern.trim(),
    })),
  });
}
