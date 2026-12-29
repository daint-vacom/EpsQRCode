import { ROUTES } from '@/constants/routes';
import { exampleRoutes } from '@/examples/example-routes';
import { LoginPage } from '@/features/auth/pages/login-page';
import { Layout1Page } from '@/pages/layout-1/page';
import { Layout2Page } from '@/pages/layout-2/page';
import { Layout3Page } from '@/pages/layout-3/page';
import { Layout4Page } from '@/pages/layout-4/page';
import { Layout5Page } from '@/pages/layout-5/page';
import { Layout6Page } from '@/pages/layout-6/page';
import { Layout7Page } from '@/pages/layout-7/page';
import { Layout8Page } from '@/pages/layout-8/page';
import { Layout9Page } from '@/pages/layout-9/page';
import { Layout10Page } from '@/pages/layout-10/page';
import { Layout11Page } from '@/pages/layout-11/page';
import { Layout12Page } from '@/pages/layout-12/page';
import { Layout13Page } from '@/pages/layout-13/page';
import { Layout14Page } from '@/pages/layout-14/page';
import { Layout15Page } from '@/pages/layout-15/page';
import { Layout16Page } from '@/pages/layout-16/page';
import { Layout17Page } from '@/pages/layout-17/page';
import { Layout18Page } from '@/pages/layout-18/page';
import { Layout19Page } from '@/pages/layout-19/page';
import { Layout20Page } from '@/pages/layout-20/page';
import { Layout21Page } from '@/pages/layout-21/page';
import { Layout22Page } from '@/pages/layout-22/page';
import { Layout23Page } from '@/pages/layout-23/page';
import { Layout24Page } from '@/pages/layout-24/page';
import { Layout25Page } from '@/pages/layout-25/page';
import { Layout26Page } from '@/pages/layout-26/page';
import { Layout27Page } from '@/pages/layout-27/page';
import { Layout28Page } from '@/pages/layout-28/page';
import { Layout29Page } from '@/pages/layout-29/page';
import { Layout30Page } from '@/pages/layout-30/page';
import { Layout31Page } from '@/pages/layout-31/page';
import { Layout32Page } from '@/pages/layout-32/page';
import { Layout33Page } from '@/pages/layout-33/page';
import { Layout34Page } from '@/pages/layout-34/page';
import { Layout35Page } from '@/pages/layout-35/page';
import { Layout36Page } from '@/pages/layout-36/page';
import { Layout37Page } from '@/pages/layout-37/page';
import { Layout38Page } from '@/pages/layout-38/page';
import { Layout39Page } from '@/pages/layout-39/page';
import { NotFoundPage } from '@/pages/not-found/page';
import { AccountsPage } from '@/project/accounts/pages/accounts-page';
import { ExternalOrganizationsPage } from '@/project/accounts/pages/external-organizations-page';
import { EpsOrganizationsPage } from '@/project/custodians/pages/eps-organizations-page';
import { ProjectDashboardPage } from '@/project/dashboard/pages/project-dashboard-page';
import { FileManagerPage } from '@/project/files/pages/file-manager-page';
import { HANDOVER_PERMISSION_CODES } from '@/project/handover/model/handover-permissions';
import { HandoverEditorPage } from '@/project/handover/pages/handover-editor-page';
import { HandoverQrScanPage } from '@/project/handover/pages/handover-qr-scan-page';
import { HandoversPage } from '@/project/handover/pages/handovers-page';
import {
  MENU_VIEW_PERMISSIONS,
  ProjectMainLayout,
} from '@/project/layout/project-main-layout';
import { MATERIAL_GROUP_PERMISSION_CODES } from '@/project/material-groups/model/material-group-permissions';
import { MaterialGroupsPage } from '@/project/material-groups/pages/material-groups-page';
import { MATERIAL_LABEL_TEMPLATE_MANAGE_PERMISSIONS } from '@/project/material-labels/model/material-label-template';
import { MaterialLabelPrintPage } from '@/project/material-labels/pages/material-label-print-page';
import { MaterialLabelTemplateEditorPage } from '@/project/material-labels/pages/material-label-template-editor-page';
import { MaterialLabelTemplatesPage } from '@/project/material-labels/pages/material-label-templates-page';
import { MATERIAL_MODEL_PERMISSION_CODES } from '@/project/material-models/model/material-model-permissions';
import { MaterialModelEditorPage } from '@/project/material-models/pages/material-model-editor-page';
import { MaterialModelsPage } from '@/project/material-models/pages/material-models-page';
import { MaterialSafetyInspectionCreatePage } from '@/project/material-safety-inspections/pages/material-safety-inspection-create-page';
import { MaterialSafetyInspectionDetailPage } from '@/project/material-safety-inspections/pages/material-safety-inspection-detail-page';
import { MaterialsRequiringSafetyInspectionPage } from '@/project/material-safety-inspections/pages/materials-requiring-safety-inspection-page';
import { SafetyInspectionChecklistTemplatesPage } from '@/project/material-safety-inspections/pages/safety-inspection-checklist-templates-page';
import { SafetyInspectionsPage } from '@/project/material-safety-inspections/pages/safety-inspections-page';
import { MaterialSpecificationsPage } from '@/project/material-specifications/pages/material-specifications-page';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import { MaterialEditorPage } from '@/project/materials/pages/material-editor-page';
import { MaterialListPage } from '@/project/materials/pages/material-list-page';
import { MaterialPublicAccessPage } from '@/project/materials/pages/material-public-detail-page';
import { MaterialQrTrackingPage } from '@/project/materials/pages/material-qr-tracking-page';
import { DataConfigurationPage } from '@/project/pages/data-configuration-page';
import { RolePermissionsPage } from '@/project/pages/role-permissions-page';
import { ProjectSettingsPage } from '@/project/pages/settings-page';
import { TagsPage } from '@/project/pages/tags-page';
import { MATERIAL_RECEIPT_PERMISSION_CODES } from '@/project/receipts/model/material-receipt';
import { MaterialReceiptEditorPage } from '@/project/receipts/pages/material-receipt-editor-page';
import { MaterialReceiptsPage } from '@/project/receipts/pages/material-receipts-page';
import { DuplicateLinkedCodesReportPage } from '@/project/reports/pages/duplicate-linked-codes-report-page';
import { PivotReportPage } from '@/project/reports/pages/pivot-report-page';
import { ReportsPage } from '@/project/reports/pages/reports-page';
import { WarehouseStockPage } from '@/project/warehouse-stock/pages/warehouse-stock-page';
import { WarehousesPage } from '@/project/warehouses/pages/warehouses-page';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { DetailEntryLayout } from '@/components/layouts/detail-entry-layout';
import { Layout1 } from '@/components/layouts/layout-1';
import { Layout2 } from '@/components/layouts/layout-2';
import { Layout3 } from '@/components/layouts/layout-3';
import { Layout4 } from '@/components/layouts/layout-4';
import { Layout5 } from '@/components/layouts/layout-5';
import { Layout6 } from '@/components/layouts/layout-6';
import { Layout7 } from '@/components/layouts/layout-7';
import { Layout8 } from '@/components/layouts/layout-8';
import { Layout9 } from '@/components/layouts/layout-9';
import { Layout10 } from '@/components/layouts/layout-10';
import { Layout11 } from '@/components/layouts/layout-11';
import { Layout12 } from '@/components/layouts/layout-12';
import { Layout13 } from '@/components/layouts/layout-13';
import { Layout14 } from '@/components/layouts/layout-14';
import { Layout15 } from '@/components/layouts/layout-15';
import { Layout16 } from '@/components/layouts/layout-16';
import { Layout17 } from '@/components/layouts/layout-17';
import { Layout18 } from '@/components/layouts/layout-18';
import { Layout19 } from '@/components/layouts/layout-19';
import { Layout20 } from '@/components/layouts/layout-20';
import { Layout21 } from '@/components/layouts/layout-21';
import { Layout22 } from '@/components/layouts/layout-22';
import { Layout23 } from '@/components/layouts/layout-23';
import { Layout24 } from '@/components/layouts/layout-24';
import { Layout25 } from '@/components/layouts/layout-25';
import { Layout26 } from '@/components/layouts/layout-26';
import { Layout27 } from '@/components/layouts/layout-27';
import { Layout28 } from '@/components/layouts/layout-28';
import { Layout29 } from '@/components/layouts/layout-29';
import { Layout30 } from '@/components/layouts/layout-30';
import { Layout31 } from '@/components/layouts/layout-31';
import { Layout32 } from '@/components/layouts/layout-32';
import { Layout33 } from '@/components/layouts/layout-33';
import { Layout34 } from '@/components/layouts/layout-34';
import { Layout35 } from '@/components/layouts/layout-35';
import { Layout36 } from '@/components/layouts/layout-36';
import { Layout37 } from '@/components/layouts/layout-37';
import { Layout38 } from '@/components/layouts/layout-38';
import { Layout39 } from '@/components/layouts/layout-39';
import { ProtectedRoute } from './protected-route';
import { RequireRoutePermission } from './require-route-permission';

