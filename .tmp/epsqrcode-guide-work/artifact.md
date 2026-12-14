# EpsQRCode preview manual artifact notes

## Source and preservation

- Template copied from `C:\Users\PC\Vacom\EPS\PLEpsClient\docs\guide\Cam-nang-EPS-Training.docx`.
- The source manual was opened in Word for visual inspection; the working output is a separate file under `docs/guide/`.
- Preserve the cover layout, logo, two-section page setup, header/footer, existing Arial typography, navy/blue palette, heading hierarchy, figure caption style, and Normal Table style.
- The source cover has a 1-row, 3-cell identity table, title paragraphs, and a section break after body child 8. Keep those elements and the final section properties; replace the remaining body content.
- Update running header/footer labels from EPS Training to EpsQRCode. Keep page-number fields.

## New content map

1. Cover: EpsQRCode user guide, preview version for EPS unit testers.
2. Introduction and test boundaries: role-based access, tester link, UAT-only data, safe test naming, and feedback expectations.
3. Function map: all current menu entries grouped by Reports, Device Management, Forms Management, Organization Administration, and System.
4. Guided workflows: dashboard/report review; device search and add; QR tracking; inspection queue and form; handover; intake/allocation/warehouse.
5. Catalogs, settings, accounts, and permissions overview.
6. Feedback capture form and observed UAT notes.

## UAT screenshots to embed

All images are live screenshots from `https://localhost:5173/` in the signed-in EpsQRCode UAT browser session. Excluded screenshots include the QR popup with a localhost URL, account list with user profiles, and the device detail page with an unusable fallback image.

The user-provided tester link is `https://daint-vacom.github.io/EpsQRCode/`; it currently opens the deployed app's login page. The form screenshot was refreshed from the signed-in local UAT session after all checklist and result fields appeared.

| File | Planned section |
|---|---|
| `dashboard-overview.jpg` | Dashboard and headline metrics |
| `reports.jpg` | Available reports entry |
| `inventory-list.jpg` | Device list, search, and filters |
| `device-create-form.jpg` | Device form, status and ownership |
| `test-device-qr-row.jpg` | QR record for the TEST-prefixed device |
| `inspection-needed.jpg` | Inspection queue and status filters |
| `inspection-form-loaded.png` | Loaded inspection checklist, result, comments, and attachments |
| `handover-list.jpg` | Handover records |
| `handover-signing.jpg` | Handover confirmation stage |
| `intake-list.jpg` | Intake records |
| `intake-allocation.jpg` | Intake allocation stage |
| `warehouse.jpg` | Warehouse list and empty state |
| `device-groups.jpg` | Device groups |
| `device-templates.jpg` | Device templates |
| `permissions.jpg` | Permission matrix |
| `settings.jpg` | System settings |

## UAT changes to disclose

- Created one deliberately TEST-prefixed device: `TEST – Thiết bị cẩm nang QR 14/12/2026`, serial `TEST-CAMNANG-20261214-01`, generated code `MVT-01213-002`, owned by `Phòng Kỹ Thuật - An Toàn`. It remains in the development/UAT dataset.
- Opening “Kiểm định ngay” for `MVT-01204-015` started an inspection record dated 14/12/2026 with status “Đang kiểm định”. It was not completed; it remains pending in UAT.
- No handover receipt/signature was confirmed. The intake-step transition confirmation was cancelled.

## Verification plan

- Verify the final DOCX opens in Word and visually inspect cover, first content pages, a page with an embedded screenshot, and the last page.
- Check the source manual file's SHA256 remains unchanged and verify the final body has no EPS Training body content.
- Do not run a project build; this is a documentation-only change.
