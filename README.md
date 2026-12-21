# Balaji Technology OS

A modular internal operations platform for Balaji Technologies, built on Google Apps Script, Google Sheets, Google Drive and Google Meet.

## Status

Active development on `build/full-platform`. GitHub source development and automated repository checks are in progress. No repository commit has been pushed to Apps Script; the existing production Apps Script project and deployment remain untouched.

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
