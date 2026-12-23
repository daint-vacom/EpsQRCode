import { useMemo, useState, type ReactNode } from 'react';
import {
  closestCenter,
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Plus, Search, X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { OptionSelect, type SelectOption } from '@/components/ui/option-select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Switch } from '@/components/ui/switch';
import type {
  ReportDatasetMeta,
  ReportDimensionInput,
  ReportFieldMeta,
  ReportQueryInput,
  ReportTimeGrain,
} from '../model/pivot-report';

interface PivotConfigPanelProps {
  dataset: ReportDatasetMeta;
  query: ReportQueryInput;
  onChange: (updater: (prev: ReportQueryInput) => ReportQueryInput) => void;
  disabled?: boolean;
}

const TIME_GRAIN_OPTIONS: ReportTimeGrain[] = [
  'day',
  'month',
  'quarter',
  'year',
];

function DraggableFieldChip({
  field,
  label,
  onAdd,
  addTitle,
  disabled,
}: {
  field: ReportFieldMeta;
  label: string;
  onAdd: () => void;
  addTitle: string;
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `field:${field.id}`,
      data: { type: 'field', fieldId: field.id },
      disabled,
    });

  return (
    <div
      ref={setNodeRef}
      style={
        transform
          ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
          : undefined
      }
      className={cn(
        'flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs transition-colors hover:bg-muted/60',
        isDragging && 'z-50 opacity-80 shadow-md',
      )}
    >
      <button
        type="button"
        className="cursor-grab text-muted-foreground active:cursor-grabbing"
        aria-label={label}
        disabled={disabled}
        {...attributes}
        {...listeners}
      >
        <GripVertical aria-hidden="true" className="size-3.5" />
      </button>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <button
        type="button"
        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        title={addTitle}
        aria-label={addTitle}
        disabled={disabled}
        onClick={onAdd}
      >
        <Plus aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
}

function SortableShelfItem({
  id,
  label,
  onRemove,
  extra,
  disabled,
}: {
  id: string;
  label: string;
  onRemove: () => void;
  extra?: ReactNode;
  disabled?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        'flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1.5 text-xs',
        isDragging && 'z-50 opacity-80 shadow-md',
      )}
    >
      <button
        type="button"
        className="cursor-grab text-muted-foreground active:cursor-grabbing"
        aria-label={label}
        disabled={disabled}
        {...attributes}
        {...listeners}
      >
        <GripVertical aria-hidden="true" className="size-3.5" />
      </button>
      <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
      {extra}
      <button
        type="button"
        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
        aria-label="Xóa"
        disabled={disabled}
        onClick={onRemove}
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
}

function DropShelf({
  id,
  title,
  hint,
  count,
  max,
  children,
}: {
  id: string;
  title: string;
  hint: string;
  count: number;
  max?: number;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex flex-col gap-1.5 rounded-md border border-dashed p-2 transition-colors',
        isOver ? 'border-primary bg-primary/5' : 'border-border bg-muted/20',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">{title}</span>
        <Badge variant="secondary" appearance="light" size="sm">
          {max ? `${count}/${max}` : count}
        </Badge>
      </div>
      {count === 0 ? (
        <p className="py-1 text-xs text-muted-foreground">{hint}</p>
      ) : (
        <div className="flex flex-col gap-1">{children}</div>
      )}
    </div>
  );
}

