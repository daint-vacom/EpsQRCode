import { ROUTES } from '@/constants/routes';
import { ACCOUNT_PERMISSION_CODES } from '@/project/accounts/model/account';
import { CUSTODIAN_PERMISSION_CODES } from '@/project/custodians/model/custodian-permissions';
import { HANDOVER_PERMISSION_CODES } from '@/project/handover/model/handover-permissions';
import { MATERIAL_GROUP_PERMISSION_CODES } from '@/project/material-groups/model/material-group-permissions';
import { MATERIAL_MODEL_PERMISSION_CODES } from '@/project/material-models/model/material-model-permissions';
import { MATERIAL_SPECIFICATION_PERMISSION_CODES } from '@/project/material-specifications/model/material-specification-permissions';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import { MATERIAL_RECEIPT_PERMISSION_CODES } from '@/project/receipts/model/material-receipt';
import { WAREHOUSE_PERMISSION_CODES } from '@/project/warehouses/model/warehouse';
import { describe, expect, it } from 'vitest';
import { PROJECT_MENU_GROUPS } from '@/config/project-menu.config';
import {
  canViewMenuItemPath,
  MENU_VIEW_PERMISSIONS,
} from './project-main-layout';

describe('ProjectMainLayout sidebar permissions', () => {
  it('maps every non-settings menu path to view permissions', () => {
    const unmappedPaths = PROJECT_MENU_GROUPS.flatMap((group) =>
      group.items.map((item) => item.path),
    ).filter(
      (path) =>
        path !== ROUTES.PROJECT.SETTINGS && !MENU_VIEW_PERMISSIONS[path],
    );

    expect(unmappedPaths).toEqual([]);
  });

  it('hides pages without view permission and keeps settings accessible', () => {
    const hasPermission = () => false;
    const visiblePaths = PROJECT_MENU_GROUPS.flatMap((group) =>
      group.items
        .filter((item) => canViewMenuItemPath(item.path, hasPermission))
        .map((item) => item.path),
    );

    expect(visiblePaths).toEqual([ROUTES.PROJECT.SETTINGS]);
  });

  it('shows only pages matching granted permissions', () => {
    const granted = new Set<string>([
      HANDOVER_PERMISSION_CODES.view,
      MATERIAL_GROUP_PERMISSION_CODES.view,
      ACCOUNT_PERMISSION_CODES.view,
    ]);
    const hasPermission = (permission: string) => granted.has(permission);

    const visiblePaths = PROJECT_MENU_GROUPS.flatMap((group) =>
      group.items
        .filter((item) => canViewMenuItemPath(item.path, hasPermission))
        .map((item) => item.path),
    );

    expect(visiblePaths).toEqual([
      ROUTES.HOME,
      ROUTES.PROJECT.HANDOVERS,
      ROUTES.PROJECT.MATERIAL_GROUPS,
      ROUTES.PROJECT.ACCOUNTS,
      ROUTES.PROJECT.SETTINGS,
    ]);
  });

  it('hides organization catalog admin pages from EPS unit leaders', () => {
    const granted = new Set<string>([
      MATERIAL_PERMISSION_CODES.view,
      MATERIAL_PERMISSION_CODES.manage,
      HANDOVER_PERMISSION_CODES.view,
      HANDOVER_PERMISSION_CODES.manage,
      CUSTODIAN_PERMISSION_CODES.view,
      CUSTODIAN_PERMISSION_CODES.manage,
    ]);
    const hasPermission = (permission: string) => granted.has(permission);

    const visiblePaths = PROJECT_MENU_GROUPS.flatMap((group) =>
      group.items
        .filter((item) => canViewMenuItemPath(item.path, hasPermission))
        .map((item) => item.path),
    );

    expect(visiblePaths).not.toContain(ROUTES.PROJECT.MATERIAL_LABEL_TEMPLATES);
    expect(visiblePaths).not.toContain(
      ROUTES.PROJECT.SAFETY_INSPECTION_CATALOG,
    );
    expect(visiblePaths).not.toContain(ROUTES.PROJECT.EPS_ORGANIZATIONS);
  });

  it('reveals each gated route when its view permission is granted', () => {
    const allViewPermissions = [
      MATERIAL_PERMISSION_CODES.view,
      HANDOVER_PERMISSION_CODES.view,
      MATERIAL_RECEIPT_PERMISSION_CODES.view,
      MATERIAL_GROUP_PERMISSION_CODES.view,
      MATERIAL_GROUP_PERMISSION_CODES.manage,
      MATERIAL_MODEL_PERMISSION_CODES.view,
      MATERIAL_SPECIFICATION_PERMISSION_CODES.view,
      CUSTODIAN_PERMISSION_CODES.view,
      ACCOUNT_PERMISSION_CODES.externalView,
      WAREHOUSE_PERMISSION_CODES.view,
      'files:file_manager:view',
      ACCOUNT_PERMISSION_CODES.view,
      'system:roles:view',
    ];
    const hasPermission = (permission: string) =>
      allViewPermissions.includes(permission);

    const visiblePaths = PROJECT_MENU_GROUPS.flatMap((group) =>
      group.items
        .filter((item) => canViewMenuItemPath(item.path, hasPermission))
        .map((item) => item.path),
    );

    expect(visiblePaths).toEqual(
      PROJECT_MENU_GROUPS.flatMap((group) =>
        group.items.map((item) => item.path),
      ),
    );
  });
});
