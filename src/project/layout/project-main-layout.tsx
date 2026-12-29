import { ROUTES } from '@/constants/routes';
import { ACCOUNT_PERMISSION_CODES } from '@/project/accounts/model/account';
import { HANDOVER_PERMISSION_CODES } from '@/project/handover/model/handover-permissions';
import { MATERIAL_GROUP_PERMISSION_CODES } from '@/project/material-groups/model/material-group-permissions';
import { MATERIAL_LABEL_TEMPLATE_MANAGE_PERMISSIONS } from '@/project/material-labels/model/material-label-template';
import { MATERIAL_MODEL_PERMISSION_CODES } from '@/project/material-models/model/material-model-permissions';
import { SAFETY_INSPECTION_CHECKLIST_TEMPLATE_MANAGE_PERMISSIONS } from '@/project/material-safety-inspections/model/safety-inspection-checklist-template';
import { MATERIAL_SPECIFICATION_PERMISSION_CODES } from '@/project/material-specifications/model/material-specification-permissions';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import { MATERIAL_RECEIPT_PERMISSION_CODES } from '@/project/receipts/model/material-receipt';
import { WAREHOUSE_PERMISSION_CODES } from '@/project/warehouses/model/warehouse';
import { useTheme } from 'next-themes';
import { useIntl } from 'react-intl';
import { useLocation } from 'react-router-dom';
import { PROJECT_MENU_GROUPS } from '@/config/project-menu.config';
import { useAppSettings } from '@/providers/app-settings-provider';
import { useUser } from '@/providers/user-provider';
import { MainLayout } from '@/components/layouts/main-layout';
import { useMyPendingDocumentCounts } from './use-my-pending-document-counts';

export const MENU_VIEW_PERMISSIONS: Readonly<
  Record<string, readonly string[]>
> = {
  [ROUTES.HOME]: [
    MATERIAL_PERMISSION_CODES.view,
    HANDOVER_PERMISSION_CODES.view,
    MATERIAL_RECEIPT_PERMISSION_CODES.view,
  ],
  [ROUTES.PROJECT.REPORTS]: [MATERIAL_PERMISSION_CODES.view],
  [ROUTES.PROJECT.PIVOT_REPORTS]: [MATERIAL_PERMISSION_CODES.view],
  [ROUTES.PROJECT.DUPLICATE_LINKED_CODES_REPORT]: [
    MATERIAL_PERMISSION_CODES.view,
    MATERIAL_MODEL_PERMISSION_CODES.view,
  ],
  [ROUTES.PROJECT.MATERIALS]: [MATERIAL_PERMISSION_CODES.view],
  [ROUTES.PROJECT.MATERIAL_QR_TRACKING]: [MATERIAL_PERMISSION_CODES.view],
  [ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION]: [
    MATERIAL_PERMISSION_CODES.view,
  ],
  [ROUTES.PROJECT.WAREHOUSE_STOCK]: [
    WAREHOUSE_PERMISSION_CODES.view,
    MATERIAL_RECEIPT_PERMISSION_CODES.view,
  ],
  [ROUTES.PROJECT.SAFETY_INSPECTIONS]: [MATERIAL_PERMISSION_CODES.view],
  [ROUTES.PROJECT.HANDOVERS]: [HANDOVER_PERMISSION_CODES.view],
  [ROUTES.PROJECT.RECEIPTS]: [MATERIAL_RECEIPT_PERMISSION_CODES.view],
  [ROUTES.PROJECT.MATERIAL_GROUPS]: [MATERIAL_GROUP_PERMISSION_CODES.view],
  [ROUTES.PROJECT.MATERIAL_MODELS]: [MATERIAL_MODEL_PERMISSION_CODES.view],
  [ROUTES.PROJECT.MATERIAL_LABEL_TEMPLATES]:
    MATERIAL_LABEL_TEMPLATE_MANAGE_PERMISSIONS,
  [ROUTES.PROJECT.SAFETY_INSPECTION_CATALOG]:
    SAFETY_INSPECTION_CHECKLIST_TEMPLATE_MANAGE_PERMISSIONS,
  [ROUTES.PROJECT.MATERIAL_SPECIFICATIONS]: [
    MATERIAL_SPECIFICATION_PERMISSION_CODES.view,
  ],
  [ROUTES.PROJECT.EPS_ORGANIZATIONS]: [
    MATERIAL_GROUP_PERMISSION_CODES.manage,
    MATERIAL_MODEL_PERMISSION_CODES.manage,
  ],
  [ROUTES.PROJECT.EXTERNAL_ORGANIZATIONS]: [
    ACCOUNT_PERMISSION_CODES.externalView,
  ],
  [ROUTES.PROJECT.WAREHOUSES]: [WAREHOUSE_PERMISSION_CODES.view],
  [ROUTES.PROJECT.FILES]: ['files:file_manager:view'],
  [ROUTES.PROJECT.ACCOUNTS]: [ACCOUNT_PERMISSION_CODES.view],
  [ROUTES.PROJECT.ROLE_PERMISSIONS]: ['system:roles:view'],
};