export function PivotConfigPanel({
  dataset,
  query,
  onChange,
  disabled = false,
}: PivotConfigPanelProps) {
  const intl = useIntl();
  const [search, setSearch] = useState('');
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const fieldMap = useMemo(
    () => new Map(dataset.fields.map((f) => [f.id, f])),
    [dataset.fields],
  );

  const timeGrainOptions = useMemo<SelectOption[]>(
    () =>
      TIME_GRAIN_OPTIONS.map((grain) => ({
        value: grain,
        label: intl.formatMessage({ id: `reports.pivot.timeGrain.${grain}` }),
      })),
    [intl],
  );

  const groupedFields = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    const map = new Map<string, ReportFieldMeta[]>();
    for (const field of dataset.fields) {
      const allowed =
        query.mode === 'detail'
          ? field.capabilities.detail
          : field.capabilities.dimension;
      if (!allowed) continue;
      const label = intl.formatMessage({ id: field.labelKey });
      if (keyword && !label.toLowerCase().includes(keyword)) continue;
      const list = map.get(field.groupKey) ?? [];
      list.push(field);
      map.set(field.groupKey, list);
    }
    return [...map.entries()];
  }, [dataset.fields, intl, query.mode, search]);

  const addDimensionToRows = (fieldId: string) => {
    const field = fieldMap.get(fieldId);
    if (!field || !field.capabilities.dimension) return;
    onChange((prev) => {
      if (prev.rowDimensions.some((d) => d.field === fieldId)) return prev;
      if (prev.rowDimensions.length >= dataset.limits.maxRowDimensions) {
        return prev;
      }
      const nextDim: ReportDimensionInput = field.timeGrains?.length
        ? { field: fieldId, timeGrain: 'month' }
        : { field: fieldId };
      return {
        ...prev,
        columnDimension:
          prev.columnDimension?.field === fieldId ? null : prev.columnDimension,
        rowDimensions: [...prev.rowDimensions, nextDim],
        mode: prev.mode === 'detail' ? 'group' : prev.mode,
      };
    });
  };

  const setColumnDimension = (fieldId: string) => {
    const field = fieldMap.get(fieldId);
    if (!field || !field.capabilities.columnPivot) return;
    onChange((prev) => ({
      ...prev,
      mode: 'pivot',
      rowDimensions: prev.rowDimensions.filter((d) => d.field !== fieldId),
      columnDimension: field.timeGrains?.length
        ? { field: fieldId, timeGrain: 'quarter' }
        : { field: fieldId },
    }));
  };

  const addDetailColumn = (fieldId: string) => {
    onChange((prev) => {
      if (prev.columns.includes(fieldId)) return prev;
      return {
        ...prev,
        columns: [...prev.columns, fieldId],
      };
    });
  };

  const toggleMeasure = (measureId: string) => {
    onChange((prev) => {
      if (prev.measures.includes(measureId)) {
        if (prev.measures.length <= 1) return prev;
        return {
          ...prev,
          measures: prev.measures.filter((id) => id !== measureId),
        };
      }
      if (prev.measures.length >= dataset.limits.maxMeasures) return prev;
      return {
        ...prev,
        measures: [...prev.measures, measureId],
      };
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    if (activeId.startsWith('field:')) {
      const fieldId = activeId.slice('field:'.length);
      if (overId === 'shelf:rows' || overId.startsWith('row:')) {
        addDimensionToRows(fieldId);
      } else if (overId === 'shelf:columns') {
        setColumnDimension(fieldId);
      } else if (overId === 'shelf:detail' || overId.startsWith('col:')) {
        addDetailColumn(fieldId);
      }
      return;
    }

    if (
      activeId.startsWith('row:') &&
      overId.startsWith('row:') &&
      activeId !== overId
    ) {
      const activeField = activeId.slice('row:'.length);
      const overField = overId.slice('row:'.length);
      onChange((prev) => {
        const oldIdx = prev.rowDimensions.findIndex(
          (d) => d.field === activeField,
        );
        const newIdx = prev.rowDimensions.findIndex(
          (d) => d.field === overField,
        );
        if (oldIdx < 0 || newIdx < 0) return prev;
        return {
          ...prev,
          rowDimensions: arrayMove(prev.rowDimensions, oldIdx, newIdx),
        };
      });
    }

    if (
      activeId.startsWith('col:') &&
      overId.startsWith('col:') &&
      activeId !== overId
    ) {
      const activeField = activeId.slice('col:'.length);
      const overField = overId.slice('col:'.length);
      onChange((prev) => {
        const oldIdx = prev.columns.indexOf(activeField);
        const newIdx = prev.columns.indexOf(overField);
        if (oldIdx < 0 || newIdx < 0) return prev;
        return {
          ...prev,
          columns: arrayMove(prev.columns, oldIdx, newIdx),
        };
      });
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <aside className="flex h-full min-h-0 w-[300px] shrink-0 flex-col border-s border-border bg-card">
        <div className="shrink-0 border-b border-border px-3 py-2.5">
          <div className="text-sm font-semibold">
            {intl.formatMessage({ id: 'reports.pivot.config.title' })}
          </div>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-3 p-3">
            {query.mode === 'detail' ? (
              <DropShelf
                id="shelf:detail"
                title={intl.formatMessage({
                  id: 'reports.pivot.config.visibleColumns',
                })}
                hint={intl.formatMessage({
                  id: 'reports.pivot.config.detailHint',
                })}
                count={query.columns.length}
              >
                <SortableContext
                  items={query.columns.map((id) => `col:${id}`)}
                  strategy={verticalListSortingStrategy}
                >
                  {query.columns.map((colId) => {
                    const field = fieldMap.get(colId);
                    if (!field) return null;
                    return (
                      <SortableShelfItem
                        key={colId}
                        id={`col:${colId}`}
                        label={intl.formatMessage({ id: field.labelKey })}
                        disabled={disabled}
                        onRemove={() =>
                          onChange((prev) => ({
                            ...prev,
                            columns:
                              prev.columns.length > 1
                                ? prev.columns.filter((c) => c !== colId)
                                : prev.columns,
                          }))
                        }
                      />
                    );
                  })}
                </SortableContext>
              </DropShelf>
            ) : (
              <>
                <DropShelf
                  id="shelf:rows"
                  title={intl.formatMessage({
                    id: 'reports.pivot.config.rows',
                  })}
                  hint={intl.formatMessage({
                    id: 'reports.pivot.config.rowsHint',
                  })}
                  count={query.rowDimensions.length}
                  max={dataset.limits.maxRowDimensions}
                >
                  <SortableContext
                    items={query.rowDimensions.map((d) => `row:${d.field}`)}
                    strategy={verticalListSortingStrategy}
                  >
                    {query.rowDimensions.map((dim) => {
                      const field = fieldMap.get(dim.field);
                      if (!field) return null;
                      return (
                        <SortableShelfItem
                          key={dim.field}
                          id={`row:${dim.field}`}
                          label={intl.formatMessage({ id: field.labelKey })}
                          disabled={disabled}
                          extra={
                            field.timeGrains?.length ? (
                              <div className="w-[84px]">
                                <OptionSelect
                                  ariaLabel={intl.formatMessage({
                                    id: 'reports.pivot.timeGrain.label',
                                  })}
                                  options={timeGrainOptions}
                                  value={dim.timeGrain ?? 'month'}
                                  onValueChange={(nextGrain) =>
                                    onChange((prev) => ({
                                      ...prev,
                                      rowDimensions: prev.rowDimensions.map(
                                        (d) =>
                                          d.field === dim.field
                                            ? {
                                                ...d,
                                                timeGrain:
                                                  nextGrain as ReportTimeGrain,
                                              }
                                            : d,
                                      ),
                                    }))
                                  }
                                  size="sm"
                                  clearable={false}
                                  searchable={false}
                                  disabled={disabled}
                                />
                              </div>
                            ) : null
                          }
                          onRemove={() =>
                            onChange((prev) => ({
                              ...prev,
                              rowDimensions: prev.rowDimensions.filter(
                                (d) => d.field !== dim.field,
                              ),
                            }))
                          }
                        />
                      );
                    })}
                  </SortableContext>
                </DropShelf>

                <DropShelf
                  id="shelf:columns"
                  title={intl.formatMessage({
                    id: 'reports.pivot.config.columns',
                  })}
                  hint={intl.formatMessage({
                    id: 'reports.pivot.config.columnsHint',
                  })}
                  count={query.columnDimension ? 1 : 0}
                  max={1}
                >
                  {query.columnDimension
                    ? (() => {
                        const field = fieldMap.get(query.columnDimension.field);
                        if (!field) return null;
                        return (
                          <div className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1.5 text-xs">
                            <span className="min-w-0 flex-1 truncate font-medium">
                              {intl.formatMessage({ id: field.labelKey })}
                            </span>
                            {field.timeGrains?.length ? (
                              <div className="w-[84px]">
                                <OptionSelect
                                  ariaLabel={intl.formatMessage({
                                    id: 'reports.pivot.timeGrain.label',
                                  })}
                                  options={timeGrainOptions}
                                  value={
                                    query.columnDimension.timeGrain ?? 'quarter'
                                  }
                                  onValueChange={(nextGrain) =>
                                    onChange((prev) => ({
                                      ...prev,
                                      columnDimension: prev.columnDimension
                                        ? {
                                            ...prev.columnDimension,
                                            timeGrain:
                                              nextGrain as ReportTimeGrain,
                                          }
                                        : null,
                                    }))
                                  }
                                  size="sm"
                                  clearable={false}
                                  searchable={false}
                                  disabled={disabled}
                                />
                              </div>
                            ) : null}
                            <button
                              type="button"
                              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                              aria-label="Xóa"
                              disabled={disabled}
                              onClick={() =>
                                onChange((prev) => ({
                                  ...prev,
                                  columnDimension: null,
                                  mode: 'group',
                                }))
                              }
                            >
                              <X aria-hidden="true" className="size-3.5" />
                            </button>
                          </div>
                        );
                      })()
                    : null}
                </DropShelf>

                <div className="flex flex-col gap-1.5 rounded-md border border-border p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">
                      {intl.formatMessage({
                        id: 'reports.pivot.config.measures',
                      })}
                    </span>
                    <Badge variant="secondary" appearance="light" size="sm">
                      {query.measures.length}/{dataset.limits.maxMeasures}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {dataset.measures.map((measure) => {
                      const active = query.measures.includes(measure.id);
                      return (
                        <Button
                          key={measure.id}
                          type="button"
                          size="sm"
                          variant={active ? 'primary' : 'outline'}
                          disabled={disabled}
                          onClick={() => toggleMeasure(measure.id)}
                        >
                          {intl.formatMessage({ id: measure.labelKey })}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2 rounded-md border border-border p-2">
                  <label className="flex items-center justify-between gap-2 text-xs">
                    <span>
                      {intl.formatMessage({
                        id: 'reports.pivot.config.includeTotals',
                      })}
                    </span>
                    <Switch
                      checked={query.options.includeTotals}
                      disabled={disabled}
                      onCheckedChange={(checked) =>
                        onChange((prev) => ({
                          ...prev,
                          options: { ...prev.options, includeTotals: checked },
                        }))
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-xs">
                    <span>
                      {intl.formatMessage({
                        id: 'reports.pivot.config.includeNullBucket',
                      })}
                    </span>
                    <Switch
                      checked={query.options.includeNullBucket}
                      disabled={disabled}
                      onCheckedChange={(checked) =>
                        onChange((prev) => ({
                          ...prev,
                          options: {
                            ...prev.options,
                            includeNullBucket: checked,
                          },
                        }))
                      }
                    />
                  </label>
                </div>
              </>
            )}

            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <span className="text-xs font-semibold text-foreground">
                {intl.formatMessage({ id: 'reports.pivot.config.fieldsTitle' })}
              </span>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  type="text"
                  variant="sm"
                  className="ps-8"
                  aria-label={intl.formatMessage({
                    id: 'reports.pivot.config.searchFields',
                  })}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-2.5">
                {groupedFields.map(([groupKey, fields]) => (
                  <div key={groupKey} className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {intl.formatMessage({
                        id: `reports.pivot.fieldGroups.${groupKey}`,
                      })}
                    </span>
                    {fields.map((field) => (
                      <DraggableFieldChip
                        key={field.id}
                        field={field}
                        label={intl.formatMessage({ id: field.labelKey })}
                        disabled={disabled}
                        addTitle={intl.formatMessage({
                          id: 'reports.pivot.config.addField',
                        })}
                        onAdd={() =>
                          query.mode === 'detail'
                            ? addDetailColumn(field.id)
                            : addDimensionToRows(field.id)
                        }
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScrollArea>
      </aside>
    </DndContext>
  );
}
