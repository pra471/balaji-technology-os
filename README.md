# Balaji Technology OS

A modular internal operations platform for Balaji Technologies, built on Google Apps Script, Google Sheets, Google Drive and Google Meet.

## Status

The `build/full-platform` implementation is the current development baseline. The release candidate is being hardened for responsive layouts, faster repeat navigation, request-scoped spreadsheet access and end-to-end acceptance testing. A passing local or GitHub test suite does not replace validation in the live Apps Script and Google Workspace environment.

## Principles

- Owner-controlled administration and server-side authorization.
- Fail-closed, server-issued email-code sessions; never trust client-supplied employee IDs, emails or roles.
- Google Sheets remains the initial data store, using the existing 26-sheet schema.
- Google Drive is used for files and call recordings; Google Meet is used for meetings.
- Warm cinematic glass design: charcoal, warm taupe, muted mauve and ivory; no blue/purple palette.
- Automated tests and a release checklist must pass before deployment.

## Repository layout

See `docs/ARCHITECTURE.md` and `docs/DEVELOPMENT.md`.

## Security

Never commit Script IDs, database IDs, OAuth tokens, employee personal data, credentials, or production configuration. Keep the repository private.
