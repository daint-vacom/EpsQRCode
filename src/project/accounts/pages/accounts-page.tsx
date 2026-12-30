import { useMemo, useState } from 'react';
import { FilterCountChips } from '@/project/shared/filter-count-chips';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Card, CardFooter, CardTable } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridHeader } from '@/components/ui/data-grid-header';
import { DataGridHeaderMenu } from '@/components/ui/data-grid-header-menu';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ErrorState } from '@/components/ui/error-state';
import { SearchInput } from '@/components/ui/inputs/search-input';
import type { MultiSelectOption } from '@/components/ui/multi-select';
import { OptionSelect } from '@/components/ui/option-select';
import type { SelectOption } from '@/components/ui/option-select';
import { PageHeader } from '@/components/ui/page-header';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
  loadAccountFilterSummary,
  loadAccountRoleOptions,
  loadAccounts,
  loadAccountWarehouseOptions,
  saveAccountAccess,
} from '../api/accounts.api';
import {
  AccountFormDialog,
  mapAccountToFormValues,
  useAccountForm,
} from '../forms/account-form.generated';
import {
  ACCOUNT_PERMISSION_CODES,
  accountDefaultValues,
  type Account,
  type AccountFormValues,
} from '../model/account';
import {
  ACCOUNT_COLUMN_PINNING,
  useAccountColumns,
} from '../table/account.columns.generated';

interface AccountFormOptions {
  roles: Awaited<ReturnType<typeof loadAccountRoleOptions>>;
  warehouses: Awaited<ReturnType<typeof loadAccountWarehouseOptions>>;
}

const EMPTY_ACCOUNTS: Account[] = [];
const NO_FILTER = 'all';

