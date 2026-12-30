import {
  epsApi,
  epsGraphql,
  getEpsUpdatedAt,
  loadAllEpsNodes,
} from '@/features/eps/api/eps-api-client';
import type {
  Custodian,
  EpsEmployeeCatalogEntry,
  EpsEmployeeListFilters,
  EpsEmployeeListResult,
  EpsOrganization,
  HandoverCounterpartyOption,
  HandoverCustomParty,
  RepresentativeAccount,
} from '../model/custodian';

interface EpsParty {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  canRepresent: boolean;
  canManageMaterial: boolean;
  canManageHandover: boolean;
}

interface EpsCatalogParty extends EpsParty {
  createdAt: Date;
  updatedAt: Date | null;
}

interface EpsOrganizationParty extends EpsParty {
  sourceId: string;
  type: EpsOrganization['type'];
  parentId: string | null;
  representativeAccounts: RepresentativeAccount[];
}

type EpsOrganizationNode = Omit<
  EpsOrganization,
  'representativeUserIds' | 'representativeOptions'
> & { representativeOptions: RepresentativeAccount[] | null };

const PARTY_FIELDS =
  'id code name isActive canRepresent canManageMaterial canManageHandover';

const ORGANIZATION_PARTIES_QUERY = `
  query EpsOrganizationParties(
    $first: Int
    $after: String
    $where: EpsOrganizationDtoFilterInput
  ) {
    epsOrganizations(first: $first, after: $after, where: $where) {
      nodes {
        ${PARTY_FIELDS}
        sourceId
        type
        parentId
        representativeAccounts { id username displayName }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const EXTERNAL_PARTIES_QUERY = `
  query ExternalOrganizationParties(
    $first: Int
    $after: String
    $where: ExternalOrganizationFilterInput
  ) {
    externalOrganizations(first: $first, after: $after, where: $where) {
      nodes { ${PARTY_FIELDS} createdAt updatedAt }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const WAREHOUSE_PARTIES_QUERY = `
  query WarehouseParties(
    $first: Int
    $after: String
    $where: WarehouseFilterInput
  ) {
    warehouses(first: $first, after: $after, where: $where) {
      nodes { ${PARTY_FIELDS} createdAt updatedAt }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const EPS_ORGANIZATIONS_QUERY = `
  query EpsOrganizations($first: Int, $after: String) {
    epsOrganizations(first: $first, after: $after) {
      nodes {
        id
        sourceId
        type
        code
        name
        parentName
        canManageRepresentatives
        representativeAccounts { id username displayName }
        representativeOptions { id username displayName }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

function toCatalogCustodian(
  party: EpsCatalogParty,
  type: 'external' | 'warehouse',
): Custodian {
  return {
    ...party,
    type,
    parentId: null,
    sourceType: null,
    sourceId: null,
    // Người phụ trách kho nằm trong `canRepresent`.
    accountUserId: null,
    accountUserIds: [],
    representativeUserId: null,
    representativeDisplayName: null,
    updatedAt: getEpsUpdatedAt(party),
  };
}

export async function loadCustodians(
  includeInactive = false,
  signal?: AbortSignal,
): Promise<Custodian[]> {
  const variables = {
    where: includeInactive ? null : { isActive: { eq: true } },
  };
  const [organizations, externalOrganizations, warehouses] = await Promise.all([
    loadAllEpsNodes<EpsOrganizationParty>(
      ORGANIZATION_PARTIES_QUERY,
      variables,
      signal,
    ),
    loadAllEpsNodes<EpsCatalogParty>(EXTERNAL_PARTIES_QUERY, variables, signal),
    loadAllEpsNodes<EpsCatalogParty>(
      WAREHOUSE_PARTIES_QUERY,
      variables,
      signal,
    ),
  ]);

  return [
    ...organizations.map((organization): Custodian => {
      const [representative] = organization.representativeAccounts;
      return {
        ...organization,
        sourceType:
          organization.type === 'department' ? 'eps_department' : 'eps_team',
        accountUserId: null,
        accountUserIds: [],
        representativeUserId: representative?.id ?? null,
        representativeDisplayName: representative?.displayName ?? null,
        representativeName: representative?.displayName ?? null,
      };
    }),
    ...externalOrganizations.map((party) =>
      toCatalogCustodian(party, 'external'),
    ),
    ...warehouses.map((party) => toCatalogCustodian(party, 'warehouse')),
  ];
}

export async function loadEpsOwnerEmployees(
  filters: EpsEmployeeListFilters,
  signal?: AbortSignal,
): Promise<EpsEmployeeListResult> {
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 30;
  const { epsEmployees } = await epsGraphql<{
    epsEmployees: {
      nodes: EpsEmployeeCatalogEntry[] | null;
      totalCount: number;
    };
  }>(
    `query EpsEmployees(
      $search: String
      $departmentId: UUID
      $teamId: UUID
      $accessMode: String
      $first: Int
      $skip: Int
    ) {
      epsEmployees(
        search: $search
        departmentId: $departmentId
        teamId: $teamId
        accessMode: $accessMode
        first: $first
        skip: $skip
      ) {
        nodes {
          id sourceId code name departmentId departmentName teamId teamName
        }
        totalCount
      }
    }`,
    {
      search: filters.search || null,
      departmentId: filters.departmentId || null,
      teamId: filters.teamId || null,
      accessMode: filters.accessMode ?? 'manage',
      first: pageSize,
      skip: (page - 1) * pageSize,
    },
    signal,
  );
  return {
    items: epsEmployees.nodes ?? [],
    total: epsEmployees.totalCount,
    page,
    pageSize,
  };
}

export async function loadEpsOrganizations(
  signal?: AbortSignal,
): Promise<EpsOrganization[]> {
  const nodes = await loadAllEpsNodes<EpsOrganizationNode>(
    EPS_ORGANIZATIONS_QUERY,
    {},
    signal,
  );
  return nodes.map((organization) => ({
    ...organization,
    representativeUserIds: organization.representativeAccounts.map(
      (account) => account.id,
    ),
    // `null` khi người dùng không được quản lý đại diện của đơn vị.
    representativeOptions: organization.representativeOptions ?? [],
  }));
}

export async function replaceCustodianRepresentatives(
  organizationId: string,
  userIds: string[],
): Promise<void> {
  await epsApi.put(`/eps-organizations/${organizationId}/representatives`, {
    userIds,
  });
}

export async function loadHandoverCounterpartyOptions(
  partyId: string,
  signal?: AbortSignal,
): Promise<HandoverCounterpartyOption[]> {
  const { handoverCounterpartyOptions } = await epsGraphql<{
    handoverCounterpartyOptions: HandoverCounterpartyOption[];
  }>(
    `query HandoverCounterpartyOptions($partyId: UUID!) {
      handoverCounterpartyOptions(partyId: $partyId) { id type code name }
    }`,
    { partyId },
    signal,
  );
  return handoverCounterpartyOptions;
}

export async function loadHandoverCustomParties(
  signal?: AbortSignal,
): Promise<HandoverCustomParty[]> {
  const { handoverCustomParties } = await epsGraphql<{
    handoverCustomParties: (Omit<
      HandoverCustomParty,
      'id' | 'parentId' | 'canRepresent' | 'isActive'
    > & { id: string | null })[];
  }>(
    `query HandoverCustomParties {
      handoverCustomParties {
        id type code name phone email isHandoverCustom representativeName
        handoverScopePartyId
      }
    }`,
    undefined,
    signal,
  );
  return handoverCustomParties.map((party) => ({
    ...party,
    // Đối tượng nhập tay không có bản ghi danh mục nên BE không trả id.
    id: party.id ?? `${party.handoverScopePartyId}:${party.name}`,
    parentId: null,
    canRepresent: false,
    isActive: true,
  }));
}
