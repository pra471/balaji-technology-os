# Development and release workflow

## Requirements
- Node.js 20 or later for the local test harness.
- Google clasp installed and authenticated for deployment.
- A private GitHub repository is strongly recommended.

## Local tests
```powershell
npm test
npm run validate
npm run check
```

## Apps Script project
The Apps Script source lives in `gas/`. Configure a local `.clasp.json` (never commit it):

```json
{
  "scriptId": "YOUR_EXISTING_SCRIPT_ID",
  "rootDir": "gas"
}
```

Before any upload, inspect the complete local file list:
```powershell
clasp show-file-status
clasp show-file-status --json
```

There is no `clasp push --dry-run` option in the current CLI. `clasp push` writes the local project files to Apps Script and replaces the remote project's source set; the Apps Script API does not make that upload atomic or per-file. Do not use `--force` on the first push. Compare the source against the existing Apps Script project, verify the configured `.clasp.json` points to the intended Script ID, and inspect the status output before an explicitly approved `clasp push`.

After the source upload, run the editor-only setup/diagnostic steps, create a new version, and test a separate deployment ID in the same Apps Script project before updating the existing production deployment. Do not deploy automatically from CI. The authentication candidate uses signed-in-user web access with owner execution and email-code verification. The existing version-3 deployment remains unchanged. Create a new test deployment only after explicit owner approval.

## Initialization
For an existing database, run `initializeBtosSystem_()` once from the Apps Script editor while signed into the intended company administrator account. When `BTOS_ADMIN_EMAIL` is not yet set, this one-time editor-only bootstrap binds the active account as administrator. If the property is already set, it is preserved and only that administrator may re-run initialization. The bootstrap validates required sheets, ensures optional columns and seeds missing departments, roles and permission catalogue rows. It does not delete existing rows.

If this is a brand-new project, run `setupDatabase_()` once from the Apps Script editor, then run `initializeBtosSystem_()`. The underscore suffix is intentional: setup and first-admin bootstrap functions are not exposed through the web-app client bridge.

## Release gate
A release may be considered for Apps Script only when:
1. `npm run check` passes.
2. `clasp show-file-status --json` has been reviewed by a human and lists only the expected project files (this is a file-status review, not a push dry-run).
3. The existing database ID and all sheet headers are verified.
4. A test deployment validates all required public functions.
5. Negative authorization tests pass.
6. Email-code delivery and server-side session verification succeed for the administrator and the intended active employee email accounts.
7. OTP expiry, one-use, attempt limits, throttles, logout, inactive-user and negative role checks pass.
8. Drive folder permissions and Meet URL handling are verified.
9. Backup and rollback instructions are reviewed.

Do not commit `.clasp.json`, spreadsheet IDs, Drive folder IDs, OAuth secrets, employee data, or exported production data.
