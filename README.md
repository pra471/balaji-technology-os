# Balaji Technology OS

A modular internal operations platform for Balaji Technologies, built on Google Apps Script, Google Sheets, Google Drive and Google Meet.

## Status

Feature-complete source candidate on `build/full-platform`; the latest GitHub Actions validation passed 64/64 tests. This is repository-level verification only. No repository commit has been pushed to Apps Script; the existing Apps Script project and deployment remain untouched until source reconciliation and a separately approved clasp release.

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