function LegacyMaterialRouteRedirect() {
  const { pathname, search, hash } = useLocation();
  const nextPath = pathname.replace(/^\/vat-tu(?=\/|$)/, '/thiet-bi');
  return <Navigate to={`${nextPath}${search}${hash}`} replace />;
}

export function AppRoutingSetup() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/vat-tu" element={<LegacyMaterialRouteRedirect />} />
      <Route path="/vat-tu/*" element={<LegacyMaterialRouteRedirect />} />
      <Route
        path={ROUTES.PROJECT.MATERIAL_DETAIL}
        element={<MaterialPublicAccessPage />}
      />
      <Route element={<Layout1 />}>
        <Route path="/layout-1" element={<Layout1Page />} />
        <Route path="/layout-1/dark-sidebar" element={<Layout1Page />} />
      </Route>
      <Route element={<Layout2 />}>
        <Route path="/layout-2" element={<Layout2Page />} />
      </Route>
      <Route element={<Layout3 />}>
        <Route path="/layout-3" element={<Layout3Page />} />
      </Route>
      <Route element={<Layout4 />}>
        <Route path="/layout-4" element={<Layout4Page />} />
      </Route>
      <Route element={<Layout5 />}>
        <Route path="/layout-5" element={<Layout5Page />} />
      </Route>
      <Route element={<Layout6 />}>
        <Route path="/layout-6" element={<Layout6Page />} />
      </Route>
      <Route element={<Layout7 />}>
        <Route path="/layout-7" element={<Layout7Page />} />
      </Route>
      <Route element={<Layout8 />}>
        <Route path="/layout-8" element={<Layout8Page />} />
      </Route>
      <Route element={<Layout9 />}>
        <Route path="/layout-9" element={<Layout9Page />} />
      </Route>
      <Route element={<Layout10 />}>
        <Route path="/layout-10" element={<Layout10Page />} />
      </Route>
      <Route element={<Layout11 />}>
        <Route path="/layout-11" element={<Layout11Page />} />
      </Route>
      <Route element={<Layout12 />}>
        <Route path="/layout-12" element={<Layout12Page />} />
      </Route>
      <Route element={<Layout13 />}>
        <Route path="/layout-13" element={<Layout13Page />} />
      </Route>
      <Route element={<Layout14 />}>
        <Route path="/layout-14" element={<Layout14Page />} />
      </Route>
      <Route element={<Layout15 />}>
        <Route path="/layout-15" element={<Layout15Page />} />
      </Route>
      <Route element={<Layout16 />}>
        <Route path="/layout-16" element={<Layout16Page />} />
      </Route>
      <Route element={<Layout17 />}>
        <Route path="/layout-17" element={<Layout17Page />} />
      </Route>
      <Route element={<Layout18 />}>
        <Route path="/layout-18" element={<Layout18Page />} />
      </Route>
      <Route element={<Layout19 />}>
        <Route path="/layout-19" element={<Layout19Page />} />
      </Route>
      <Route element={<Layout20 />}>
        <Route path="/layout-20" element={<Layout20Page />} />
      </Route>
      <Route element={<Layout21 />}>
        <Route path="/layout-21" element={<Layout21Page />} />
      </Route>
      <Route element={<Layout22 />}>
        <Route path="/layout-22" element={<Layout22Page />} />
      </Route>
      <Route element={<Layout23 />}>
        <Route path="/layout-23" element={<Layout23Page />} />
      </Route>
      <Route element={<Layout24 />}>
        <Route path="/layout-24" element={<Layout24Page />} />
      </Route>
      <Route element={<Layout25 />}>
        <Route path="/layout-25" element={<Layout25Page />} />
      </Route>
      <Route element={<Layout26 />}>
        <Route path="/layout-26" element={<Layout26Page />} />
      </Route>
      <Route element={<Layout27 />}>
        <Route path="/layout-27" element={<Layout27Page />} />
      </Route>
      <Route element={<Layout28 />}>
        <Route path="/layout-28" element={<Layout28Page />} />
      </Route>
      <Route element={<Layout29 />}>
        <Route path="/layout-29" element={<Layout29Page />} />
      </Route>
      <Route element={<Layout30 />}>
        <Route path="/layout-30" element={<Layout30Page />} />
      </Route>
      <Route element={<Layout31 />}>
        <Route path="/layout-31" element={<Layout31Page />} />
      </Route>
      <Route element={<Layout32 />}>
        <Route path="/layout-32" element={<Layout32Page />} />
      </Route>
      <Route element={<Layout33 />}>
        <Route path="/layout-33" element={<Layout33Page />} />
      </Route>
      <Route element={<Layout34 />}>
        <Route path="/layout-34" element={<Layout34Page />} />
      </Route>
      <Route element={<Layout35 />}>
        <Route path="/layout-35" element={<Layout35Page />} />
      </Route>
      <Route element={<Layout36 />}>
        <Route path="/layout-36" element={<Layout36Page />} />
      </Route>
      <Route element={<Layout37 />}>
        <Route path="/layout-37" element={<Layout37Page />} />
      </Route>
      <Route element={<Layout38 />}>
        <Route path="/layout-38" element={<Layout38Page />} />
      </Route>
      <Route element={<Layout39 />}>
        <Route path="/layout-39" element={<Layout39Page />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<ProjectMainLayout />}>
          <Route
            path={ROUTES.PROJECT.MATERIALS}
            element={
              <RequireRoutePermission
                permissions={MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.MATERIALS]}
              >
                <MaterialListPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.WAREHOUSE_STOCK}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.WAREHOUSE_STOCK]
                }
              >
                <WarehouseStockPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[
                    ROUTES.PROJECT.MATERIALS_REQUIRING_INSPECTION
                  ]
                }
              >
                <MaterialsRequiringSafetyInspectionPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.SAFETY_INSPECTIONS}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.SAFETY_INSPECTIONS]
                }
              >
                <SafetyInspectionsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.SAFETY_INSPECTION_CATALOG}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[
                    ROUTES.PROJECT.SAFETY_INSPECTION_CATALOG
                  ]
                }
              >
                <SafetyInspectionChecklistTemplatesPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_QR_TRACKING}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.MATERIAL_QR_TRACKING]
                }
              >
                <MaterialQrTrackingPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_LABEL_TEMPLATES}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.MATERIAL_LABEL_TEMPLATES]
                }
              >
                <MaterialLabelTemplatesPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.HANDOVERS}
            element={
              <RequireRoutePermission
                permissions={MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.HANDOVERS]}
              >
                <HandoversPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.REPORTS}
            element={
              <RequireRoutePermission
                permissions={MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.REPORTS]}
              >
                <ReportsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.PIVOT_REPORTS}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.PIVOT_REPORTS]
                }
              >
                <PivotReportPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.DUPLICATE_LINKED_CODES_REPORT}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[
                    ROUTES.PROJECT.DUPLICATE_LINKED_CODES_REPORT
                  ]
                }
              >
                <DuplicateLinkedCodesReportPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.WAREHOUSES}
            element={
              <RequireRoutePermission
                permissions={MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.WAREHOUSES]}
              >
                <WarehousesPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.RECEIPTS}
            element={
              <RequireRoutePermission
                permissions={MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.RECEIPTS]}
              >
                <MaterialReceiptsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.CUSTODIANS}
            element={<Navigate to={ROUTES.PROJECT.EPS_ORGANIZATIONS} replace />}
          />
          <Route
            path={ROUTES.PROJECT.EPS_ORGANIZATIONS}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.EPS_ORGANIZATIONS]
                }
              >
                <EpsOrganizationsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.HOME}
            element={
              <RequireRoutePermission
                permissions={MENU_VIEW_PERMISSIONS[ROUTES.HOME]}
              >
                <ProjectDashboardPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.ACCOUNTS}
            element={
              <RequireRoutePermission
                permissions={MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.ACCOUNTS]}
              >
                <AccountsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.EXTERNAL_ORGANIZATIONS}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.EXTERNAL_ORGANIZATIONS]
                }
              >
                <ExternalOrganizationsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_GROUPS}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.MATERIAL_GROUPS]
                }
              >
                <MaterialGroupsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_MODELS}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.MATERIAL_MODELS]
                }
              >
                <MaterialModelsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_SPECIFICATIONS}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.MATERIAL_SPECIFICATIONS]
                }
              >
                <MaterialSpecificationsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.FILES}
            element={
              <RequireRoutePermission
                permissions={MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.FILES]}
              >
                <FileManagerPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.ROLE_PERMISSIONS}
            element={
              <RequireRoutePermission
                permissions={
                  MENU_VIEW_PERMISSIONS[ROUTES.PROJECT.ROLE_PERMISSIONS]
                }
              >
                <RolePermissionsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.DATA_CONFIGURATION}
            element={
              <RequireRoutePermission
                permissions={['organization:custom-field:view']}
              >
                <DataConfigurationPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.TAGS}
            element={
              <RequireRoutePermission
                permissions={[
                  'system:tag:create',
                  'system:tag:update',
                  'system:tag:delete',
                ]}
              >
                <TagsPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.SETTINGS}
            element={<ProjectSettingsPage />}
          />
        </Route>
        <Route element={<DetailEntryLayout />}>
          <Route
            path={ROUTES.PROJECT.MATERIAL_LABEL_PRINT}
            element={
              <RequireRoutePermission
                permissions={[MATERIAL_PERMISSION_CODES.view]}
              >
                <MaterialLabelPrintPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_LABEL_TEMPLATE_CREATE}
            element={
              <RequireRoutePermission
                permissions={MATERIAL_LABEL_TEMPLATE_MANAGE_PERMISSIONS}
              >
                <MaterialLabelTemplateEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_LABEL_TEMPLATE_EDIT}
            element={
              <RequireRoutePermission
                permissions={MATERIAL_LABEL_TEMPLATE_MANAGE_PERMISSIONS}
              >
                <MaterialLabelTemplateEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.HANDOVER_CREATE}
            element={
              <RequireRoutePermission
                permissions={[HANDOVER_PERMISSION_CODES.manage]}
              >
                <HandoverEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.HANDOVER_EDIT}
            element={
              <RequireRoutePermission
                permissions={[HANDOVER_PERMISSION_CODES.manage]}
              >
                <HandoverEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.HANDOVER_QR_SCAN}
            element={
              <RequireRoutePermission
                permissions={[HANDOVER_PERMISSION_CODES.manage]}
              >
                <HandoverQrScanPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.HANDOVER_DETAIL}
            element={
              <RequireRoutePermission
                permissions={[HANDOVER_PERMISSION_CODES.view]}
              >
                <HandoverEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_CREATE}
            element={
              <RequireRoutePermission
                permissions={[MATERIAL_PERMISSION_CODES.manage]}
              >
                <MaterialEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_EDIT}
            element={
              <RequireRoutePermission
                permissions={[MATERIAL_PERMISSION_CODES.manage]}
              >
                <MaterialEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_SAFETY_INSPECTION_CREATE}
            element={
              <RequireRoutePermission
                permissions={[MATERIAL_PERMISSION_CODES.manage]}
              >
                <MaterialSafetyInspectionCreatePage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_SAFETY_INSPECTION_DETAIL}
            element={
              <RequireRoutePermission
                permissions={[MATERIAL_PERMISSION_CODES.view]}
              >
                <MaterialSafetyInspectionDetailPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_MODEL_CREATE}
            element={
              <RequireRoutePermission
                permissions={[
                  MATERIAL_MODEL_PERMISSION_CODES.manage,
                  MATERIAL_GROUP_PERMISSION_CODES.manage,
                ]}
              >
                <MaterialModelEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.MATERIAL_MODEL_EDIT}
            element={
              <RequireRoutePermission
                permissions={[
                  MATERIAL_MODEL_PERMISSION_CODES.manage,
                  MATERIAL_GROUP_PERMISSION_CODES.manage,
                ]}
              >
                <MaterialModelEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.RECEIPT_CREATE}
            element={
              <RequireRoutePermission
                permissions={[MATERIAL_RECEIPT_PERMISSION_CODES.manage]}
              >
                <MaterialReceiptEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.RECEIPT_EDIT}
            element={
              <RequireRoutePermission
                permissions={[MATERIAL_RECEIPT_PERMISSION_CODES.manage]}
              >
                <MaterialReceiptEditorPage />
              </RequireRoutePermission>
            }
          />
          <Route
            path={ROUTES.PROJECT.RECEIPT_DETAIL}
            element={
              <RequireRoutePermission
                permissions={[MATERIAL_RECEIPT_PERMISSION_CODES.view]}
              >
                <MaterialReceiptEditorPage />
              </RequireRoutePermission>
            }
          />
        </Route>
      </Route>
      {exampleRoutes}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