export function canViewMenuItemPath(
  path: string | undefined,
  hasPermission: (permission: string) => boolean,
): boolean {
  if (!path) return true;
  const requiredPermissions = MENU_VIEW_PERMISSIONS[path];
  if (!requiredPermissions) return true;
  return requiredPermissions.some(hasPermission);
}

export function ProjectMainLayout() {
  const { hasPermission } = useUser();
  const { data: counts } = useMyPendingDocumentCounts();
  const badges: Record<string, number | undefined> = {
    [ROUTES.PROJECT.SAFETY_INSPECTIONS]: counts?.safetyInspections,
    [ROUTES.PROJECT.HANDOVERS]: counts?.handovers,
    [ROUTES.PROJECT.RECEIPTS]: counts?.materialReceipts,
  };
  const intl = useIntl();
  const { pathname } = useLocation();
  const { appearance } = useAppSettings();
  const { resolvedTheme } = useTheme();
  const sidebarTheme =
    appearance.sidebarTheme === 'theme'
      ? resolvedTheme === 'dark'
        ? 'dark'
        : 'light'
      : appearance.sidebarTheme;
  const menuGroups = PROJECT_MENU_GROUPS.map((group) => ({
    ...group,
    title: group.titleMessageId
      ? intl.formatMessage({ id: group.titleMessageId })
      : group.title,
    items: group.items
      .filter((item) => canViewMenuItemPath(item.path, hasPermission))
      .map((item) =>
        item.labelMessageId
          ? {
              ...item,
              label: intl.formatMessage({ id: item.labelMessageId }),
            }
          : item,
      ),
  })).filter((group) => group.items.length > 0);
  for (const group of menuGroups) {
    group.items = group.items.map((item) => {
      const count = item.path ? badges[item.path] : undefined;
      return count ? { ...item, badge: count } : item;
    });
  }
  const menuItems = menuGroups.flatMap((group) => group.items);
  const activeItem = menuItems.find((item) => item.path === pathname);
  const breadcrumbCurrent = activeItem?.label ?? 'Quản lý thiết bị';

  return (
    <>
      <MainLayout
        shell={{
          menuGroups,
          homePath: ROUTES.HOME,
          brandName: 'Quản Lý Thiết Bị QR Code',
          headerTitle: 'Quản Lý Thiết Bị QR Code',
          secondarySidebarVariant: sidebarTheme,
          headerVariant: sidebarTheme,
          breadcrumbRootLabel: 'Tổng quan',
          breadcrumbRootPath: ROUTES.HOME,
          breadcrumbCurrent:
            pathname === ROUTES.HOME ? 'Tổng quan' : breadcrumbCurrent,
        }}
      />
    </>
  );
}
