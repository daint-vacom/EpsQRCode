# Reporting scope

Reports grouped by organizational unit include EPS departments and teams by default. External organizations, individual employees, and warehouses are excluded unless a report explicitly asks for them.

The safety inspection report shows active material models in the selected group only when at least one material has a completed inspection in the selected date range. Its columns include current active EPS departments and teams the caller can view, including units whose count is zero. The optional model filter is limited to active models in the selected group and its descendants.

It counts each distinct material once when it has at least one completed inspection in the selected date range, even if it has multiple completed inspection slips in that range. Dates use the `Asia/Ho_Chi_Minh` calendar and include both endpoints. Materials are grouped under their current unit in use: the borrower when on loan, otherwise the owner. External organizations, people, warehouses, and EPS units outside the caller's material visibility are not shown as report columns.
