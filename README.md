# Balaji Technology OS

A modular internal operations platform for Balaji Technologies, built on Google Apps Script, Google Sheets, Google Drive and Google Meet.

## Status

- `build/full-platform` remains the feature-complete baseline; its last verified GitHub Actions run passed 68/68 tests.
- `feature/google-employee-auth` adds Google Identity Services sign-in, Firebase credential verification and a server-side allow-listed session gateway. This branch requires CI validation, Firebase project configuration and real browser sign-in testing before release.
- The existing Apps Script project has received the baseline source. The authentication feature branch has **not** been pushed to Apps Script or deployed.
- The existing version-3 production deployment must remain unchanged until the authenticated test deployment passes.

See `docs/AUTHENTICATION.md` for setup, security boundaries and release checks.

## Principles

- Owner-controlled administration and server-side authorization.
- Fail-closed identity checks; never trust client-supplied employee IDs or roles.
- Google Sheets remains the initial data store, using the existing 26-sheet schema.
- Google Drive is used for files and call recordings; Google Meet is used for meetings.
- Warm cinematic glass design: charcoal, warm taupe, muted mauve and ivory; no blue/purple palette.
- Automated tests and a release checklist must pass before deployment.

## Repository layout

See `docs/ARCHITECTURE.md` and `docs/DEVELOPMENT.md`.

## Security

Never commit Script IDs, database IDs, OAuth tokens, employee personal data, credentials, or production configuration. Keep the repository private.
