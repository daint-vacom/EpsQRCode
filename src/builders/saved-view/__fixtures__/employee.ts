export const EMPLOYEE_STATUSES = ['active', 'inactive'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export interface EmployeeListFilters {
  statuses: EmployeeStatus[];
  roleIds: string[];
  accountLinked: 'all' | 'linked' | 'unlinked';
  tagIds: string[];
}

export const EMPLOYEE_LIST_INITIAL_FILTERS: EmployeeListFilters = {
  statuses: [],
  roleIds: [],
  accountLinked: 'all',
  tagIds: [],
};
