import { useMemo } from 'react';
import {
  MaterialAssetTypeBadge,
  MaterialConditionBadge,
  MaterialStatusBadge,
} from '@/project/materials/components/material-value-badges';
import { AlertCircle } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import {
  formatReportMeasureValue,
  type ReportDatasetMeta,
  type ReportGroupResult,
  type ReportPivotResult,
} from '../model/pivot-report';

function renderDimensionValue(
  fieldId: string,
  keyValue: string | undefined,
  labelValue: string | undefined,
  dataset: ReportDatasetMeta,
  intl: ReturnType<typeof useIntl>,
) {
  const raw = labelValue ?? keyValue;
  if (!raw || raw === '__null__') {
    return (
      <span className="text-muted-foreground">
        {intl.formatMessage({ id: 'reports.pivot.values.empty' })}
      </span>
    );
  }
  if (raw === '__other__') {
    return intl.formatMessage({ id: 'reports.pivot.values.other' });
  }
  if (fieldId === 'condition') return <MaterialConditionBadge value={raw} />;
  if (fieldId === 'status') return <MaterialStatusBadge value={raw} />;
  if (fieldId === 'assetType') {
    return <MaterialAssetTypeBadge value={raw} size="sm" showEmpty />;
  }
  const fieldMeta = dataset.fields.find((f) => f.id === fieldId);
  if (fieldMeta?.dataType === 'boolean') {
    return intl.formatMessage({
      id:
        raw === 'true'
          ? 'reports.pivot.boolean.true'
          : 'reports.pivot.boolean.false',
    });
  }
  const option = fieldMeta?.options?.find((opt) => opt.value === raw);
  if (option) {
    return intl.formatMessage({ id: option.labelKey });
  }
  return raw;
}

function formatPivotHeaderLabel(
  fieldId: string,
  key: string,
  label: string,
  dataset: ReportDatasetMeta,
  intl: ReturnType<typeof useIntl>,
): string {
  if (key === '__null__') {
    return intl.formatMessage({ id: 'reports.pivot.values.empty' });
  }
  if (key === '__other__') {
    return intl.formatMessage({ id: 'reports.pivot.values.other' });
  }
  const fieldMeta = dataset.fields.find((f) => f.id === fieldId);
  if (fieldMeta?.dataType === 'boolean') {
    return intl.formatMessage({
      id:
        key === 'true'
          ? 'reports.pivot.boolean.true'
          : 'reports.pivot.boolean.false',
    });
  }
  const option = fieldMeta?.options?.find((opt) => opt.value === key);
  if (option) {
    return intl.formatMessage({ id: option.labelKey });
  }
  return label;
}

