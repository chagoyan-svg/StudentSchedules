# Student Schedule PWA — v0.1

A prototype web port of the supplied Student Schedule SwiftUI application. It is a static, installable, offline-capable application, with an optional online Google Sheets connection. The distributable contains no actual student data, photographs, district credentials, spreadsheet IDs, or personal examples from the Swift files.

## Start on your Mac

1. Extract the ZIP. Open Terminal and change to the extracted `student-pwa` directory (the directory containing index.html).
2. Run `python3 -m http.server 8000`.
3. Open http://localhost:8000 in a browser. A local server is required; opening index.html using a file:// URL will not provide the intended service worker or camera functionality.
4. Select **Try a fictional demo**. In the demo, DEMO-002 is flagged in simulated exclusions. The demo never submits entries to Google or modifies your real data.
5. Use Settings to exit the demo and import your real files only after appropriate approval.

The three demo students and sample grades are entirely fictional. Demo mode is in memory and disappears when the page reloads.

## Deploy and install on your iPhone

Deploy only the files inside the student-pwa folder to an approved static host over HTTPS. The app does not require a build command or a separate server for student lookup. Do not put CSV reports, actual pictures, backups, or secrets in your hosted folder or source repository.

On iPhone, visit the approved HTTPS URL in Safari; use Share > Add to Home Screen and open the installed app. Allow camera access when starting the scanner. Visit online first so the service worker can download the app shell. Import your files in the installed app; a different browser, origin or device may have a different local database.

Do not deploy with real records until your district has reviewed the storage, access and student checkout procedures. Keep the existing native app available while testing.

## Import data

Under Settings:
- Emergency roster: select the **Emergency Roster Report CSV**. The schedule comes from its `Schdule` field, just as in the current Swift RosterParser. Your separate Class Roster Five Columns report is not required by this version.
- Grades: select the **TeacherMarksVerification CSV**. Header discovery handles the metadata lines before the actual columns. It replaces the current grade dataset.
- Photos: studentID.jpg files, multiple files, a photo folder on supported browsers, or a ZIP of photographs. The names (without extension) must correspond to student IDs in the imported roster. Images are decoded locally and converted to resized JPEGs with a maximum dimension of 900 px. Browser image format support varies; JPEG is recommended. ZIPs are limited to 160 MB compressed and 250 MB of matching expanded entries (30 MB per photo), so split larger archives into smaller ZIPs. Photos remain in the database when a roster is replaced; remove all local student data first if a complete clean import is desired.
- Save an encrypted backup before replacing a roster or clearing storage; keep backups only in approved storage. Restore requires the same passphrase (minimum 12 characters). The export format is specific to this web app, not the native Swift app.

## Google Sheets connection

The native iOS Google Sign-In client ID is not automatically valid for a hosted website. Use a district-approved Google Cloud project with an OAuth **Web application** client ID and the final HTTPS origin registered as an authorized JavaScript origin. Enable Google Sheets API. For selecting existing files, enable Google Picker API and obtain a browser API key restricted to the approved origin/API plus the numeric Cloud project number.

1. In Settings > Google Sheets, enter the public Web OAuth client ID. Do not enter a client secret.
2. Optionally enter the restricted browser API key and project number to use Google Picker.
3. Prepare sign-in, then Authorize Google. Choose your authorized staff account.
4. Connect an existing spreadsheet URL (the user and this OAuth app must already be authorized to access it), Choose with Google Picker to grant per-file access, or Create new spreadsheet.
5. Verify the connected signed-in email and spreadsheet. The app requests openid/email and the limited drive.file scope. The access token is held in memory; after reload or expiry, authorize again. Disconnect clears the local session; revoke Google access in your Google account if needed.

The app expects three tabs:
- Tardies — timestamp, StudentName, Grade, StudentID, StaffMember, Reason
- Check-Outs — same six headers
- Exclusions — StudentCode, Reason

Header names and positions match the current Swift project. Entries are automatically submitted when a student is selected, following the existing Swift behavior. Five data fields are written; the Reason field is reserved and not populated by this version. Before check-out, the app reads the live Exclusions tab and blocks if the student is listed, if the tab/headers are invalid, or if the check fails. If a save cannot be confirmed, inspect the spreadsheet before trying again. No offline recording queue is implemented, and offline check-out must remain blocked. The previous successfully scanned ID is ignored until explicitly allowed again or the module is reopened.

Google setup documentation:
- https://developers.google.com/identity/oauth2/web/guides/use-token-model
- https://developers.google.com/workspace/drive/picker/guides/web-picker
- https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append

## Important limitations / next steps

- This is a functional prototype, not a district-approved production deployment. No live Google account or real spreadsheet was connected during development. The API request/response logic was exercised with synthetic/mock responses only.
- Barcode decoding was tested on synthetic Code 39, Code 128 and QR images. The physical phone camera, actual student ID cards and installed iOS PWA have not been tested here. The scanner supports manual search if camera access fails.
- The Google Sheets exclusion read and append are separate operations, as in the supplied Swift project. A change to the exclusion list between those operations is possible. For operational checkout, require appropriate authorization, physical identity/release verification and authoritative server-side enforcement that handles concurrency, rather than relying solely on this client check.
- A user can access the local app without Google sign-in. There is no app-specific PIN or device-bound authentication yet. The local IndexedDB database is not encrypted at the application level. The backup is passphrase-encrypted (AES-GCM/PBKDF2), but browser data is still accessible in the browser/device context. Use only authorized managed devices and appropriate controls.
- Browser storage can be cleared or evicted; the persistent-storage request is not guaranteed. Export a backup to approved storage. No automatic cloud upload of local data is implemented.
- Any app code loaded from the hosting origin has access to its storage. Use an approved, trusted, controlled host. Only Google authorization/Picker software is loaded externally, when requested.
- A loaded offline app can retrieve locally imported profiles and scan IDs. Live lookup of exclusions and submitting entries require an internet connection.
- The app's appearance is a new responsive design; it is not a verbatim copy of SwiftUI screens.

## Verification in development

- Parsed the real Emergency Roster Report: 748 students; 6,800 parsed schedule items.
- Parsed TeacherMarksVerification: 756 students, 7,089 grade rows; all 748 active roster students had matching grade records.
- Browser smoke test: fictional student search, schedule/contacts/grades, simulated tardy, blocked/allowed check-out, real CSV imports in a temporary browser profile, offline reload / IndexedDB persistence, blocked offline check-out.
- Barcode decoder: generated Code 39, Code 128 and QR images with synthetic ID; all decoded successfully.
- Photo import, encrypted backup and restore exercised with a synthetic roster and image.
- Mock Google Sheets integration: excluded student blocked without append; allowed student recorded after confirmed mock append.
- Checked mobile viewport rendering and JS syntax. Actual iPhone camera and live authorization remain to be verified.

## Files

- index.html, styles.css — responsive app interface
- core.js — CSV parsers and search
- app.js — local storage, scanner, data import, encrypted backup and Sheets workflow
- sw.js, manifest.webmanifest, icons/ — install and offline app shell
- vendor/ — bundled decoder and ZIP handling. ZXing JS library v0.21.3 (Apache 2.0) and fflate v0.8.2 (MIT); license texts included.

When deploying a later app version, update the service worker cache name so the new shell is installed consistently. Do not change the host origin casually; doing so creates a separate browser-storage namespace.
