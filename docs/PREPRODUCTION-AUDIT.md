# BTOS Pre-production Audit

**Status:** Source-level audit in progress. Not production approval.

## Scope reviewed

- Apps Script entry points, RPC allowlist, authentication and session handling.
- Role and module permissions, employee lifecycle, department and role changes.
- Private/company/department room membership and room messages.
- Drive attachments, call recordings, folder sharing and access revocation.
- Leads, calls, projects, tasks, attendance, daily reports, leave, invoices, payments, expenses, announcements and notifications.
- Spreadsheet schema, record helpers, locking, audit log and data validation.
- Browser UI rendering, dynamic HTML escaping, external links and client-side read cache.
- Manifest scopes, web-app access and release/deployment checklist.
- Node regression tests and CI validation.

## Source-level controls

- Business RPC calls use the server-side allowlist and a server-issued OTP session. Client-supplied employee identity is not trusted.
- Active employee status and role permissions are checked server-side by service handlers.
- Employee administration, analytics and settings are hard-restricted to the configured administrator.
- Private-room membership and task ownership/department scope are checked server-side.
- The original 26-sheet schema is retained; initialization checks required sheets and headers.
- Money, enum, email, text and ISO calendar date inputs are validated in domain helpers.
- Leave overlap, attendance check-in/out, payment balance and approval transitions use script locks.
- Database-changing workflows are now serialized with the Apps Script script lock. Uploads re-check the actor's current permissions while holding the lock before sharing and publishing the file record.
- UI text is escaped before insertion into HTML. Meeting links are restricted to Google Meet URL format.
- OTP challenges expire after five minutes, allow five attempts, are single-use, and issue six-hour sessions. Delivery failure removes the challenge. Cache eviction can invalidate a session early; clients must sign in again.
- The manifest uses ANYONE, which means any logged-in Google account can open the web app; it does not mean anonymous access. BTOS OTP and server-side authorization still gate business data.

## Drive security changes in the current audit PR

- Drive roots are set to general access PRIVATE, with editor resharing disabled.
- Folder diagnostics expose owner, general sharing access/permission, editor-resharing setting, and direct viewers/editors.
- Direct file grants are revoked with File.revokePermissions(email) and verified with getAccess(email).
- Employee deactivation, employee email/scope changes, role permission reductions and private-room member removal fail closed if direct revocation fails or a grant remains.
- Entitlement changes are not committed before the required revocation completes.
- Room-file and recording upload operations re-check the user's current authorization under the same script lock used by entitlement changes, preventing the identified share-after-revocation race.

**Drive limitation:** Apps Script's per-user getAccess(email) does not report permissions inherited through Google Groups. Folder-level domain/general access is diagnosed separately, but group-based access and Workspace policy must be checked with real accounts in the test project. A successful direct-permission revocation is not proof that no group or domain route remains.

## Known product/architecture boundaries

- Authentication is mailbox OTP, not Google OIDC SSO.
- The app uses Apps Script web-app deployment identity and Drive/Sheets services; employee access depends on the deploying account's Workspace policies and the web-app deployment.
- Meetings store a manually supplied Google Meet URL; automatic Meet creation and Calendar integration are not implemented.
- Room discussions refresh through app requests; there is no push-based real-time chat.
- Google Sheets is the current database. Full-sheet reads and Apps Script quotas impose scale limits; the current design is appropriate only after measured workload and quota testing.
- Accounts-role users with ACCOUNTS.VIEW can read company-wide invoices, payments and expenses. This is intentional in the Accounts Officer defaults and must be confirmed by the business owner.
- The app executes as the deploying user. For predictable Drive access, the new test deployment should be deployed by the configured company administrator, or owner/admin file access must be deliberately provisioned and tested.

## Mandatory live acceptance gates

Do not call this production-ready until all items below pass on a new, isolated Apps Script project with a new test spreadsheet and new Drive folders. Do not use or modify the existing production project/database for these tests.

1. Confirm the new Script ID, separate spreadsheet ID, separate folder IDs and clasp target before any push.
2. Run the source validator and full Node test suite; inspect clasp show-file-status; push without force.
3. Run database setup and initialization only in the new project. Confirm the original 26-sheet schema and seeded roles/permissions.
4. Deploy a separate test deployment as the configured administrator with signed-in-user access. Verify the actual deployment URL and deployment identity.
5. Open the web app using the administrator and at least two employee Google accounts, including the account type that previously saw the pre-login Drive error. Confirm the login page loads before OTP.
6. Test valid, unknown, inactive and deactivated accounts; OTP expiry, resend invalidation, wrong-code limit, throttling, logout and session expiry.
7. Verify employee, Department Manager, Sales, Accounts and Developer permissions using both allowed and denied operations.
8. Verify private-room member/non-member access, department/company room scope, attachment sharing, member removal, role reduction and employee deactivation.
9. Inspect all three Drive roots: owner must be expected, general access must be PRIVATE, editor resharing must be disabled, and direct collaborators must be expected. Test file access using a removed employee account and a non-member account.
10. Test recording upload, room attachment upload, supported/unsupported MIME types, size boundaries, Drive policy failures and cleanup/rollback.
11. Test task/project ownership, daily reports, attendance, overlapping leave, one-way approvals, invoice GST, partial/full payments, overpayment rejection and expense approval.
12. Test concurrent check-in, payment, leave submission, room membership and upload/role-change operations with separate sessions.
13. Test desktop/mobile layouts, reduced motion, browser refresh, stale/expired sessions and all visible module actions.
14. Measure execution time, email/Drive/Sheets quotas and sheet growth with representative data.
15. Record test evidence, back up the new test database/source and define rollback before a production migration.
16. Obtain explicit approval before creating/using the new project, before any production data migration, and separately before changing a production deployment.

## Production safety

- No Apps Script project, deployment, Script Properties, spreadsheet database or Drive folder has been changed by this repository audit.
- The existing production deployment must remain untouched during the isolated test phase.
- CI and mocked tests do not validate live Apps Script behavior, Drive inheritance, Workspace policy, email delivery or multi-user access.
