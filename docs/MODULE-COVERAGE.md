# Module coverage

This is the initial repository implementation. "Implemented" means a service and UI path have been written; it does not mean a live Workspace integration has passed production validation.

| Module | Current implementation |
|---|---|
| Executive dashboard | Live counts, task list, announcements, attendance snapshot, admin finance summary |
| Employee management | Employee create/update/status, departments, roles, role-permission matrix, photo URL |
| Department rooms | Room create, membership, membership-gated messages, Drive attachments |
| Meetings | Store Google Meet URL, meeting agenda/time, meeting notes and action items |
| Leads | Lead creation and assigned-lead listing |
| Sales & calling | Call logs, Drive recording upload, admin recording review |
| Projects | Project creation and listing; project status service |
| Tasks | Task creation/listing/status, comments service |
| Attendance | Check-in/out, history, work duration |
| Daily reports | Employee daily report submission |
| Leave | Request, employee listing, admin approval/rejection |
| Accounts | Invoice, GST calculation, payment allocation, expenses, approval service |
| Analytics | Task/lead status counts, attendance, finance totals (admin-only) |
| Announcements | Admin publish, employee notifications, listing and read-status service |
| Settings/security | Foundation diagnostics, role grants, audit read model, owner-only deployment defaults |

## Known implementation gaps before production
- Employee identity is not yet validated for external consumer Gmail accounts under an owner-executed Apps Script deployment.
- Google Meet links are accepted and stored; the app does not yet create Meet conferences automatically through Calendar API.
- Drive folders must be configured in Script Properties and their sharing/access policy validated.
- Room membership management UI, task-comment UI, expense-approval UI, audit pagination, bulk employee import, and detailed profile editing polish remain refinement items.
- The browser UI has not been exercised in a live Apps Script deployment by this repository build.
- Apps Script quota, concurrent edit and large-sheet performance tests remain pending.
