import { useEffect, useState } from 'react';
import { MaterialSpecificationDataTypeIcon } from '@/project/material-specifications/components/material-specification-data-type-icon';
import { useMaterialSpecificationsQuery } from '@/project/material-specifications/hooks/use-material-specifications';
import {
  materialSpecificationDataTypeSchema,
  type MaterialSpecificationDataType,
} from '@/project/material-specifications/model/material-specification';
import { ChevronDown, ListMinus, ListPlus, Trash2 } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Switch } from '@/components/ui/switch';
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { MaterialModelSpecificationValues } from '../forms/material-model-specification-values';
import type {
  MaterialModelFormValues,
  MaterialModelSpecification,
} from '../model/material-model';
import { convertMaterialModelSpecificationValues } from '../model/material-model-specification-conversion';
import { MaterialModelSpecificationsEditorTable } from './material-model-specifications-editor-table.generated';
import {
  MaterialSpecificationsEditorTableRow,
  MaterialSpecificationsEditorTableView,
} from './material-specifications-editor-table-view';

const specificationTypes = materialSpecificationDataTypeSchema.options;

type MaterialModeProps = {
  mode: 'material';
  readOnly?: boolean;
  publicVisibilityDisabled?: boolean;
  specifications: MaterialModelSpecification[] | null;
  customSpecifications?: MaterialModelSpecification[];
  existingCustomSpecificationIds?: ReadonlySet<string>;
  onCustomSpecificationsChange?: (
    customSpecifications: MaterialModelSpecification[],
  ) => void;
  values: Record<string, string[]>;
  valueLabels: Record<string, string[]>;
  publicSettings: Record<string, boolean>;
  onPublicSettingsChange: (settings: Record<string, boolean>) => void;
  onChange: (values: Record<string, string[]>) => void;
  onValueLabelsChange: (labels: Record<string, string[]>) => void;
  onRemoveSpecifications: (ids: string[]) => void;
};

type ModelModeProps = {
  mode: 'model';
  form: UseFormReturn<MaterialModelFormValues>;
  publicVisibilityDisabled?: boolean;
  title?: string;
  allowClipboard?: boolean;
};

export function MaterialSpecificationsTable(
  props: MaterialModeProps | ModelModeProps,
) {
  if (props.mode === 'model') {
    return (
      <MaterialModelSpecificationsEditorTable
        form={props.form}
        publicVisibilityDisabled={props.publicVisibilityDisabled}
        tableTitle={props.title}
        allowClipboard={props.allowClipboard}
      />
    );
  }

  return <MaterialSpecificationsMaterialMode {...props} />;
}

