# WhatsApp / Android receipt-share verification

Scope: branch-only; no Firebase rules/config, backup logic, PWA site publishing, or existing ledger records changed.

Run from repository root: `node tests/receipt-share.test.cjs` (Node 22+). It exercises the exact parser and ledger commit functions, service-worker POST handler with real FormData/Request/Response and a mocked Cache Storage, invalid formats, and syntax of the inline scripts. No authenticated/production environment is used.

## Device acceptance (not yet performed)
Use a separate, non-production origin and test data only. Install the PWA on Android Chrome; the updated manifest must be recognized. Share one synthetic PDF or screenshot via WhatsApp's Share menu. Verify Buraq appears, the file opens, suggested details are correct (or editable), and a financial record is never created until confirmed in the existing form. Test both new owner and new worker payment, and attachment to previous records without changing totals. Check duplicate reference/receipt across both ledgers, cancel, failed OCR, offline sharing following installation, oversized PDF, and backup/restore on synthetic records. Uninstall the temporary test app afterward.

Receipt OCR uses browser-local Tesseract (Arabic/English) and PDF.js, loaded on demand into an isolated sandbox iframe. The first run needs internet for the pinned libraries and language data. PDF text extraction or OCR of up to 3 pages is attempted; ambiguous amounts/dates are not guessed. The existing 400 KiB PDF and 15 MiB input image limits are retained; stored images are compressed by the existing receipt handler. A temporary shared file is locally staged and removed on successful save/discard, or purged on next visit/share after 24 hours. The user's production Firebase and real backups must not be used for acceptance testing.

Full Chromium device/UI test was attempted in the isolated runtime but the browser executable was missing. Therefore the Android OS share sheet and live PDF.js/Tesseract browser integration remain unverified, and this branch is not deployment-ready without device testing.