export function AccountsPage() {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const { userId, hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(ACCOUNT_PERMISSION_CODES.view);
  const canManage = hasPermission(ACCOUNT_PERMISSION_CODES.manage);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({
    status: NO_FILTER,
    organization: NO_FILTER,
  });
  const [editing, setEditing] = useState<Account | null>(null);
  const editForm = useAccountForm({ defaultValues: accountDefaultValues });

  const accountsQuery = useQuery({
    queryKey: ['project', 'accounts', 'list', search],
    queryFn: () => loadAccounts(search),
    enabled: Boolean(userId) && !isPermissionsPending && canView,
  });
  const summaryFilters = {
    search: search.trim(),
    organizationId:
      filters.organization === NO_FILTER ? undefined : filters.organization,
  };
  const summaryQuery = useQuery({
    queryKey: ['project', 'accounts', 'filter-summary', userId, summaryFilters],
    queryFn: ({ signal }) => loadAccountFilterSummary(summaryFilters, signal),
    enabled: Boolean(userId) && !isPermissionsPending && canView,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[3] === userId ? previousData : undefined,
    retry: 0,
  });
  const summary = summaryQuery.data;
  const optionsQuery = useQuery({
    queryKey: ['project', 'accounts', 'form-options'],
    queryFn: async (): Promise<AccountFormOptions> => {
      const [roles, warehouses] = await Promise.all([
        loadAccountRoleOptions(),
        loadAccountWarehouseOptions(),
      ]);
      return { roles, warehouses };
    },
    enabled: Boolean(userId) && !isPermissionsPending && canManage,
    staleTime: 60_000,
  });

  const saveMutation = useMutation({
    mutationFn: (input: { userId: string; values: AccountFormValues }) =>
      saveAccountAccess(input.userId, input.values),
    onSuccess: async () => {
      toast.success(intl.formatMessage({ id: 'accounts.toasts.updated' }));
      setEditing(null);
      await queryClient.invalidateQueries({
        queryKey: ['project', 'accounts'],
      });
      await queryClient.invalidateQueries({
        queryKey: ['project', 'my-qrcode-account'],
      });
      await queryClient.invalidateQueries({
        queryKey: ['project', 'global-search'],
      });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const accountOptions = optionsQuery.data;
  const roleIdsOptions: MultiSelectOption[] = (accountOptions?.roles ?? []).map(
    (role) => ({
      value: role.id,
      label: role.name,
      disabled: role.isSystem,
    }),
  );
  const warehouseIdsOptions: MultiSelectOption[] = (
    accountOptions?.warehouses ?? []
  ).map((warehouse) => ({
    value: warehouse.id,
    label: `${warehouse.name} · ${warehouse.code}`,
  }));

  const filterOptions = useMemo(() => {
    const organizations = new Map<string, string>();
    for (const account of accountsQuery.data ?? EMPTY_ACCOUNTS) {
      const organizationId = account.epsDepartmentId;
      const organizationName = account.epsDepartmentName;
      if (organizationId && organizationName)
        organizations.set(organizationId, organizationName);
    }
    const sortOptions = (values: Map<string, string>): SelectOption[] =>
      [...values]
        .sort((left, right) => left[1].localeCompare(right[1], 'vi'))
        .map(([value, label]) => ({ value, label }));
    return {
      statuses: [
        {
          value: NO_FILTER,
          label: intl.formatMessage({ id: 'accounts.filters.allStatuses' }),
        },
        ...(['active', 'suspended', 'deactivated'] as const).map((value) => ({
          value,
          label: intl.formatMessage({ id: `accounts.status.${value}` }),
        })),
      ],
      organizations: [
        {
          value: NO_FILTER,
          label: intl.formatMessage({
            id: 'accounts.filters.allOrganizations',
          }),
        },
        ...sortOptions(organizations),
      ],
    } satisfies Record<string, SelectOption[]>;
  }, [accountsQuery.data, intl]);

  const filteredAccounts = useMemo(
    () =>
      (accountsQuery.data ?? EMPTY_ACCOUNTS).filter(
        (account) =>
          (filters.status === NO_FILTER || account.status === filters.status) &&
          (filters.organization === NO_FILTER ||
            account.epsDepartmentId === filters.organization),
      ),
    [accountsQuery.data, filters],
  );
  const hasActiveFilters = Object.values(filters).some(
    (value) => value !== NO_FILTER,
  );

  const openEdit = (account: Account) => {
    if (!canManage) return;
    setEditing(account);
    editForm.reset(mapAccountToFormValues(account));
  };
  const columns = useAccountColumns({ canManage, onEdit: openEdit });
  const table = useReactTable({
    data: filteredAccounts,
    columns,
    getRowId: (row) => row.userId,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    state: { columnPinning: ACCOUNT_COLUMN_PINNING },
  });

  const submit = (userId: string, values: AccountFormValues) => {
    if (!canManage) return;
    saveMutation.mutate({ userId, values });
  };

  const pageHeader = (
    <PageHeader
      title={intl.formatMessage({ id: 'accounts.page.title' })}
      icon={PROJECT_FEATURE_ICONS.accounts}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-admin-page-section p-4 lg:p-5">
      {pageHeader}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <FilterCountChips
          ariaLabel={intl.formatMessage({
            id: 'project.management.filters.status',
          })}
          value={filters.status === NO_FILTER ? '' : filters.status}
          onValueChange={(value) => {
            setFilters((current) => ({
              ...current,
              status: value || NO_FILTER,
            }));
            table.setPageIndex(0);
          }}
          disabled={!canView || isPermissionsPending}
          options={[
            {
              value: '',
              label: intl.formatMessage({
                id: 'project.management.filters.all',
              }),
              count: summary?.total,
            },
            ...(['active', 'suspended', 'deactivated'] as const).map(
              (value) => ({
                value,
                label: intl.formatMessage({ id: `accounts.status.${value}` }),
                count: summary?.[value],
              }),
            ),
          ]}
        />
      </div>
      {canManage && optionsQuery.isError ? (
        <ErrorState
          title={intl.formatMessage({ id: 'accounts.page.loadError' })}
          description={getApiErrorMessage(optionsQuery.error)}
          onRetry={() => void optionsQuery.refetch()}
        />
      ) : null}
      <DataGrid
        table={table}
        tableLayout={{ dense: true }}
        recordCount={filteredAccounts.length}
        isLoading={
          isPermissionsPending ||
          (canView && accountsQuery.isPending) ||
          (canManage && optionsQuery.isPending)
        }
        isFetching={accountsQuery.isFetching}
        emptyMessage={intl.formatMessage({
          id: search.trim()
            ? 'accounts.page.emptySearch'
            : hasActiveFilters
              ? 'accounts.page.emptyFilter'
              : 'accounts.page.empty',
        })}
      >
        <Card className="min-h-[32rem] min-w-0 flex-1 overflow-hidden">
          <DataGridHeader
            variant="stats"
            recordCountLabel={intl.formatMessage({
              id: 'accounts.entities.plural',
            })}
            stats={
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <SearchInput
                    aria-label={intl.formatMessage({ id: 'accounts.search' })}
                    placeholder={intl.formatMessage({ id: 'accounts.search' })}
                    value={search}
                    onSearch={(value) => {
                      setSearch(value);
                      table.setPageIndex(0);
                    }}
                    className="w-64 shrink-0"
                  />
                  <OptionSelect
                    ariaLabel={intl.formatMessage({
                      id: 'accounts.filters.organization',
                    })}
                    value={filters.organization}
                    options={filterOptions.organizations}
                    onChange={(value) => {
                      setFilters((current) => ({
                        ...current,
                        organization: value,
                      }));
                      table.setPageIndex(0);
                    }}
                    className="w-44 shrink-0"
                  />
                </div>
              </div>
            }
            toolbar={<DataGridHeaderMenu table={table} />}
          />
          <CardTable className="min-h-0 flex-1">
            {!isPermissionsPending && !canView ? (
              <ErrorState
                title={intl.formatMessage({ id: 'accounts.page.noView' })}
                description={intl.formatMessage({ id: 'accounts.page.noView' })}
              />
            ) : accountsQuery.isError ? (
              <ErrorState
                title={intl.formatMessage({ id: 'accounts.page.loadError' })}
                description={getApiErrorMessage(accountsQuery.error)}
                onRetry={() => void accountsQuery.refetch()}
                retryLabel={intl.formatMessage({ id: 'common.actions.retry' })}
              />
            ) : (
              <ScrollArea className="h-full">
                <DataGridTable />
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            )}
          </CardTable>
          <CardFooter className="justify-between">
            {canView && !isPermissionsPending && !accountsQuery.isError ? (
              <DataGridPagination />
            ) : null}
          </CardFooter>
        </Card>
      </DataGrid>

      {accountOptions ? (
        <AccountFormDialog
          open={editing !== null}
          onOpenChange={(open) => !open && setEditing(null)}
          mode="edit"
          form={editForm}
          onSubmit={(values) => editing && submit(editing.userId, values)}
          isSaving={saveMutation.isPending}
          roleIdsOptions={roleIdsOptions}
          warehouseIdsOptions={warehouseIdsOptions}
          title={[
            intl.formatMessage({ id: 'accounts.dialog.editTitle' }),
            editing?.displayName,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      ) : null}
    </div>
  );
}
