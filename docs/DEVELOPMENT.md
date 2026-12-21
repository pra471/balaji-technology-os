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

Then use:
```powershell
clasp status
clasp push --dry-run
```

Review the file list carefully before a real push. Do not deploy automatically from CI. The production deployment remains owner-only until authentication has been explicitly validated.

## Initialization
For an existing database, run `initializeBtosSystem_()` once from the Apps Script editor while signed into the intended company administrator account. When `BTOS_ADMIN_EMAIL` is not yet set, this one-time editor-only bootstrap binds the active account as administrator. If the property is already set, it is preserved and only that administrator may re-run initialization. The bootstrap validates required sheets, ensures optional columns and seeds missing departments, roles and permission catalogue rows. It does not delete existing rows.

If this is a brand-new project, run `setupDatabase_()` once from the Apps Script editor, then run `initializeBtosSystem_()`. The underscore suffix is intentional: setup and first-admin bootstrap functions are not exposed through the web-app client bridge.

## Release gate
A release may be considered for Apps Script only when:
1. `npm run check` passes.
2. A human-reviewed Apps Script dry run shows only expected files.
3. The existing database ID and all sheet headers are verified.
4. A test deployment validates all required public functions.
5. Negative authorization tests pass.
6. Employee identity checks succeed for the exact Google account types the company will use.
7. Drive folder permissions and Meet URL handling are verified.
8. Backup and rollback instructions are reviewed.

Do not commit `.clasp.json`, spreadsheet IDs, Drive folder IDs, OAuth secrets, employee data, or exported production data.
