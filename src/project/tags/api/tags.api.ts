import {
  epsApi,
  epsGraphql,
  patchEps,
} from '@/features/eps/api/eps-api-client';
import type {
  Tag,
  TagFormValues,
  TagGroup,
  TagGroupFormValues,
  TagSelectOption,
  TagWorkspace,
} from '../model/tag';

type TagGroupNode = Pick<
  TagGroup,
  'id' | 'code' | 'name' | 'description' | 'sortOrder' | 'isActive' | 'tagCount'
>;
type TagNode = Omit<Tag, 'groupName'>;

async function loadGroupsAndTags(signal?: AbortSignal) {
  return epsGraphql<{ tagGroups: TagGroupNode[]; tags: TagNode[] }>(
    `{
      tagGroups { id code name description sortOrder isActive tagCount }
      tags { id groupId code name description color sortOrder isActive assignmentCount }
    }`,
    undefined,
    signal,
  );
}

export async function loadTagWorkspace(): Promise<TagWorkspace> {
  const { tagGroups, tags } = await loadGroupsAndTags();
  const groupNameById = new Map(
    tagGroups.map((group) => [group.id, group.name]),
  );

  return {
    // BE không có module, nhóm hệ thống hay loại nhóm.
    groups: tagGroups.map((group) => ({
      ...group,
      moduleCode: null,
      moduleName: null,
      isSystem: false,
      kind: 'tag',
    })),
    tags: tags.map((tag) => ({
      ...tag,
      groupName: groupNameById.get(tag.groupId) ?? 'Chưa phân nhóm',
    })),
  };
}

export interface TagSelectConfig {
  moduleCodes?: string[];
  allowCustomGroups?: boolean;
  enabled?: boolean;
}

export type TaggableSubjectType = 'employee';

export interface SubjectTagFilterData {
  options: TagSelectOption[];
  tagsBySubjectId: Record<string, TagSelectOption[]>;
}

export async function loadTagSelectOptions(
  config: TagSelectConfig = {},
  signal?: AbortSignal,
): Promise<TagSelectOption[]> {
  // Mọi nhóm trên BE đều là nhóm tự tạo, không gắn module.
  if (config.allowCustomGroups === false) return [];

  const { tagGroups, tags } = await loadGroupsAndTags(signal);
  const groupById = new Map(
    tagGroups
      .filter((group) => group.isActive)
      .map((group) => [group.id, group]),
  );

  return tags.flatMap((tag) => {
    const group = groupById.get(tag.groupId);
    if (!group) return [];
    return [
      {
        id: tag.id,
        name: tag.name,
        color: tag.color,
        groupId: tag.groupId,
        groupCode: group.code,
        groupName: group.name,
        moduleCode: null,
        isSystem: false,
        isActive: tag.isActive,
      },
    ];
  });
}

/** Chỉ trang nhân viên (không có trong định tuyến) gọi hàm này. */
export async function loadSubjectTagFilter(
  _subjectType: TaggableSubjectType,
  _config: TagSelectConfig = {},
): Promise<SubjectTagFilterData> {
  throw new Error('Hệ thống chưa hỗ trợ gán thẻ.');
}

export async function createTagGroup(
  values: TagGroupFormValues,
): Promise<void> {
  await epsApi.post('/tag-groups', values);
}

export async function updateTagGroup(
  groupId: string,
  values: TagGroupFormValues,
): Promise<void> {
  await patchEps(`/tag-groups/${groupId}`, values);
}

export async function deleteTagGroup(groupId: string): Promise<void> {
  await epsApi.delete(`/tag-groups/${groupId}`);
}

export async function createTag(values: TagFormValues): Promise<void> {
  await epsApi.post('/tags', values);
}

export async function updateTag(
  tagId: string,
  values: TagFormValues,
): Promise<void> {
  await patchEps(`/tags/${tagId}`, values);
}

export async function deleteTag(tagId: string): Promise<void> {
  await epsApi.delete(`/tags/${tagId}`);
}
