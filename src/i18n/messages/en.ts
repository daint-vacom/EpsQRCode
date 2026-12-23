import { accountMessagesEn } from '@/project/accounts/messages';
import { custodianMessagesEn } from '@/project/custodians/messages';
import { dashboardMessagesEn } from '@/project/dashboard/messages';
import { handoverMessagesEn } from '@/project/handover/messages';
import { materialLabelMessagesEn } from '@/project/material-labels/messages';
import { materialMessagesEn } from '@/project/materials/messages';
import { receiptMessagesEn } from '@/project/receipts/messages';
import { reportMessagesEn } from '@/project/reports/messages';
import { warehouseStockMessagesEn } from '@/project/warehouse-stock/messages';
import { warehouseMessagesEn } from '@/project/warehouses/messages';

/** English translations for the material operations modules. */
export const en: Record<string, string> = {
  'settings.appearance.fields.density': 'Display density',
  'settings.appearance.density.small': 'Compact',
  'settings.appearance.density.medium': 'Medium',
  'settings.appearance.density.large': 'Spacious',
  'common.actions.retry': 'Retry',
  'common.dialogs.closeWithUnsavedTitle': 'Close editor?',
  'common.dialogs.closeWithUnsavedDescription':
    'You have unsaved changes. If you close now, your current changes will be lost.',
  'common.dialogs.unsavedLeaveTitle': 'Leave this page?',
  'common.dialogs.unsavedLeaveDescription':
    'You have unsaved changes. If you leave this page, your current changes will be lost.',
  'common.dialogs.unsavedLeaveConfirm': 'Leave page',
  'common.dialogs.unsavedLeaveCancel': 'Stay',
  'common.spreadsheets.errors.fileType':
    'Choose an Excel file in .xlsx format.',
  'common.spreadsheets.errors.unavailable':
    'Excel processing could not be initialized in this browser.',
  'common.spreadsheets.errors.invalidFile':
    'The Excel file could not be read. Check the .xlsx file and try again.',
  'common.spreadsheets.errors.fileSize':
    'The Excel file exceeds the 20 MB limit.',
  'common.spreadsheets.errors.noWorksheets':
    'The Excel file has no worksheets to process.',
  'common.spreadsheets.errors.rowLimit':
    'The worksheet exceeds the 50,000 row limit.',
  'common.spreadsheets.errors.markersMustShareRow':
    'Mapping markers in the same worksheet must be on the same row.',
  'common.spreadsheets.errors.worksheetMissing':
    'The selected worksheet was not found.',
  'common.spreadsheets.errors.mappingEmpty':
    'No data columns were recognized in the template. Add markers for the fields to export or use standard column headers.',
  'common.spreadsheets.errors.exportLimit':
    'The export exceeds the 50,000 row limit.',
  'common.state.loading': 'Loading',
  'common.actions.loadMore': 'Load more',
  'project.management.filters.mode': 'Filter by',
  'project.management.filters.all': 'All',
  'project.management.filters.relationship': 'By relationship',
  'project.management.filters.relatedToMe': 'Related to me',
  'project.management.filters.needsAction': 'Needs action',
  'project.management.filters.status': 'By status',
  'project.management.filters.active': 'Active',
  'project.management.filters.inactive': 'Inactive',
  'project.management.filters.owner': 'By unit',
  'project.management.filters.scan': 'By scan activity',
  'project.management.filters.result': 'By result',
  'project.management.filters.type': 'By document type',
  'project.management.filters.warehouse': 'By warehouse',
  'project.management.filters.inspection': 'By inspection requirement',
  'project.management.filters.inspectionRequired': 'Inspection required',
  'project.management.filters.inspectionNotRequired': 'No inspection required',
  'project.management.filters.defaultTemplate': 'By default template',
  'project.management.filters.default': 'Default',
  'project.management.filters.notDefault': 'Not default',
  'project.management.filters.dataType': 'By data type',
  'project.management.filters.accountType': 'By account type',
  'common.select.loadingMore': 'Loading more',
  'common.select.loadError': 'Unable to load data',
  'common.select.minSearch': 'Enter at least {count} characters to search',
  'editorTable.selection.toolbar': 'Bulk actions',
  'editorTable.selection.selected': '{count} rows selected',
  'editorTable.selection.clipboardReady': '{count} copied rows are ready',
  'editorTable.selection.copy': 'Duplicate',
  'editorTable.selection.paste': 'Paste',
  'editorTable.selection.delete': 'Delete selected rows',
  'editorTable.selection.edit': 'Bulk edit',
  'editorTable.selection.action': 'Action',
  'editorTable.selection.chooseAction': 'Choose an action',
  'editorTable.selection.apply': 'Apply',
  'editorTable.selection.clear': 'Clear selection',
  ...materialMessagesEn,
  ...materialLabelMessagesEn,
  ...warehouseMessagesEn,
  ...warehouseStockMessagesEn,
  ...accountMessagesEn,
  ...custodianMessagesEn,
  ...dashboardMessagesEn,
  ...receiptMessagesEn,
  ...handoverMessagesEn,
  ...reportMessagesEn,
  'permissions.scopes.selectLabel': 'Scope for {permission}',
  'permissions.scopes.none': 'None',
  'permissions.scopes.team': 'EPS team',
  'permissions.scopes.department': 'Department',
  'permissions.scopes.assignedWarehouses': 'Assigned warehouses',
  'permissions.scopes.all': 'All EPS data',
  'project.navigation.groups.materialManagement': 'Material management',
  'project.navigation.groups.slips': 'Document management',
  'project.navigation.groups.reports': 'Reports',
  'project.navigation.groups.organization': 'Organization management',
  'project.navigation.groups.system': 'System',
  'project.navigation.overview': 'Overview',
  'project.navigation.allMaterials': 'All materials',
  'project.navigation.qrTracking': 'QR tracking',
  'project.navigation.materialsRequiringInspection':
    'Materials requiring safety inspection',
  'project.navigation.safetyInspections': 'Safety inspections',
  'project.navigation.safetyChecklistTemplates': 'Inspection catalog',
  'project.navigation.comingSoon': 'Coming soon',
  'project.navigation.reports': 'Reports',
  'project.navigation.pivotReports': 'Pivot reports',
  'project.navigation.warehouseStock': 'Warehouse stock',
  'project.navigation.handovers': 'Material handovers',
  'project.navigation.warehouses': 'Warehouses',
  'project.navigation.receipts': 'Material intake',
  'project.navigation.epsOrganizations': 'EPS organizations',
  'project.navigation.accounts': 'Accounts',
  'project.navigation.externalOrganizations': 'External organizations',
  'project.navigation.materialModels': 'Material models',
  'project.navigation.materialGroups': 'Material groups',
  'project.navigation.materialSpecifications': 'Technical specifications',
  'project.navigation.files': 'File storage',
  'project.navigation.rolePermissions': 'Permissions',
  'project.navigation.settings': 'Settings',
  'settings.tabs.account': 'Account',
  'settings.tabs.organization': 'Organization',
  'settings.tabs.spreadsheetTemplates': 'Templates',
  'settings.spreadsheetTemplates.title': 'Excel templates',
  'settings.spreadsheetTemplates.materialsImport': 'Import materials',
  'settings.spreadsheetTemplates.materialsExport': 'Export materials',
  'settings.spreadsheetTemplates.safetyInspectionImport':
    'Import safety inspections',
  'settings.spreadsheetTemplates.safetyInspectionExport':
    'Export safety inspections',
  'settings.spreadsheetTemplates.safetyInspectionReport':
    'Safety inspection report',
  'settings.spreadsheetTemplates.chooseFile': 'Choose an .xlsx template',
  'settings.spreadsheetTemplates.addFile': 'Add template',
  'settings.spreadsheetTemplates.downloadFile': 'Download',
  'settings.spreadsheetTemplates.deleteFile': 'Delete',
  'settings.spreadsheetTemplates.cancel': 'Cancel',
  'settings.spreadsheetTemplates.uploading': 'Uploading template',
  'settings.spreadsheetTemplates.downloading': 'Downloading',
  'settings.spreadsheetTemplates.fileHelp':
    'Add multiple .xlsx files for each operation. Maximum size: 20 MB. Uploading a file with the same name replaces the existing copy.',
  'settings.spreadsheetTemplates.defaultTemplate': 'Built-in default template',
  'settings.spreadsheetTemplates.sharedTemplate': 'Shared template',
  'settings.spreadsheetTemplates.saved': 'Excel template saved.',
  'settings.spreadsheetTemplates.deleted': 'Excel template deleted.',
  'settings.spreadsheetTemplates.deleteConfirmTitle': 'Delete Excel template?',
  'settings.spreadsheetTemplates.deleteConfirmDescription':
    '“{name}” will be removed from the template library.',
  'settings.spreadsheetTemplates.loadErrorTitle':
    'Could not load Excel templates',
  'materialGroups.columns.groupShort': 'Material group',
  'materialGroups.fields.parent': 'Parent group',
  'materialGroups.fields.root': 'Root group',
  'materialGroups.fields.recommendedLabelTemplates':
    'Recommended QR label templates',
  'materialGroups.fields.recommendedLabelTemplatesPlaceholder':
    'Select recommended label templates',
  'materialGroups.fields.recommendedLabelTemplatesEmpty':
    'No active label templates available.',
  'materialGroups.fields.defaultLabelTemplate': 'Group default label template',
  'materialGroups.fields.defaultLabelTemplatePlaceholder':
    'No group default (use asset type or inherit)',
  'materialGroups.fields.inheritedLabelTemplatesHint':
    'Inherited from parent group: {templates}',
  'materialGroups.select.placeholder': 'Select a material group',
  'materialGroups.select.search': 'Search by group name or code',
  'materialGroups.select.empty': 'No matching active material groups.',
  'materialGroups.select.expand': 'Expand group {name}',
  'materialGroups.select.collapse': 'Collapse group {name}',
  'materialGroups.errors.hasChildren':
    'This group has child groups. Move or delete them before deleting this group.',
  'materialGroups.tree.title': 'Material group tree',
  'materialGroups.tree.count': '{count} groups',
  'materialGroups.tree.materialCount': '{count} materials',
  'materialGroups.tree.modelCount': '{count} material models',
  'materialGroups.tree.showFilter': 'Show material group tree',
  'materialGroups.tree.hideFilter': 'Hide material group tree',
  'materialGroups.toasts.moved': 'Material group moved.',
  'materialGroups.tabs.general': 'Group information',
  'materialGroups.tabs.technical': 'Technical specifications',
  'materialGroups.tabs.inspection': 'Safety inspections',
  'materialGroups.specifications.tableTitle':
    'Material group technical specifications',
  'materialGroups.errors.loadTitle': 'Could not load material group',
  'materialModels.specifications.groupTableTitle':
    'Technical specifications table: {groupName}',
  'materialModels.specifications.groupTableTitleFallback':
    'Material group technical specifications',
  'materialModels.specifications.groupTableEmpty':
    'This group has no technical specifications.',
  'materialModels.specifications.groupTableUnselected':
    'Select a material group to view inherited specifications.',
  'materialModels.specifications.modelTableTitle':
    'Material model technical specifications',
  'materialModels.fields.externalCodes': 'Linked material codes',
  'materialModels.fields.manufacturer': 'Manufacturer',
  'materialModels.fields.unit': 'Unit of measure',
  'materialModels.fields.unitPriceDefault': 'Default unit price',
  'materialModels.fields.requiresInspection': 'Periodic inspection',
  'materialModels.fields.inspectionInterval': 'Inspection interval',
  'materialModels.fields.inspectionIntervalUnit': 'Inspection interval unit',
  'materialModels.inspectionIntervalUnits.day': 'Days',
  'materialModels.inspectionIntervalUnits.month': 'Months',
  'materialModels.fields.skipInitialInspection': 'Skip initial inspection',
  'materialModels.fields.useGroupSafetyInspectionChecklist':
    'Use the material group inspection checklist',
  'materialModels.tabs.inspection': 'Safety inspections',
  'materialModels.specifications.colorLabel': 'Color name',
  'materialModels.specifications.selection.selectAll':
    'Select all technical specifications',
  'materialModels.specifications.selection.selectRow':
    'Select specification {name}',
  'materialModels.specifications.selection.toolbar':
    'Technical specification actions',
  'materialModels.specifications.selection.selected':
    '{count} specifications selected',
  'materialModels.specifications.selection.copy':
    'Copy technical specifications',
  'materialModels.specifications.selection.delete': 'Delete selected rows',
  'materialModels.specifications.selection.pasteCount':
    'Paste {count} copied specifications',
  'materialModels.specifications.selection.moreActions':
    'Open specification menu',
  'materialModels.specifications.selection.clear': 'Clear selection',
  'materialModels.specifications.selection.copyError':
    'Could not copy the selected specifications.',
  'materialModels.specifications.selection.copied':
    'Copied {count} technical specifications.',
  'materialModels.specifications.selection.pasted':
    'Added {count} technical specifications.',
  'materialModels.specifications.selection.deleted':
    'Deleted {count} technical specifications.',
  'materialModels.specifications.selection.deletedMaterial':
    'Deleted {count} specifications from this material.',
  'materialModels.specifications.boolean.yes': 'Yes',
  'materialModels.specifications.boolean.no': 'No',
  'materialModels.specifications.inheritedBadge': 'From group',
  'materialModels.specifications.overriddenBadge': 'Overridden',
  'materialModels.specifications.customBadge': 'Custom field',
  'materialModels.specifications.resetToGroupDefault':
    'Restore group default value',
  'materialModels.specifications.duplicateNameError':
    'Specification name "{name}" is duplicated.',
  'materialModels.filters.searchPlaceholder': 'Search by model code or name',
  'materialModels.empty.search': 'No matching material models found.',
  'materialModels.select.placeholder': 'Select a material model',
};