function MaterialSpecificationsMaterialMode({
  specifications,
  customSpecifications = [],
  existingCustomSpecificationIds,
  onCustomSpecificationsChange,
  values,
  valueLabels,
  onChange,
  onValueLabelsChange,
  publicSettings,
  onPublicSettingsChange,
  publicVisibilityDisabled,
  onRemoveSpecifications,
  readOnly = false,
}: Omit<MaterialModeProps, 'mode'>) {
  const intl = useIntl();
  const [editableRows, setEditableRows] = useState<Record<string, boolean>>({});
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [selectionAction, setSelectionAction] = useState('delete');
  const canManageCustom = Boolean(
    onCustomSpecificationsChange && specifications !== null && !readOnly,
  );
  const catalogQuery = useMaterialSpecificationsQuery(canManageCustom);
  const catalogByName = new Map(
    (catalogQuery.data ?? []).map((item) => [
      `${item.dataType}:${item.name.trim().toLocaleLowerCase('vi')}`,
      item,
    ]),
  );
  const configuredSpecifications = (specifications ?? []).map(
    (specification) => ({
      ...specification,
      values: specification.values.filter((value) => value.trim().length > 0),
    }),
  );
  const allRowIds = [
    ...configuredSpecifications.map((specification) => specification.id),
    ...customSpecifications.map((specification) => specification.id),
  ];
  const totalCount = allRowIds.length;
  const selectedRowIds = new Set(selectedRows);
  const selectedCount = allRowIds.filter((id) => selectedRowIds.has(id)).length;
  const allSelected = totalCount > 0 && selectedCount === totalCount;
  const someSelected = selectedCount > 0 && !allSelected;

  useEffect(() => {
    const specificationIds = new Set([
      ...(specifications ?? []).map((specification) => specification.id),
      ...customSpecifications.map((specification) => specification.id),
    ]);
    setSelectedRows((current) => {
      const next = current.filter((id) => specificationIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [specifications, customSpecifications]);

  if (readOnly) {
    return (
      <MaterialSpecificationsReadOnlyTable
        specifications={specifications}
        customSpecifications={customSpecifications}
        values={values}
        valueLabels={valueLabels}
        publicSettings={publicSettings}
      />
    );
  }

  const updateCustomSpecification = (
    specId: string,
    patch: Partial<MaterialModelSpecification>,
  ) => {
    if (!onCustomSpecificationsChange) return;
    onCustomSpecificationsChange(
      customSpecifications.map((item) =>
        item.id === specId ? { ...item, ...patch } : item,
      ),
    );
  };

  const removeCustomSpecifications = (ids: string[]) => {
    if (!onCustomSpecificationsChange || ids.length === 0) return;
    const removedSet = new Set(ids);
    onCustomSpecificationsChange(
      customSpecifications.filter((item) => !removedSet.has(item.id)),
    );
    const nextPublicSettings = { ...publicSettings };
    const nextValues = { ...values };
    const nextLabels = { ...valueLabels };
    let changedSettings = false;
    let changedValues = false;
    let changedLabels = false;
    for (const removedId of ids) {
      if (Object.prototype.hasOwnProperty.call(nextPublicSettings, removedId)) {
        delete nextPublicSettings[removedId];
        changedSettings = true;
      }
      if (Object.prototype.hasOwnProperty.call(nextValues, removedId)) {
        delete nextValues[removedId];
        changedValues = true;
      }
      if (Object.prototype.hasOwnProperty.call(nextLabels, removedId)) {
        delete nextLabels[removedId];
        changedLabels = true;
      }
    }
    if (changedSettings) onPublicSettingsChange(nextPublicSettings);
    if (changedValues) onChange(nextValues);
    if (changedLabels) onValueLabelsChange(nextLabels);
  };

  const handleAddCustomSpecification = () => {
    if (!onCustomSpecificationsChange) return;
    const id = crypto.randomUUID();
    const newSpecification: MaterialModelSpecification = {
      id,
      name: '',
      dataType: 'text',
      isList: false,
      isPublic: false,
      values: [],
      valueLabels: [],
    };
    onCustomSpecificationsChange([...customSpecifications, newSpecification]);
    onPublicSettingsChange({
      ...publicSettings,
      [id]: false,
    });
  };

  const handleApplySelectionAction = (action: string) => {
    if (action === 'delete') {
      const deletedInheritedIds = configuredSpecifications
        .filter((specification) => selectedRowIds.has(specification.id))
        .map((specification) => specification.id);
      const deletedCustomIds = customSpecifications
        .filter((specification) => selectedRowIds.has(specification.id))
        .map((specification) => specification.id);
      const totalDeleted = deletedInheritedIds.length + deletedCustomIds.length;
      if (totalDeleted === 0) return;
      if (deletedInheritedIds.length > 0) {
        onRemoveSpecifications(deletedInheritedIds);
      }
      if (deletedCustomIds.length > 0) {
        removeCustomSpecifications(deletedCustomIds);
      }
      setSelectedRows([]);
      toast.success(
        intl.formatMessage(
          { id: 'materialModels.specifications.selection.deletedMaterial' },
          { count: totalDeleted },
        ),
      );
    }
  };

  const formatSingleReadOnlyValue = (
    dataType: MaterialModelSpecification['dataType'],
    rawValue: string,
  ) => {
    if (dataType === 'boolean') {
      if (rawValue === 'true') {
        return intl.formatMessage({
          id: 'materialModels.specifications.boolean.yes',
        });
      }
      if (rawValue === 'false') {
        return intl.formatMessage({
          id: 'materialModels.specifications.boolean.no',
        });
      }
    }
    return rawValue;
  };

  return (
    <MaterialSpecificationsEditorTableView
      mode="material"
      count={totalCount}
      selectedCount={selectedCount}
      allSelected={allSelected}
      someSelected={someSelected}
      onAddRow={canManageCustom ? handleAddCustomSpecification : undefined}
      onToggleAll={(checked) => setSelectedRows(checked ? allRowIds : [])}
      selectionAction={selectionAction}
      onSelectionActionChange={setSelectionAction}
      onApplySelectionAction={handleApplySelectionAction}
      onClearSelection={() => setSelectedRows([])}
      emptyState={
        <span className="text-muted-foreground">
          {intl.formatMessage({
            id:
              specifications === null
                ? 'project.materials.form.chooseModelHint'
                : 'project.materials.empty.specifications',
          })}
        </span>
      }
    >
      {configuredSpecifications.map((specification, index) => {
        const selectedValues =
          values[specification.id] ??
          (specification.values.length === 1 ? [specification.values[0]] : []);
        const labelsByValue = new Map(
          specification.values.map((value, valueIndex) => [
            value,
            specification.valueLabels[valueIndex],
          ]),
        );
        const selectedLabels = selectedValues.map((value, valueIndex) =>
          Object.prototype.hasOwnProperty.call(
            valueLabels[specification.id] ?? [],
            valueIndex,
          )
            ? valueLabels[specification.id][valueIndex]
            : (labelsByValue.get(value) ?? ''),
        );
        const isEditable = editableRows[specification.id] ?? false;
        const updateSpecificationValues = (nextValues: string[]) => {
          const next = { ...values };
          if (nextValues.length === 0) delete next[specification.id];
          else next[specification.id] = nextValues;
          onChange(next);

          if (specification.dataType === 'color') {
            const nextLabels = nextValues.map((value, valueIndex) => {
              const currentIndex = selectedValues.indexOf(value);
              if (currentIndex >= 0) return selectedLabels[currentIndex] ?? '';
              return (
                labelsByValue.get(value) ?? selectedLabels[valueIndex] ?? ''
              );
            });
            const nextLabelOverrides = { ...valueLabels };
            if (nextLabels.length === 0) {
              delete nextLabelOverrides[specification.id];
            } else {
              nextLabelOverrides[specification.id] = nextLabels;
            }
            onValueLabelsChange(nextLabelOverrides);
          }
        };
        const updateSpecificationLabels = (nextLabels: string[]) => {
          const next = { ...valueLabels };
          if (nextLabels.length === 0) delete next[specification.id];
          else next[specification.id] = nextLabels;
          onValueLabelsChange(next);
        };

        return (
          <MaterialSpecificationsEditorTableRow
            key={specification.id}
            mode="material"
            selection={
              <Checkbox
                checked={selectedRowIds.has(specification.id)}
                aria-label={intl.formatMessage(
                  {
                    id: 'materialModels.specifications.selection.selectRow',
                  },
                  { name: specification.name },
                )}
                onCheckedChange={(checked) =>
                  setSelectedRows((current) =>
                    checked === true
                      ? current.includes(specification.id)
                        ? current
                        : [...current, specification.id]
                      : current.filter((id) => id !== specification.id),
                  )
                }
              />
            }
            visible={
              <Switch
                disabled={publicVisibilityDisabled}
                checked={
                  publicSettings[specification.id] ?? specification.isPublic
                }
                aria-label={intl.formatMessage(
                  { id: 'project.materials.fields.specificationPublicLabel' },
                  { name: specification.name },
                )}
                onCheckedChange={(isPublic) =>
                  onPublicSettingsChange({
                    ...publicSettings,
                    [specification.id]: isPublic,
                  })
                }
              />
            }
            edit={
              <Checkbox
                checked={isEditable}
                aria-label={intl.formatMessage(
                  { id: 'project.materials.fields.specificationEditLabel' },
                  { name: specification.name },
                )}
                onCheckedChange={(checked) =>
                  setEditableRows((current) => ({
                    ...current,
                    [specification.id]: checked === true,
                  }))
                }
              />
            }
            name={
              <div className="flex min-w-0 items-center gap-2">
                <MaterialSpecificationDataTypeIcon
                  dataType={specification.dataType}
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="min-w-0 truncate font-medium">
                  {specification.name}
                </span>
              </div>
            }
            value={
              !isEditable && specification.values.length <= 1 ? (
                selectedValues.length === 0 ? (
                  <span className="block min-w-0 py-1 text-sm text-muted-foreground">
                    —
                  </span>
                ) : specification.dataType === 'color' ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-1">
                    {selectedValues.map((value, colorIndex) => (
                      <span
                        key={`${specification.id}-${value}-${colorIndex}`}
                        className="inline-flex min-w-0 items-center gap-2"
                      >
                        <span
                          aria-hidden="true"
                          className="size-5 shrink-0 rounded-sm border border-black/10"
                          style={{ backgroundColor: value }}
                        />
                        <span className="min-w-0 truncate text-sm">
                          {selectedLabels[colorIndex]?.trim() ||
                            labelsByValue.get(value) ||
                            value}
                        </span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="block min-w-0 py-1 text-sm">
                    {selectedValues
                      .map((value) =>
                        formatSingleReadOnlyValue(
                          specification.dataType,
                          value,
                        ),
                      )
                      .join(', ')}
                  </span>
                )
              ) : (
                <MaterialModelSpecificationValues
                  mode="material"
                  canEdit={isEditable}
                  dataType={specification.dataType}
                  isList={specification.isList}
                  values={selectedValues}
                  valueLabels={selectedLabels}
                  suggestions={specification.values.map(
                    (value, valueIndex) => ({
                      id: `${specification.id}-${valueIndex}`,
                      label: value,
                      name: specification.valueLabels[valueIndex],
                    }),
                  )}
                  rowIndex={index}
                  fieldLabel={specification.name}
                  onChange={updateSpecificationValues}
                  onValueLabelsChange={updateSpecificationLabels}
                />
              )
            }
          />
        );
      })}
      {customSpecifications.map((customSpec, customIndex) => {
        const isExistingCustom =
          existingCustomSpecificationIds?.has(customSpec.id) ?? false;
        const catalogMatch = catalogByName.get(
          `${customSpec.dataType}:${customSpec.name.trim().toLocaleLowerCase('vi')}`,
        );
        const listToggleLabel = intl.formatMessage({
          id: customSpec.isList
            ? 'materialModels.specifications.switchToSingle'
            : 'materialModels.specifications.switchToList',
        });
        const removeRowLabel = intl.formatMessage(
          { id: 'materialModels.specifications.removeRow' },
          {
            name:
              customSpec.name ||
              `${configuredSpecifications.length + customIndex + 1}`,
          },
        );

        return (
          <MaterialSpecificationsEditorTableRow
            key={customSpec.id}
            mode="material"
            selection={
              <Checkbox
                checked={selectedRowIds.has(customSpec.id)}
                aria-label={intl.formatMessage(
                  { id: 'materialModels.specifications.selection.selectRow' },
                  {
                    name:
                      customSpec.name ||
                      `${configuredSpecifications.length + customIndex + 1}`,
                  },
                )}
                onCheckedChange={(checked) =>
                  setSelectedRows((current) =>
                    checked === true
                      ? current.includes(customSpec.id)
                        ? current
                        : [...current, customSpec.id]
                      : current.filter((id) => id !== customSpec.id),
                  )
                }
              />
            }
            visible={
              <Switch
                disabled={publicVisibilityDisabled}
                checked={publicSettings[customSpec.id] ?? customSpec.isPublic}
                aria-label={intl.formatMessage(
                  { id: 'project.materials.fields.specificationPublicLabel' },
                  {
                    name:
                      customSpec.name ||
                      `${configuredSpecifications.length + customIndex + 1}`,
                  },
                )}
                onCheckedChange={(isPublic) => {
                  updateCustomSpecification(customSpec.id, { isPublic });
                  onPublicSettingsChange({
                    ...publicSettings,
                    [customSpec.id]: isPublic,
                  });
                }}
              />
            }
            name={
              <div className="flex min-w-0 items-center gap-1.5">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      mode="icon"
                      size="sm"
                      disabled={isExistingCustom}
                      aria-label={intl.formatMessage({
                        id: 'materialModels.specifications.changeType',
                      })}
                    >
                      <MaterialSpecificationDataTypeIcon
                        dataType={customSpec.dataType}
                      />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {specificationTypes.map(
                      (dataType: MaterialSpecificationDataType) => (
                        <DropdownMenuItem
                          key={dataType}
                          onSelect={() => {
                            if (dataType === customSpec.dataType) return;
                            const converted =
                              convertMaterialModelSpecificationValues(
                                customSpec.dataType,
                                dataType,
                                customSpec.values,
                                customSpec.valueLabels,
                              );
                            updateCustomSpecification(customSpec.id, {
                              dataType,
                              values: converted.values,
                              valueLabels: converted.valueLabels,
                            });
                          }}
                        >
                          <MaterialSpecificationDataTypeIcon
                            dataType={dataType}
                          />
                          {intl.formatMessage({
                            id: `materialModels.specifications.types.${dataType}`,
                          })}
                        </DropdownMenuItem>
                      ),
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Input
                  value={customSpec.name}
                  onChange={(event) =>
                    updateCustomSpecification(customSpec.id, {
                      name: event.target.value,
                    })
                  }
                  aria-label={`${intl.formatMessage({ id: 'materialModels.specifications.name' })} ${configuredSpecifications.length + customIndex + 1}`}
                  variant="ghost-underline"
                  className="min-w-0 flex-1"
                />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      mode="icon"
                      size="sm"
                      aria-label={intl.formatMessage({
                        id: 'materialModels.specifications.chooseFromCatalog',
                      })}
                    >
                      <ChevronDown />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {(catalogQuery.data ?? []).map((definition) => (
                      <DropdownMenuItem
                        key={definition.id}
                        disabled={
                          isExistingCustom &&
                          definition.dataType !== customSpec.dataType
                        }
                        onSelect={() => {
                          const converted =
                            convertMaterialModelSpecificationValues(
                              customSpec.dataType,
                              definition.dataType,
                              customSpec.values,
                              customSpec.valueLabels,
                            );
                          updateCustomSpecification(customSpec.id, {
                            name: definition.name,
                            dataType: definition.dataType,
                            isList: definition.isList,
                            values: definition.isList
                              ? converted.values
                              : converted.values.slice(0, 1),
                            valueLabels: definition.isList
                              ? converted.valueLabels
                              : converted.valueLabels.slice(0, 1),
                          });
                        }}
                      >
                        <MaterialSpecificationDataTypeIcon
                          dataType={definition.dataType}
                        />
                        {definition.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Badge variant="outline" size="xs" className="shrink-0">
                  {intl.formatMessage({
                    id: 'materialModels.specifications.customBadge',
                  })}
                </Badge>
              </div>
            }
            value={
              <MaterialModelSpecificationValues
                mode="model"
                dataType={customSpec.dataType}
                isList={customSpec.isList}
                values={customSpec.values}
                valueLabels={customSpec.valueLabels}
                suggestions={catalogMatch?.options ?? []}
                rowIndex={configuredSpecifications.length + customIndex}
                fieldLabel={customSpec.name}
                onChange={(nextValues) =>
                  updateCustomSpecification(customSpec.id, {
                    values: nextValues,
                  })
                }
                onValueLabelsChange={(nextValueLabels) =>
                  updateCustomSpecification(customSpec.id, {
                    valueLabels: nextValueLabels,
                  })
                }
              />
            }
            edit={
              <div className="flex items-center justify-center gap-1">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      mode="icon"
                      size="sm"
                      aria-label={listToggleLabel}
                      onClick={() =>
                        updateCustomSpecification(customSpec.id, {
                          isList: !customSpec.isList,
                          values: customSpec.isList
                            ? customSpec.values.slice(0, 1)
                            : customSpec.values,
                          valueLabels: customSpec.isList
                            ? customSpec.valueLabels.slice(0, 1)
                            : customSpec.valueLabels,
                        })
                      }
                    >
                      {customSpec.isList ? <ListMinus /> : <ListPlus />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{listToggleLabel}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      mode="icon"
                      size="sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={removeRowLabel}
                      onClick={() =>
                        removeCustomSpecifications([customSpec.id])
                      }
                    >
                      <Trash2 />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{removeRowLabel}</TooltipContent>
                </Tooltip>
              </div>
            }
          />
        );
      })}
    </MaterialSpecificationsEditorTableView>
  );
}

function MaterialSpecificationsReadOnlyTable({
  specifications,
  customSpecifications = [],
  values,
  valueLabels,
  publicSettings,
}: {
  specifications: MaterialModelSpecification[] | null;
  customSpecifications?: MaterialModelSpecification[];
  values: Record<string, string[]>;
  valueLabels: Record<string, string[]>;
  publicSettings: Record<string, boolean>;
}) {
  const intl = useIntl();
  const customSpecIds = new Set(customSpecifications.map((item) => item.id));
  const configuredSpecifications = [
    ...(specifications ?? []),
    ...customSpecifications,
  ];

  if (configuredSpecifications.length === 0) {
    return (
      <p className="p-5 text-sm text-muted-foreground">
        {intl.formatMessage({ id: 'project.materials.empty.specifications' })}
      </p>
    );
  }

  return (
    <ScrollArea type="always" className="h-full min-h-0">
      <div className="min-w-[640px]">
        <table className="w-full caption-bottom text-foreground text-sm">
          <TableHeader>
            <TableRow hoverable={false}>
              <TableHead className="sticky top-0 z-20 min-w-[220px] bg-muted">
                {intl.formatMessage({
                  id: 'materialModels.specifications.column',
                })}
              </TableHead>
              <TableHead className="sticky top-0 z-20 min-w-[100px] bg-muted">
                {intl.formatMessage({
                  id: 'project.materials.fields.specificationVisible',
                })}
              </TableHead>
              <TableHead className="sticky top-0 z-20 min-w-[280px] bg-muted">
                {intl.formatMessage({
                  id: 'materialModels.specifications.values',
                })}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {configuredSpecifications.map((specification) => {
              const selectedValues =
                values[specification.id] ??
                (customSpecIds.has(specification.id)
                  ? specification.values
                  : specification.values.length === 1
                    ? [specification.values[0]]
                    : []);
              const labels = selectedValues.map((value, index) => {
                const valueIndex = specification.values.indexOf(value);
                return (
                  valueLabels[specification.id]?.[index]?.trim() ||
                  (valueIndex >= 0
                    ? specification.valueLabels[valueIndex]?.trim()
                    : '') ||
                  value
                );
              });

              return (
                <TableRow key={specification.id} hoverable={false}>
                  <TableCell className="align-top font-medium">
                    {specification.name}
                  </TableCell>
                  <TableCell className="align-top">
                    {(publicSettings[specification.id] ??
                    specification.isPublic)
                      ? intl.formatMessage({
                          id: 'project.materials.form.publicDisplay.enabled',
                        })
                      : intl.formatMessage({
                          id: 'project.materials.form.publicDisplay.disabled',
                        })}
                  </TableCell>
                  <TableCell className="align-top">
                    {selectedValues.length > 0 ? (
                      <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {selectedValues.map((value, index) => (
                          <span
                            key={`${specification.id}-${value}-${index}`}
                            className="inline-flex items-center gap-2"
                          >
                            {specification.dataType === 'color' ? (
                              <span
                                aria-hidden="true"
                                className="size-4 shrink-0 rounded-sm border border-black/10"
                                style={{ backgroundColor: value }}
                              />
                            ) : null}
                            {labels[index]}
                          </span>
                        ))}
                      </div>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </table>
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}