export function PivotResultTable({
  dataset,
  result,
  showTotals,
}: {
  dataset: ReportDatasetMeta;
  result: ReportPivotResult | ReportGroupResult;
  showTotals: boolean;
}) {
  const intl = useIntl();

  const fieldLabelMap = useMemo(
    () =>
      new Map(
        dataset.fields.map((f) => [
          f.id,
          intl.formatMessage({ id: f.labelKey }),
        ]),
      ),
    [dataset.fields, intl],
  );

  const measureMetaMap = useMemo(
    () => new Map(dataset.measures.map((m) => [m.id, m])),
    [dataset.measures],
  );

  if (result.rows.length === 0) {
    return (
      <EmptyState
        title={intl.formatMessage({ id: 'reports.pivot.empty.title' })}
        description={intl.formatMessage({
          id: 'reports.pivot.empty.description',
        })}
      />
    );
  }

  const truncationBanner =
    result.meta.truncated || result.meta.columnPivotTruncated ? (
      <Alert variant="warning" appearance="light" className="mb-3">
        <AlertCircle aria-hidden="true" className="size-4" />
        <AlertDescription>
          {result.meta.truncated
            ? intl.formatMessage(
                { id: 'reports.pivot.meta.rowsTruncated' },
                { max: dataset.limits.maxGroups },
              )
            : null}{' '}
          {result.meta.columnPivotTruncated
            ? intl.formatMessage(
                { id: 'reports.pivot.meta.colsTruncated' },
                { max: dataset.limits.maxColumnPivotValues },
              )
            : null}
        </AlertDescription>
      </Alert>
    ) : null;

  if (result.mode === 'group') {
    const dimCols = result.columns.filter((c) => c.role === 'dimension');
    const measureCols = result.columns.filter((c) => c.role === 'measure');

    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {truncationBanner}
        <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border bg-card">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-20 bg-muted">
              <tr className="border-b border-border">
                {dimCols.map((col) => (
                  <th
                    key={col.id}
                    className="whitespace-nowrap px-3 py-2 text-start font-semibold text-foreground"
                  >
                    {fieldLabelMap.get(col.id) ?? col.id}
                  </th>
                ))}
                {measureCols.map((col) => {
                  const meta = measureMetaMap.get(col.id);
                  return (
                    <th
                      key={col.id}
                      className="whitespace-nowrap px-3 py-2 text-end font-semibold text-foreground"
                    >
                      {meta
                        ? intl.formatMessage({ id: meta.labelKey })
                        : col.id}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, rowIndex) => (
                <tr
                  key={rowIndex}
                  className="border-b border-border/70 transition-colors hover:bg-muted/40"
                >
                  {dimCols.map((col) => {
                    const keyVal = row[col.id] as string | undefined;
                    const labelVal = col.labelField
                      ? (row[col.labelField] as string | undefined)
                      : undefined;
                    return (
                      <td key={col.id} className="whitespace-nowrap px-3 py-2">
                        {renderDimensionValue(
                          col.id,
                          keyVal,
                          labelVal,
                          dataset,
                          intl,
                        )}
                      </td>
                    );
                  })}
                  {measureCols.map((col) => {
                    const rawVal = row[col.id];
                    const num =
                      typeof rawVal === 'number'
                        ? rawVal
                        : rawVal !== null && rawVal !== undefined
                          ? Number(rawVal)
                          : null;
                    return (
                      <td
                        key={col.id}
                        className="whitespace-nowrap px-3 py-2 text-end tabular-nums"
                      >
                        {formatReportMeasureValue(num, col.format)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            {showTotals && result.totals ? (
              <tfoot className="sticky bottom-0 z-10 border-t-2 border-border bg-muted font-semibold">
                <tr>
                  <td
                    colSpan={dimCols.length}
                    className="whitespace-nowrap px-3 py-2 text-start"
                  >
                    {intl.formatMessage({ id: 'reports.pivot.totals.grand' })}
                  </td>
                  {measureCols.map((col) => (
                    <td
                      key={col.id}
                      className="whitespace-nowrap px-3 py-2 text-end tabular-nums"
                    >
                      {formatReportMeasureValue(
                        result.totals?.[col.id],
                        col.format,
                      )}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </div>
    );
  }

  // PIVOT MATRIX MODE
  const measures = result.measures;
  const pivotColumns = result.pivotColumns;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {truncationBanner}
      <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border bg-card">
        <table className="w-max min-w-full border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-muted">
            <tr className="border-b border-border">
              {result.rowDimensions.map((dim) => (
                <th
                  key={dim.id}
                  rowSpan={measures.length > 1 ? 2 : 1}
                  className="whitespace-nowrap border-e border-border bg-muted px-3 py-2 text-start font-semibold text-foreground"
                >
                  {fieldLabelMap.get(dim.id) ?? dim.id}
                </th>
              ))}
              {pivotColumns.map((col) => (
                <th
                  key={col.key}
                  colSpan={measures.length}
                  className="whitespace-nowrap border-e border-border px-3 py-2 text-center font-semibold text-foreground"
                >
                  {formatPivotHeaderLabel(
                    result.pivotDimension.id,
                    col.key,
                    col.label,
                    dataset,
                    intl,
                  )}
                </th>
              ))}
              {showTotals ? (
                <th
                  colSpan={measures.length}
                  className="whitespace-nowrap bg-muted/90 px-3 py-2 text-center font-semibold text-foreground"
                >
                  {intl.formatMessage({ id: 'reports.pivot.totals.row' })}
                </th>
              ) : null}
            </tr>
            {measures.length > 1 ? (
              <tr className="border-b border-border">
                {pivotColumns.map((col) =>
                  measures.map((m) => {
                    const meta = measureMetaMap.get(m.id);
                    return (
                      <th
                        key={`${col.key}:${m.id}`}
                        className="whitespace-nowrap border-e border-border/70 px-2.5 py-1.5 text-end text-xs font-medium text-muted-foreground"
                      >
                        {meta
                          ? intl.formatMessage({ id: meta.labelKey })
                          : m.id}
                      </th>
                    );
                  }),
                )}
                {showTotals
                  ? measures.map((m) => {
                      const meta = measureMetaMap.get(m.id);
                      return (
                        <th
                          key={`total:${m.id}`}
                          className="whitespace-nowrap px-2.5 py-1.5 text-end text-xs font-medium text-muted-foreground"
                        >
                          {meta
                            ? intl.formatMessage({ id: meta.labelKey })
                            : m.id}
                        </th>
                      );
                    })
                  : null}
              </tr>
            ) : null}
          </thead>
          <tbody>
            {result.rows.map((row, rowIndex) => (
              <tr
                key={rowIndex}
                className="border-b border-border/70 transition-colors hover:bg-muted/40"
              >
                {result.rowDimensions.map((dim) => (
                  <td
                    key={dim.id}
                    className="whitespace-nowrap border-e border-border bg-card px-3 py-2 font-medium"
                  >
                    {renderDimensionValue(
                      dim.id,
                      row.dimensions[dim.id],
                      dim.labelField
                        ? row.dimensions[dim.labelField]
                        : undefined,
                      dataset,
                      intl,
                    )}
                  </td>
                ))}
                {pivotColumns.map((col) =>
                  measures.map((m) => {
                    const cellVal = row.cells[col.key]?.[m.id];
                    return (
                      <td
                        key={`${col.key}:${m.id}`}
                        className="whitespace-nowrap border-e border-border/50 px-2.5 py-2 text-end tabular-nums"
                      >
                        {cellVal === undefined
                          ? '—'
                          : formatReportMeasureValue(cellVal, m.format)}
                      </td>
                    );
                  }),
                )}
                {showTotals
                  ? measures.map((m) => (
                      <td
                        key={`rt:${m.id}`}
                        className="whitespace-nowrap bg-muted/30 px-2.5 py-2 text-end font-semibold tabular-nums"
                      >
                        {formatReportMeasureValue(
                          row.rowTotals[m.id],
                          m.format,
                        )}
                      </td>
                    ))
                  : null}
              </tr>
            ))}
          </tbody>
          {showTotals ? (
            <tfoot className="sticky bottom-0 z-10 border-t-2 border-border bg-muted font-semibold">
              <tr>
                <td
                  colSpan={result.rowDimensions.length}
                  className="whitespace-nowrap border-e border-border px-3 py-2 text-start"
                >
                  {intl.formatMessage({ id: 'reports.pivot.totals.grand' })}
                </td>
                {pivotColumns.map((col) =>
                  measures.map((m) => (
                    <td
                      key={`ct:${col.key}:${m.id}`}
                      className="whitespace-nowrap border-e border-border/50 px-2.5 py-2 text-end tabular-nums"
                    >
                      {formatReportMeasureValue(
                        result.columnTotals[col.key]?.[m.id],
                        m.format,
                      )}
                    </td>
                  )),
                )}
                {measures.map((m) => (
                  <td
                    key={`gt:${m.id}`}
                    className="whitespace-nowrap bg-muted px-2.5 py-2 text-end tabular-nums"
                  >
                    {formatReportMeasureValue(
                      result.grandTotals[m.id],
                      m.format,
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </div>
  );
}
