# Architecture

## Runtime
- Google Apps Script V8 hosts the web application and server-side services.
- Google Sheets is the initial data store and retains the original 26-sheet BTOS schema.
- Google Drive stores room attachments and call recordings in administrator-configured folders.
- Google Meet is used through Meet URLs associated with room meetings; BTOS does not implement video transport.

## Source layout
- `gas/Code.js`: web entry point, database creation and diagnostics.
- `gas/Config.gs`: canonical schema, constants and module catalogue.
- `gas/Domain.gs`: pure validation and calculation helpers.
- `gas/Database.gs`: spreadsheet repository and lock helpers.
- `gas/Security.gs`: request-scoped authenticated identity, active employee lookup, role permissions and admin gates.
- `gas/Auth.gs`: email-code issuance, verification, throttling and short-lived server sessions.
- `btosRpc` in `gas/Code.js`: authenticated allowlisted RPC boundary for the browser.
- `gas/Audit.gs`: audit trail.
- `gas/Modules.gs`: module service functions.
- `gas/Index.html`: responsive UI and Apps Script client bridge.

## Security boundaries
- No client-provided actor ID, employee ID, department or role is used as authenticated identity.
- The initial administrator is bound from the active account running the editor-only bootstrap; no default administrator email is hard-coded.
- Database creation and first-admin bootstrap functions have underscore-suffixed names and are not callable through `google.script.run`.
- Every privileged operation checks authorization server-side.
- Private rooms require membership checks on reads and writes; room media, messages and meeting actions require room-view entitlement.
- Ordinary employees can access their own tasks; Department Managers with `TASKS.ASSIGN` can access and assign tasks only inside their department.
- Company-wide financial and analytics data are administrator-only by default.
- The browser does not send an actor email, employee ID or role. Module calls use a server-issued session token and explicit RPC allowlist.
- The web app executes as the deployer and permits signed-in Google accounts (`ANYONE`), not anonymous visitors.
- Employee identity is established by a one-time code sent to the registered active email. This is mailbox verification, not Google OIDC SSO.
- Session identity is scoped to one RPC call and cleared in `finally`; existing module authorization checks remain enforced.
- Never substitute `Session.getEffectiveUser()` as visitor identity. Cache entries can be evicted early and require a new sign-in.

## Data integrity
- Existing data is not deleted by initialization.
- Database setup checks `BTOS_DATABASE_ID` before creating a spreadsheet.
- Initialization verifies all 26 required sheets and their original required headers. It preserves existing rows and appends only optional application columns.
- Payment allocation and attendance session creation/closure use a script lock for multi-step integrity; other sheet mutations rely on Apps Script execution semantics and still require production concurrency testing.
- Dates use Asia/Kolkata for application display and reporting. Business date inputs are validated as real `YYYY-MM-DD` calendar dates; leave requests reject overlapping pending or approved periods.
- Audit records are written after successful mutations.

## External integrations
- Drive folders are configured through Script Properties: `BTOS_RECORDINGS_FOLDER_ID` and `BTOS_ROOM_FILES_FOLDER_ID`.
- Meeting records accept Google Meet URLs. Automatic conference creation via Calendar API requires a separately enabled/authorised Advanced Calendar service and is not claimed by this release.
