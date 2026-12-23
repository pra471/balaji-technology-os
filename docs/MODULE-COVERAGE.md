# Module coverage

This matrix describes the source implementation on the `build/full-platform` branch. "Implemented" means a server service and UI flow exist in repository code and are covered where practical by local tests. It does not mean Apps Script, Workspace identity, Drive sharing or browser behaviour has passed production validation.

| Module | Repository implementation |
|---|---|
| Executive dashboard | Permission-aware operational counts, assigned work, announcements, attendance snapshot and admin finance snapshot |
| Employee management | Create/edit/status, department and role assignment, profile photo URL, duplicate-email protection |
| Organisation setup | Department and role create/status, role-permission matrix, reserved administrator identity |
| Department rooms | Company, department and private rooms; member management; access-checked chat; file attachments |
| Meetings | Room meeting records with Google Meet URLs, agenda/schedule, notes and action-item history |
| Leads | Create/edit, assignment, status pipeline and employee-scoped listing |
| Sales & calling | Call logs, Drive recording upload, employee-scoped recording access and admin review |
| Projects | Create/edit, manager assignment and status tracking |
| Tasks | Create/edit, priority/deadline/status and discussions; ordinary employees see assigned tasks only; Department Managers see and assign within their own department |
| Attendance | Check-in/out, duplicate open-session prevention, history and work duration |
| Daily reports | Employee submission and admin/company report view; employee self-view |
| Leave | Request, employee self-view, administrator review and status; strict date validation and overlapping pending/approved request prevention |
| Accounts | Invoices, GST calculation, payment allocation, expense submission and admin expense approval |
| Analytics | Task/lead/project status, attendance, department productivity and finance totals (admin-only) |
| Announcements | Admin publish, employee notifications, unread count and read status |
| Settings/security | System diagnostics, Drive folder setup/status, role grants, audit history, owner-only initial deployment |

## Deliberate boundaries and remaining release work

- Google Meet links are entered or pasted by the organiser. Automatic conference creation is not part of this release; it needs the Calendar advanced service, project/API enablement and an additional OAuth review.
- The web app uses owner execution and requires a signed-in Google account at the Google access layer; BTOS employee authorization is then established by the registered mailbox OTP session. This is mailbox verification, not Google OIDC SSO. Real employee-account access and Google Drive sharing policies remain mandatory live acceptance checks.
- Drive files are stored in administrator-configured folders and shared to authorised users; actual Workspace sharing policies must be verified with real accounts.
- Chat is request/refresh based, not true push/realtime messaging.
- Profile photos use HTTPS image URLs; direct photo upload/management is not included yet.
- Bulk employee CSV import and paged audit-history browsing are not included in this build.
- No live Apps Script deployment test, Workspace permission test, large-sheet load test or quota test has been performed from GitHub CI.

The repository test harness validates Apps Script and inline UI syntax, domain rules, mocked service/security contracts, OTP delivery and resend recovery, responsive breakpoints, request-scoped spreadsheet handle reuse, dashboard attendance state and client-side navigation caching. These checks cannot certify live Apps Script latency, browser rendering, Google Workspace identity policy, Drive sharing, quotas or production data scale. The acceptance test must record per-tab navigation durations in the live deployment.
