# Release checklist

- [ ] Repository is private.
- [ ] `npm run check` passes in CI.
- [ ] Review diff against current production Apps Script source.
- [ ] Verify manifest and OAuth scopes; remove unused scopes.
- [ ] Confirm Script ID and database ID are configured locally only.
- [ ] Back up Google Sheet database and Apps Script source.
- [ ] Run local mocked service tests.
- [ ] Review `clasp show-file-status`; confirm `.clasp.json` targets the intended project and the full push file list is expected.
- [ ] After source reconciliation and explicit approval, push source to Apps Script; do not use an unsupported `--dry-run` flag or `--force` on the first push.
- [ ] Test a new version under a separate deployment ID before changing the existing production deployment.
- [ ] Verify MailApp authorization and email-code delivery from the deploying administrator.
- [ ] Test OTP expiry, one-use, wrong-code limits, throttles and logout.
- [ ] Test admin and active employee email sessions, including consumer Gmail.
- [ ] Test inactive employee denial and negative role-permission cases.
- [ ] Verify private room membership enforcement using two different accounts.
- [ ] Verify Drive folder access, file upload limits and recording retrieval.
- [ ] Verify financial calculations and approval workflows.
- [ ] Confirm quotas, execution time and sheet growth are acceptable.
- [ ] Obtain explicit owner approval before creating a signed-in-user test deployment.
- [ ] Obtain separate explicit owner approval before updating production deployment.
- [ ] Preserve previous deployment version for rollback.

Passing local tests does not equal production readiness. Apps Script services, Workspace policy, deployment identity and quotas still require runtime validation.
