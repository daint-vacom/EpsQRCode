---
name: spreadsheet-import-export
description: Implement or update Excel import/export workflows in EpsQRCode, especially when a supplied workbook must remain the output template.
---

# Spreadsheet import and export in EpsQRCode

Read [the spreadsheet workflow](../../../docs/workflows/spreadsheet-import-export.md) and the relevant feature code before changing an Excel workflow.

When a user supplies an original workbook, treat it as the canonical visual and structural template. Preserve about 99% of its interface: sheet order and names, layout, styles, formulas, tables, validation, charts, pivots, slicers, print settings, and other native parts. Change only real data and explicitly requested additions. Never replace the workbook with a newly designed approximation.

Inspect the workbook package before choosing a writer. If the library's load/write round trip drops native parts, keep the original package and patch only the intended cell values and required calculation metadata. Preserve styles and formulas where their inputs exist; leave unavailable fields blank instead of inventing values. If a column or sheet must be added, copy the nearest matching template structure and formatting.

Before delivery, compare the output with the original at both the package-structure and rendered-sheet level. Confirm the requested sheets and summary remain present, the summary reflects exported rows, and no unrelated template content or native feature was lost. Follow the project workflow for the focused checks and report any remaining limitation.
